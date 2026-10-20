import { notchpayFetch } from "@/lib/notchpay-fetch";
import { unitPriceFor } from "@/lib/pricing";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { createHash } from "node:crypto";

const NOTCHPAY_BASE = "https://api.notchpay.co";
const PLATFORM_WALLET_ID = "4c98d704-abaf-4e37-a109-cb39c5b38f21";

const hashPin = (pin: string, salt: string) =>
  createHash("sha256").update(`${salt}::${pin}`).digest("hex");

const generateDeliveryCode = () => {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const n = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  return String(n % 100_000_000).padStart(8, "0");
};

// ---------------------------------------------------------------
// Checkout order — creates the order, escrow, points row, and starts payment
// The buyer no longer picks an agency: the platform computes the cheapest
// delivery fee across all active agencies (using each agency's weight-tier
// grid, falling back to its base fee). The order is created UNASSIGNED
// (delivery_agency_id = NULL) and any active transporter can then claim it
// via `claimDelivery` — first to claim wins.
// ---------------------------------------------------------------
const checkoutSchema = z.object({
  address: z.string().min(3).max(300),
  notes: z.string().max(500).optional(),
  payment_method: z.enum(["momo", "wallet", "cod"]),
  fulfillment_mode: z.enum(["delivery", "pickup"]).default("delivery"),
  delivery_agency_id: z.string().uuid().optional(),
  delivery_service_type: z.enum(["urban", "interurban"]).optional(),
  momo_channel: z.enum(["cm.mtn", "cm.orange"]).optional(),
  momo_phone: z.string().min(8).max(20).optional(),
  // Client-generated idempotency key (UUID). Same key → same NotchPay reference.
  // Prevents duplicate orders/initializations when the client retries after a network hiccup.
  idempotency_key: z.string().min(8).max(80).optional(),
}).superRefine((val, ctx) => {
  if (val.payment_method === "momo") {
    if (!val.momo_channel) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["momo_channel"], message: "Opérateur requis" });
    if (!val.momo_phone || val.momo_phone.replace(/\s+/g, "").length < 8) {

      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["momo_phone"], message: "Numéro Mobile Money requis (8 chiffres min.)" });
    }
  }
  if (val.payment_method === "cod") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["payment_method"], message: "Le paiement à la livraison est désactivé : les commandes sont validées uniquement après paiement." });
  }
  if (val.fulfillment_mode === "delivery" && !val.delivery_agency_id) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["delivery_agency_id"], message: "Sélectionnez une agence de livraison." });
  }
});

type FeeTier = { max_kg: number; fee_fcfa: number };
function tierFee(tiers: unknown, weightKg: number): number | null {
  if (!Array.isArray(tiers) || tiers.length === 0) return null;
  const sorted = (tiers as FeeTier[])
    .filter((t) => t && Number.isFinite(Number(t.max_kg)) && Number.isFinite(Number(t.fee_fcfa)))
    .sort((a, b) => Number(a.max_kg) - Number(b.max_kg));
  if (sorted.length === 0) return null;
  for (const t of sorted) {
    if (weightKg <= Number(t.max_kg)) return Math.max(0, Math.round(Number(t.fee_fcfa)));
  }
  return Math.max(0, Math.round(Number(sorted[sorted.length - 1].fee_fcfa)));
}

/**
 * Montant facturable de référence : sous-total + frais de livraison figés dans
 * order_escrow (calculés côté serveur à la création, protégés par trigger).
 * Toute facturation doit s'aligner sur cette valeur, quel que soit le statut.
 */
async function expectedOrderTotal(admin: any, orderId: string): Promise<number> {
  const { data: esc } = await admin
    .from("order_escrow")
    .select("subtotal_fcfa, delivery_fee_fcfa, platform_fee_fcfa, coop_fee_fcfa, seller_net_fcfa")
    .eq("order_id", orderId)
    .maybeSingle();
  if (!esc) throw new Error("Décompte financier introuvable pour cette commande");
  const subtotal = Number(esc.subtotal_fcfa ?? 0);
  const platformFee = Number(esc.platform_fee_fcfa ?? 0);
  const coopFee = Number(esc.coop_fee_fcfa ?? 0);
  const sellerNet = Number(esc.seller_net_fcfa ?? 0);
  if (sellerNet !== subtotal - platformFee - coopFee) {
    throw new Error("Décompte vendeur/commission incohérent — paiement bloqué");
  }
  return subtotal + Number(esc.delivery_fee_fcfa ?? 0);
}


export const checkoutOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => checkoutSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // 1. Load cart
    const { data: cart, error: cartErr } = await supabase
      .from("cart_items")
      .select("id, quantity, listing_id, listings(id, title, price_cfa, price_tiers, min_order_qty, seller_id, cooperative_id, stock, weight_kg)")
      .eq("user_id", userId);
    if (cartErr) throw new Error(cartErr.message);
    if (!cart || cart.length === 0) throw new Error("Panier vide");

    // Must be one seller per order (simplification)
    const sellers = new Set(cart.map((c: any) => c.listings?.seller_id).filter(Boolean));
    if (sellers.size !== 1) {
      throw new Error("Un seul vendeur par commande pour l'instant. Créez plusieurs commandes.");
    }
    const sellerId = [...sellers][0] as string;
    let coopId = (cart[0] as any).listings?.cooperative_id as string | null;

    // Vendeur individuel : on vérifie qu'il n'appartient réellement à aucune
    // coopérative avant d'appliquer le barème « individuel » (plateforme seule).
    // S'il est membre actif (ou propriétaire) d'une coopérative, la part coop
    // s'applique quand même, même si l'annonce n'était pas rattachée.
    if (!coopId) {
      const [{ data: membership }, { data: owned }] = await Promise.all([
        supabase
          .from("cooperative_members")
          .select("cooperative_id")
          .eq("user_id", sellerId)
          .is("removed_at", null)
          .limit(1)
          .maybeSingle(),
        supabase
          .from("cooperatives")
          .select("id")
          .eq("owner_id", sellerId)
          .limit(1)
          .maybeSingle(),
      ]);
      coopId = ((membership as any)?.cooperative_id ?? (owned as any)?.id ?? null) as string | null;
    }
    const sellerRegime: "cooperative" | "individuel" = coopId ? "cooperative" : "individuel";


    for (const c of cart as any[]) {
      const moq = c.listings?.min_order_qty ?? 1;
      if (c.quantity < moq) throw new Error(`Commande minimum pour « ${c.listings?.title} » : ${moq}`);
    }
    const subtotal = cart.reduce(
      (s: number, c: any) => s + c.quantity * unitPriceFor(c.listings, c.quantity),
      0,
    );
    if (subtotal <= 0) throw new Error("Sous-total invalide");
    if (subtotal < 1000) throw new Error("Montant minimum de commande : 1 000 FCFA");

    const totalWeightKg = cart.reduce(
      (s: number, c: any) => s + c.quantity * Number(c.listings?.weight_kg ?? 1),
      0,
    );

    // 2. Fetch settings + resolve the buyer's chosen agency (delivery mode only)
    const [{ data: settings }, { data: coop }] = await Promise.all([
      supabase.from("platform_settings").select("*").eq("id", true).single(),
      coopId
        ? supabase.from("cooperatives").select("id, commission_pct").eq("id", coopId).single()
        : Promise.resolve({ data: null }),
    ]);
    if (!settings) throw new Error("Configuration plateforme manquante");

    let deliveryFee = 0;
    let chosenAgencyId: string | null = null;
    if (data.fulfillment_mode === "delivery") {
      if (!data.delivery_agency_id) throw new Error("Sélectionnez une agence de livraison");
      const { data: agency, error: agencyErr } = await supabase
        .from("delivery_agencies")
        .select("id, base_fee_fcfa, fee_tiers, is_active")
        .eq("id", data.delivery_agency_id)
        .single();
      if (agencyErr || !agency) throw new Error("Agence de livraison introuvable");
      if (!agency.is_active) throw new Error("Cette agence n'est pas active");
      chosenAgencyId = agency.id as string;
      deliveryFee = tierFee((agency as any).fee_tiers, totalWeightKg) ?? Number((agency as any).base_fee_fcfa ?? 0);
    }

    // Commission plateforme : calculée exclusivement côté serveur (jamais depuis le client).
    // Valeur par défaut 7 % si la configuration est absente ou invalide.
    const rawPlatformPct = Number(settings.platform_commission_pct);
    const platformPct = Number.isFinite(rawPlatformPct) && rawPlatformPct >= 0 && rawPlatformPct <= 100
      ? rawPlatformPct
      : 7;
    const pointsRate = Number(settings.points_rate_pct);
    const rawCoopPct = coop ? Number((coop as any).commission_pct) : 0;
    const coopPct = Number.isFinite(rawCoopPct) && rawCoopPct >= 0 && rawCoopPct <= 100 ? rawCoopPct : 0;
    const platformFee = Math.round((subtotal * platformPct) / 100);
    const coopFee = Math.round((subtotal * coopPct) / 100);
    // Le vendeur est payé net de commission : la plateforme retient sa part dès la création.
    const sellerNet = Math.max(0, subtotal - platformFee - coopFee);
    const grandTotal = subtotal + deliveryFee;


    // 3. If wallet payment, verify balance
    if (data.payment_method === "wallet") {
      const { data: w } = await supabase
        .from("wallets")
        .select("id, balance_fcfa")
        .eq("owner_kind", "user")
        .eq("owner_id", userId)
        .eq("kind", "general")
        .single();
      if (!w || Number(w.balance_fcfa) < grandTotal) throw new Error("Solde portefeuille insuffisant");
    }

    // 4. Create order — platform generates an 8-digit delivery code
    const deliveryCode = generateDeliveryCode();
    const deliveryCodeHash = hashPin(deliveryCode, "delivery"); // fixed salt so agent-side verification doesn't need userId
    const initialStatus = "pending_payment";

    const { data: order, error: oErr } = await supabase.from("orders").insert({
      buyer_id: userId,
      seller_id: sellerId,
      cooperative_id: coopId,
      total_cfa: grandTotal,
      delivery_address: data.address,
      notes: data.notes ?? null,
      payment_method: data.payment_method,
      delivery_agency_id: chosenAgencyId,
      delivery_fee_fcfa: deliveryFee,
      total_weight_kg: totalWeightKg,
      buyer_pin_hash: deliveryCodeHash,
      status: initialStatus,
      fulfillment_mode: data.fulfillment_mode,
    }).select("id").single();
    if (oErr || !order) throw new Error(oErr?.message ?? "Erreur création commande");



    // 5. order_items
    const items = cart.map((c: any) => ({
      order_id: order.id,
      listing_id: c.listing_id,
      quantity: c.quantity,
      unit_price_cfa: unitPriceFor(c.listings, c.quantity),
      title_snapshot: c.listings.title,
    }));
    await supabase.from("order_items").insert(items);

    // 6. Escrow row + plaintext delivery code (only buyer can SELECT via RLS)
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("order_escrow").insert({
      order_id: order.id,
      subtotal_fcfa: subtotal,
      platform_fee_fcfa: platformFee,
      coop_fee_fcfa: coopFee,
      delivery_fee_fcfa: deliveryFee,
      seller_net_fcfa: sellerNet,
      cooperative_id: coopId,
      agency_id: chosenAgencyId,
      status: "held",
    });
    await supabaseAdmin.from("order_delivery_codes").insert({
      order_id: order.id,
      code: deliveryCode,
    });

    // Trace la commission retenue avant paiement (consultable dans la timeline commande)
    await supabaseAdmin.rpc("log_order_event", {
      _order: order.id,
      _kind: "commission_computed",
      _actor: userId,
      _actor_role: "system",
      _message: `Régime ${sellerRegime} — commission plateforme ${platformPct}% : ${platformFee} FCFA${coopId ? ` + part coop ${coopPct}% : ${coopFee} FCFA` : ""} — net vendeur ${sellerNet} FCFA`,
      _meta: {
        seller_regime: sellerRegime,
        subtotal_fcfa: subtotal,
        platform_pct: platformPct,
        platform_fee_fcfa: platformFee,
        coop_pct: coopPct,
        coop_fee_fcfa: coopFee,

        seller_net_fcfa: sellerNet,
        delivery_fee_fcfa: deliveryFee,
        total_cfa: grandTotal,
      },
    });




    // 7. Pending points
    const points = Math.round((grandTotal * pointsRate) / 100);
    if (points > 0) {
      await supabaseAdmin.from("point_ledger").insert({
        user_id: userId,
        order_id: order.id,
        direction: "earn",
        points,
        status: "pending",
        description: `Achat commande ${order.id.slice(0, 8)}`,
      });
    }

    // 8. Payment dispatch
    if (data.payment_method === "wallet") {
      // Move funds from buyer wallet → platform commission + coop + escrow holding accounts.
      // For simplicity: debit buyer once, credit platform + coop immediately.
      // Seller net + delivery fee stay tracked in order_escrow until settlement.
      const { data: buyerWallet } = await supabase
        .from("wallets").select("id").eq("owner_kind","user").eq("owner_id",userId).eq("kind","general").single();
      await supabaseAdmin.from("wallet_transactions").insert({
        wallet_id: buyerWallet!.id,
        direction: "debit",
        amount_fcfa: grandTotal,
        category: "purchase",
        status: "completed",
        description: `Commande ${order.id.slice(0, 8)}`,
        related_order_id: order.id,
      });
      await creditPlatformAndCoop(supabaseAdmin, order.id, platformFee, coopFee, coopId);
      await clearCart(supabase, userId);
      await supabaseAdmin.from("orders").update({ status: "paid" }).eq("id", order.id);
      return { order_id: order.id, status: "paid" as const };
    }

    // Paiement à la livraison désactivé : une commande n'est validée qu'après paiement.


    // momo path
    if (!data.momo_channel || !data.momo_phone) throw new Error("Détails Mobile Money requis");
    {
      const apay = await import("@/lib/apay.server");
      if (apay.apayConfigured()) {
        const reference = `ord_${order.id}${data.idempotency_key ? `_${data.idempotency_key.slice(0, 16)}` : ""}`;
        await apay.apayCollectForOrder(supabaseAdmin, {
          reference, orderId: order.id, amount: grandTotal, phone: data.momo_phone,
          channel: data.momo_channel, description: `Escrow commande ${order.id.slice(0, 8)}`,
          metadata: { platform_fee: platformFee, coop_fee: coopFee, coop_id: coopId },
        });
        await clearCart(supabase, userId);
        return { order_id: order.id, status: "momo_pending" as const, reference };
      }
    }
    const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
    const secretKey = process.env.NOTCHPAY_SECRET_KEY;
    if (!publicKey || !secretKey) throw new Error("NotchPay non configuré");

    const phone = data.momo_phone.replace(/\s+/g, "");
    // Reference is derived from order.id (unique per attempt) + optional client idem key.
    // This makes the whole init/charge sequence safely retryable.
    const reference = `ord_${order.id}${data.idempotency_key ? `_${data.idempotency_key.slice(0, 16)}` : ""}`;

    const { initializeNotchpayIdempotent } = await import("@/lib/notchpay-init.server");
    await initializeNotchpayIdempotent({
      reference,
      amount: grandTotal,
      phone,
      channel: data.momo_channel,
      description: `Commande AgroConnect ${order.id.slice(0, 8)}`,
      customerEmail: `${userId}@order.agroconnect`,
      source: "checkout_order",
      pendingRow: {
        wallet_id: PLATFORM_WALLET_ID,
        direction: "credit",
        amount_fcfa: grandTotal,
        category: "escrow_hold",
        description: `Escrow commande ${order.id.slice(0, 8)}`,
        related_order_id: order.id,
        metadata: { channel: data.momo_channel, phone, order_id: order.id,
                    platform_fee: platformFee, coop_fee: coopFee, coop_id: coopId },
      },
    });

    await clearCart(supabase, userId);
    return { order_id: order.id, status: "momo_pending" as const, reference };
  });

// ---------------------------------------------------------------
// Retry payment for an existing pending order — reuses the same reference/trx_ref,
// so no duplicate NotchPay transaction is created even after multiple retries.
// ---------------------------------------------------------------
export const retryOrderPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { order_id: string; momo_phone?: string; momo_channel?: "cm.mtn" | "cm.orange" }) => d)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error } = await context.supabase
      .from("orders")
      .select("id, buyer_id, total_cfa, status, payment_method")
      .eq("id", data.order_id)
      .maybeSingle();
    if (error || !order) throw new Error("Commande introuvable");
    if (order.buyer_id !== context.userId) throw new Error("Accès refusé");
    if (order.status !== "pending_payment") throw new Error("Commande non éligible au retry");
    if (order.payment_method !== "momo") throw new Error("Retry disponible uniquement pour Mobile Money");

    // Le montant à encaisser provient exclusivement de l'escrow calculé côté serveur.
    const expectedTotal = await expectedOrderTotal(supabaseAdmin, order.id);
    if (Number(order.total_cfa) !== expectedTotal) {
      throw new Error("Incohérence de montant détectée sur cette commande — contactez le support.");
    }


    {
      const apay = await import("@/lib/apay.server");
      if (apay.apayConfigured()) {
        const { data: prev } = await supabaseAdmin.from("wallet_transactions")
          .select("id, provider, provider_ref, metadata, status")
          .eq("related_order_id", order.id).in("provider", ["apay", "notchpay"])
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        const pm = (prev?.metadata ?? {}) as Record<string, any>;
        const phone = (data.momo_phone ?? pm.phone ?? "").replace(/\s+/g, "");
        const channel = (data.momo_channel ?? pm.channel) as "cm.mtn" | "cm.orange";
        if (!phone || !channel) throw new Error("Détails Mobile Money manquants");
        // A still-pending Apay attempt may already be paid: check first.
        if (prev?.provider === "apay" && prev.status === "pending" && prev.provider_ref) {
          const live = await apay.apayStatus(pm.apay_ref ?? prev.provider_ref).catch(() => null);
          const st = String(live?.data?.status ?? "").toLowerCase();
          if (live?.ok && st) await apay.applyApayStatus(supabaseAdmin, prev.provider_ref, st, live.data);
          if (apay.APAY_DONE.includes(st)) return { status: "completed" as const, reference: prev.provider_ref };
        }
        await supabaseAdmin.from("wallet_transactions").update({ status: "cancelled" })
          .eq("related_order_id", order.id).eq("status", "pending").in("provider", ["apay", "notchpay"]);
        const reference = `ord_${order.id}_r${Date.now()}`;
        await apay.apayCollectForOrder(supabaseAdmin, {
          reference, orderId: order.id, amount: expectedTotal, phone, channel,
          description: `Escrow commande ${order.id.slice(0, 8)}`,
        });
        return { status: "reissued" as const, reference };
      }
    }
    // Find existing pending tx for this order (there should be exactly one)
    const { data: existing } = await supabaseAdmin
      .from("wallet_transactions")
      .select("provider_ref, metadata, status")
      .eq("related_order_id", order.id)
      .eq("provider", "notchpay")
      .in("status", ["pending", "failed"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!existing?.provider_ref) throw new Error("Aucune tentative de paiement à reprendre");

    const meta = (existing.metadata ?? {}) as Record<string, any>;
    const phone = (data.momo_phone ?? meta.phone ?? "").replace(/\s+/g, "");
    const channel = (data.momo_channel ?? meta.channel) as "cm.mtn" | "cm.orange";
    if (!phone || !channel) throw new Error("Détails Mobile Money manquants");

    // If we already have a trx_ref, poll status first — the payment may already be finalized.
    if (meta.trx_ref) {
      const { finalizeNotchpayReference } = await import("@/lib/notchpay.server");
      const publicKey = process.env.NOTCHPAY_PUBLIC_KEY!;
      const secretKey = process.env.NOTCHPAY_SECRET_KEY!;
      const check = await notchpayFetch(`/payments/${meta.trx_ref}`, {
        headers: { Authorization: publicKey, "X-Grant": secretKey },
      });
      const checkJson: any = await check.json().catch(() => ({}));
      const status = checkJson?.transaction?.status;
      if (status === "complete") {
        await finalizeNotchpayReference(existing.provider_ref, checkJson.transaction, "payment.complete");
        return { status: "completed" as const, reference: existing.provider_ref };
      }
      if (status === "failed" || status === "canceled" || status === "rejected") {
        await finalizeNotchpayReference(existing.provider_ref, checkJson.transaction, "payment.failed");
        throw new Error("Le paiement précédent a échoué. Relancez une nouvelle commande.");
      }
    }

    // Otherwise re-run the idempotent init+charge on the SAME reference.
    const { initializeNotchpayIdempotent } = await import("@/lib/notchpay-init.server");
    await initializeNotchpayIdempotent({
      reference: existing.provider_ref,
      amount: expectedTotal,
      phone,
      channel,
      description: `Commande AgroConnect ${order.id.slice(0, 8)}`,
      customerEmail: `${context.userId}@order.agroconnect`,
      source: "checkout_order",
    });
    return { status: "reissued" as const, reference: existing.provider_ref };
  });




async function creditPlatformAndCoop(
  admin: any, orderId: string, platformFee: number, coopFee: number, coopId: string | null,
) {
  if (platformFee > 0) {
    await admin.from("wallet_transactions").insert({
      wallet_id: PLATFORM_WALLET_ID,
      direction: "credit",
      amount_fcfa: platformFee,
      category: "commission",
      status: "completed",
      description: `Commission plateforme commande ${orderId.slice(0, 8)}`,
      related_order_id: orderId,
    });
  }
  if (coopFee > 0 && coopId) {
    const { data: coopWallet } = await admin.from("wallets")
      .select("id").eq("owner_kind","cooperative").eq("owner_id", coopId).eq("kind","general").single();
    if (coopWallet) {
      await admin.from("wallet_transactions").insert({
        wallet_id: coopWallet.id,
        direction: "credit",
        amount_fcfa: coopFee,
        category: "commission",
        status: "completed",
        description: `Commission coop commande ${orderId.slice(0, 8)}`,
        related_order_id: orderId,
      });
    }
  }
}
async function clearCart(supabase: any, userId: string) {
  await supabase.from("cart_items").delete().eq("user_id", userId);
}

// ---------------------------------------------------------------
// Sign delivery
//  - role "agent": provides the 8-digit code the buyer received; on success we
//    record BOTH agent + buyer signatures so the settlement trigger fires.
//  - role "buyer": no code needed (auth suffices); buyer can also self-confirm.
// ---------------------------------------------------------------
const signSchema = z.object({
  order_id: z.string().uuid(),
  role: z.enum(["agent", "buyer"]),
  pin: z.string().regex(/^\d{8}$/).optional(),
  notes: z.string().max(300).optional(),
  proof_url: z.string().max(600).optional(),
});

export const signDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => signSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: order, error } = await supabase
      .from("orders")
      .select("id, buyer_id, delivery_agency_id, buyer_pin_hash, status, payment_method")
      .eq("id", data.order_id).single();
    if (error || !order) throw new Error("Commande introuvable");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (data.role === "agent") {
      // Admins can always sign as agent (fallback livreur) — allows the platform
      // to handle deliveries when no real agency exists yet.
      const { data: adminRow } = await supabase
        .from("user_roles").select("user_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
      const isAdmin = !!adminRow;
      if (!isAdmin) {
        if (!order.delivery_agency_id) throw new Error("Aucune agence assignée");
        const { data: agency } = await supabase.from("delivery_agencies")
          .select("owner_id").eq("id", order.delivery_agency_id).single();
        if (!agency || agency.owner_id !== userId) throw new Error("Agent non autorisé");
      }

      // Gate: payment (and platform commission) must be captured before delivery signing.
      // Accept any post-payment status; block pending_payment / pending / cancelled / refunded.
      const paidStatuses = new Set(["paid", "preparing", "shipped", "delivered_by_agent", "delivered_confirmed", "settled", "delivered", "confirmed"]);
      if (!paidStatuses.has(order.status as string)) {
        if (order.payment_method === "cod") {
          throw new Error("Paiement Mobile Money non encore encaissé — lancez « Encaisser à la livraison » (OM/MTN) avant de signer.");
        }
        throw new Error("Paiement non confirmé — impossible de signer la livraison tant que la commande n'est pas payée.");
      }

      if (!data.pin) throw new Error("Code de livraison à 8 chiffres requis");
      const expected = hashPin(data.pin, "delivery");
      if (expected !== order.buyer_pin_hash) throw new Error("Code de livraison incorrect");


      // Record agent signature + auto-record buyer signature so settlement fires
      const { error: sigErr } = await supabaseAdmin.from("order_signatures").insert([
        { order_id: data.order_id, role: "agent", signer_id: userId, notes: data.notes ?? null, proof_url: data.proof_url ?? null },
        { order_id: data.order_id, role: "buyer", signer_id: order.buyer_id, notes: "Confirmé via code de livraison" },
      ]);
      if (sigErr) throw new Error(sigErr.message);
      return { ok: true };
    }

    // role === "buyer": self-confirmation without code
    if (order.buyer_id !== userId) throw new Error("Non autorisé");
    const { error: sigErr } = await supabaseAdmin.from("order_signatures").insert({
      order_id: data.order_id, role: "buyer", signer_id: userId, notes: data.notes ?? null, proof_url: data.proof_url ?? null,
    });
    if (sigErr) throw new Error(sigErr.message);
    return { ok: true };
  });


// ---------------------------------------------------------------
// Charge Mobile Money at delivery time (agent-triggered for a COD order)
//  - only the assigned delivery agent may trigger the charge
//  - initializes + completes a NotchPay Mobile Money payment for the total
//  - webhook flips the wallet_transactions row to completed
// ---------------------------------------------------------------
const chargeCodSchema = z.object({
  order_id: z.string().uuid(),
  momo_channel: z.enum(["cm.mtn", "cm.orange"]),
  momo_phone: z.string().min(8).max(20),
});

export const chargeCodOrderMomo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => chargeCodSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: order } = await supabase
      .from("orders")
      .select("id, buyer_id, delivery_agency_id, total_cfa, payment_method, status")
      .eq("id", data.order_id).single();
    if (!order) throw new Error("Commande introuvable");
    if (order.payment_method !== "cod") throw new Error("Cette commande n'est pas en paiement à la livraison");
    if (["settled","refunded","cancelled"].includes(order.status)) {
      throw new Error("Commande déjà clôturée");
    }

    const { data: adminRow } = await supabase
      .from("user_roles").select("user_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
    const isAdmin = !!adminRow;
    if (!isAdmin) {
      if (!order.delivery_agency_id) throw new Error("Aucune agence assignée");
      const { data: agency } = await supabase.from("delivery_agencies")
        .select("owner_id").eq("id", order.delivery_agency_id!).single();
      if (!agency || agency.owner_id !== userId) throw new Error("Agent non autorisé");
    }

    const reference = `codord_${order.id}_${Date.now()}`;
    const phone = data.momo_phone.replace(/\s+/g, "");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Montant encaissé = décompte serveur (escrow), jamais la valeur portée par la commande.
    const expectedTotal = await expectedOrderTotal(supabaseAdmin, order.id);
    if (Number(order.total_cfa) !== expectedTotal) {
      throw new Error("Incohérence de montant détectée sur cette commande — encaissement bloqué.");
    }

    {
      const apay = await import("@/lib/apay.server");
      if (apay.apayConfigured()) {
        await apay.apayCollectForOrder(supabaseAdmin, {
          reference, orderId: order.id, amount: expectedTotal, phone, channel: data.momo_channel,
          description: `Encaissement livraison ${order.id.slice(0, 8)}`, metadata: { cod: true },
        });
        return { reference, trx_ref: reference, status: "pending" as const };
      }
    }
    const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
    const secretKey = process.env.NOTCHPAY_SECRET_KEY;
    if (!publicKey || !secretKey) throw new Error("NotchPay non configuré");

    // 1. Insert pending row FIRST — guarantees the webhook can match on provider_ref.
    await supabaseAdmin.from("wallet_transactions").insert({
      wallet_id: PLATFORM_WALLET_ID,
      direction: "credit",
      amount_fcfa: expectedTotal,
      category: "escrow_hold",
      status: "pending",
      description: `Encaissement livraison ${order.id.slice(0,8)}`,
      related_order_id: order.id,
      provider: "notchpay",
      provider_ref: reference,
      metadata: { channel: data.momo_channel, phone, order_id: order.id, cod: true },
    });

    // 2. Initialize the payment
    const initRes = await notchpayFetch(`/payments/initialize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: publicKey, "X-Grant": secretKey },
      body: JSON.stringify({
        amount: expectedTotal, currency: "XAF",
        description: `Paiement livraison ${order.id.slice(0,8)}`,
        reference,
        customer: { email: `${order.buyer_id}@order.agroconnect`, phone },
      }),
    });
    const initJson: any = await initRes.json().catch(() => ({}));
    if (!initRes.ok || !initJson?.transaction?.reference) {
      await supabaseAdmin.from("wallet_transactions")
        .update({ status: "failed", metadata: { channel: data.momo_channel, phone, order_id: order.id, cod: true, init_error: initJson } })
        .eq("provider", "notchpay").eq("provider_ref", reference);
      throw new Error(initJson?.message || `Échec initialisation (${initRes.status})`);
    }
    const trxRef = initJson.transaction.reference;

    // 3. Attach trx_ref for status polling
    await supabaseAdmin.from("wallet_transactions")
      .update({ metadata: { trx_ref: trxRef, channel: data.momo_channel, phone, order_id: order.id, cod: true } })
      .eq("provider", "notchpay").eq("provider_ref", reference);

    // 4. Complete → USSD prompt on buyer's phone
    const chargeRes = await notchpayFetch(`/payments/${trxRef}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: publicKey, "X-Grant": secretKey },
      body: JSON.stringify({ channel: data.momo_channel, data: { phone } }),
    });
    if (!chargeRes.ok) {
      const j: any = await chargeRes.json().catch(() => ({}));
      await supabaseAdmin.from("wallet_transactions")
        .update({ status: "failed", metadata: { error: j } })
        .eq("provider", "notchpay").eq("provider_ref", reference);
      throw new Error(j?.message || `Échec du paiement (${chargeRes.status})`);
    }

    return { reference, trx_ref: trxRef, status: "pending" as const };
  });



// ---------------------------------------------------------------
// Redeem points → wallet credit (100 pts = 100 FCFA)
// ---------------------------------------------------------------
const redeemSchema = z.object({ points: z.number().int().positive().max(1_000_000) });

export const redeemPoints = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => redeemSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: avail } = await supabase.rpc("available_points", { _user: userId });
    if (!avail || Number(avail) < data.points) throw new Error("Points insuffisants");

    const { data: wallet } = await supabase.from("wallets")
      .select("id").eq("owner_kind","user").eq("owner_id",userId).eq("kind","general").single();
    if (!wallet) throw new Error("Portefeuille introuvable");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("point_ledger").insert({
      user_id: userId, direction: "redeem", points: data.points, status: "used",
      description: `Conversion ${data.points} pts → portefeuille`,
    });
    await supabaseAdmin.from("wallet_transactions").insert({
      wallet_id: wallet.id, direction: "credit", amount_fcfa: data.points,
      category: "points_redeem", status: "completed",
      description: `Conversion de ${data.points} points`,
    });
    return { credited_fcfa: data.points };
  });

// ---------------------------------------------------------------
// Upsert delivery agency (transporter signup / edit)
// ---------------------------------------------------------------
const agencySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(2).max(100),
  phone: z.string().max(20).optional(),
  region: z.string().max(80).optional(),
  zone: z.string().max(200).optional(),
  base_fee_fcfa: z.number().int().min(0).max(1_000_000),
  service_type: z.enum(["urban", "interurban", "both"]).optional(),
  fee_tiers: z.array(z.object({
    max_kg: z.number().min(0).max(10_000),
    fee_fcfa: z.number().int().min(0).max(1_000_000),
  })).max(20).optional(),
});

export const upsertMyDeliveryAgency = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => agencySchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const payload: any = {
      owner_id: userId,
      name: data.name,
      phone: data.phone ?? null,
      region: data.region ?? null,
      zone: data.zone ?? null,
      base_fee_fcfa: data.base_fee_fcfa,
    };
    if (data.service_type) payload.service_type = data.service_type;
    if (data.fee_tiers) payload.fee_tiers = data.fee_tiers;
    if (data.id) {
      const { error } = await supabase.from("delivery_agencies").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await supabase.from("delivery_agencies").insert(payload).select("id").single();
    if (error || !row) throw new Error(error?.message ?? "Erreur");
    return { id: row.id };
  });

// ---------------------------------------------------------------
// Claim delivery — first active transporter to click wins the assignment.
// Uses a conditional UPDATE gated by delivery_agency_id IS NULL so the DB
// itself picks a single winner (no race).
// ---------------------------------------------------------------
const claimSchema = z.object({ order_id: z.string().uuid() });

export const claimDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => claimSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: agency } = await supabase
      .from("delivery_agencies")
      .select("id, is_active")
      .eq("owner_id", userId)
      .maybeSingle();
    if (!agency) throw new Error("Vous devez créer votre agence de livraison avant de prendre une commande.");
    if (!agency.is_active) throw new Error("Votre agence n'est pas encore activée par l'administrateur.");

    const { data: updated, error } = await supabase
      .from("orders")
      .update({ delivery_agency_id: agency.id })
      .eq("id", data.order_id)
      .is("delivery_agency_id", null)
      .eq("fulfillment_mode", "delivery")
      .in("status", ["paid", "shipped"])
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) throw new Error("Commande déjà prise en charge par un autre transporteur.");

    // Also link escrow row for consistent settlement
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("order_escrow")
      .update({ agency_id: agency.id })
      .eq("order_id", data.order_id);

    // Notify buyer
    const { data: ord } = await supabaseAdmin
      .from("orders").select("buyer_id").eq("id", data.order_id).single();
    if (ord?.buyer_id) {
      await supabaseAdmin.from("notifications").insert({
        user_id: ord.buyer_id,
        title: "Livreur assigné",
        body: `Un transporteur a pris en charge votre commande #${data.order_id.slice(0, 8)}.`,
        link: `/orders/${data.order_id}`,
      });
    }
    return { ok: true, agency_id: agency.id };
  });

// ---------------------------------------------------------------
// Admin takeover: create/reuse the admin's fallback agency and assign it
// to the target order so the platform can act as delivery agent.
// ---------------------------------------------------------------
const takeoverSchema = z.object({ order_id: z.string().uuid() });

export const adminTakeoverDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => takeoverSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: adminRow } = await supabase
      .from("user_roles").select("user_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Get or create admin fallback agency
    let { data: agency } = await supabaseAdmin
      .from("delivery_agencies")
      .select("id").eq("owner_id", userId).maybeSingle();
    if (!agency) {
      const { data: created, error: cErr } = await supabaseAdmin
        .from("delivery_agencies")
        .insert({
          owner_id: userId,
          name: "AgroConnect (livraison plateforme)",
          region: null, zone: null, phone: null,
          base_fee_fcfa: 1000, is_active: true, approval_status: "approved" as any,
        })
        .select("id").single();
      if (cErr || !created) throw new Error(cErr?.message ?? "Impossible de créer l'agence");
      agency = created;
    }

    const { error: uErr } = await supabaseAdmin
      .from("orders")
      .update({ delivery_agency_id: agency.id })
      .eq("id", data.order_id);
    if (uErr) throw new Error(uErr.message);

    return { ok: true, agency_id: agency.id };
  });


// ---------------------------------------------------------------
// Update delivery mode / agency on an unpaid order
//  - buyer-only, order must be pending_payment (no successful charge yet)
//  - recomputes delivery_fee, total_cfa, and syncs order_escrow
//  - cancels any pending NotchPay wallet_transactions so a fresh init can run
// ---------------------------------------------------------------
const updateDeliverySchema = z.object({
  order_id: z.string().uuid(),
  fulfillment_mode: z.enum(["delivery", "pickup"]),
  delivery_agency_id: z.string().uuid().optional(),
  address: z.string().min(3).max(300).optional(),
}).superRefine((val, ctx) => {
  if (val.fulfillment_mode === "delivery" && !val.delivery_agency_id) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["delivery_agency_id"], message: "Sélectionnez une agence de livraison." });
  }
});

export const updateOrderDelivery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateDeliverySchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: order, error: oErr } = await supabase
      .from("orders")
      .select("id, buyer_id, status, payment_method, total_weight_kg, delivery_fee_fcfa, delivery_agency_id, fulfillment_mode, delivery_address")
      .eq("id", data.order_id).single();
    if (oErr || !order) throw new Error("Commande introuvable");
    if (order.buyer_id !== userId) throw new Error("Non autorisé");
    if (order.status !== "pending_payment") {
      throw new Error("La livraison ne peut être modifiée qu'avant le paiement");
    }
    if (order.payment_method === "cod" && data.fulfillment_mode === "pickup") {
      throw new Error("Le paiement à la livraison n'est pas disponible pour un retrait sur place.");
    }

    let deliveryFee = 0;
    let chosenAgencyId: string | null = null;
    if (data.fulfillment_mode === "delivery") {
      const { data: agency, error: agencyErr } = await supabase
        .from("delivery_agencies")
        .select("id, base_fee_fcfa, fee_tiers, is_active")
        .eq("id", data.delivery_agency_id!)
        .single();
      if (agencyErr || !agency) throw new Error("Agence de livraison introuvable");
      if (!agency.is_active) throw new Error("Cette agence n'est pas active");
      chosenAgencyId = agency.id as string;
      deliveryFee = tierFee((agency as any).fee_tiers, Number(order.total_weight_kg ?? 0))
        ?? Number((agency as any).base_fee_fcfa ?? 0);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Recompute total from existing escrow subtotal (immutable at this stage)
    const { data: esc } = await supabaseAdmin
      .from("order_escrow").select("subtotal_fcfa").eq("order_id", order.id).single();
    const subtotal = Number(esc?.subtotal_fcfa ?? 0);
    const grandTotal = subtotal + deliveryFee;

    const { error: uErr } = await supabaseAdmin.from("orders").update({
      fulfillment_mode: data.fulfillment_mode,
      delivery_agency_id: chosenAgencyId,
      delivery_fee_fcfa: deliveryFee,
      total_cfa: grandTotal,
      delivery_address: data.address ?? order.delivery_address,
    }).eq("id", order.id);
    if (uErr) throw new Error(uErr.message);

    await supabaseAdmin.from("order_escrow").update({
      delivery_fee_fcfa: deliveryFee,
      agency_id: chosenAgencyId,
    }).eq("order_id", order.id);

    // Void any pending NotchPay init tied to the old amount so a fresh
    // /payments/initialize can be started at the new total.
    await supabaseAdmin.from("wallet_transactions").update({ status: "cancelled" })
      .eq("related_order_id", order.id)
      .in("provider", ["notchpay", "apay"])
      .eq("status", "pending");

    await supabaseAdmin.rpc("log_order_event", {
      _order: order.id,
      _kind: "delivery_updated",
      _actor: userId,
      _actor_role: "buyer",
      _message: `Livraison mise à jour : ${data.fulfillment_mode === "pickup" ? "retrait sur place" : "livraison à domicile"}${deliveryFee ? ` (${deliveryFee} FCFA)` : ""}`,
      _meta: { fulfillment_mode: data.fulfillment_mode, delivery_agency_id: chosenAgencyId, delivery_fee_fcfa: deliveryFee, total_cfa: grandTotal },
    });

    return { ok: true, delivery_fee_fcfa: deliveryFee, total_cfa: grandTotal, delivery_agency_id: chosenAgencyId };
  });

