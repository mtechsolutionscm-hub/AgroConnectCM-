import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Admin-only manual reconciliation sweep.
 */
export const reconcileNotchpayNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: adminRow } = await context.supabase
      .from("user_roles").select("user_id")
      .eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");
    const { sweepPendingNotchpay } = await import("@/lib/notchpay.server");
    return await sweepPendingNotchpay(30);
  });

/**
 * Admin-only NotchPay webhook simulator (sandbox + live).
 * Creates a synthetic pending wallet_transactions row for the given order,
 * then calls finalizeNotchpayReference with a fake payload (success/failure).
 * Verifies end-to-end: wallet_transactions.status, orders.status, notifications.
 */
export const simulateNotchpayWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { orderId: string; outcome: "success" | "failed"; mode: "sandbox" | "live" }) => d)
  .handler(async ({ data, context }) => {
    const { data: adminRow } = await context.supabase
      .from("user_roles").select("user_id")
      .eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { finalizeNotchpayReference } = await import("@/lib/notchpay.server");

    const { data: order, error: oErr } = await supabaseAdmin
      .from("orders")
      .select("id, buyer_id, total_cfa, status")
      .eq("id", data.orderId)
      .maybeSingle();
    if (oErr || !order) throw new Error("Commande introuvable");

    const { data: wallet } = await supabaseAdmin
      .from("wallets")
      .select("id")
      .eq("owner_kind", "user")
      .eq("owner_id", order.buyer_id)
      .eq("kind", "general")
      .maybeSingle();
    if (!wallet) throw new Error("Portefeuille acheteur introuvable");

    const reference = `ord_${order.id}_${Date.now()}_sim`;
    const priorStatus = order.status;

    // Insert a synthetic pending tx (idempotent via unique provider_ref)
    const { error: insErr } = await supabaseAdmin.from("wallet_transactions").insert({
      wallet_id: wallet.id,
      direction: "debit",
      amount_fcfa: order.total_cfa,
      category: "purchase",
      status: "pending",
      provider: "notchpay",
      provider_ref: reference,
      related_order_id: order.id,
      description: `[SIMULATION ${data.mode}] Paiement commande ${order.id.slice(0, 8)}`,
      metadata: { simulated: true, mode: data.mode, trx_ref: `sim_${data.mode}_${Date.now()}` },
    });
    if (insErr) throw new Error(`Insertion échouée: ${insErr.message}`);

    const event = data.outcome === "success" ? "payment.complete" : "payment.failed";
    const payload = {
      status: data.outcome === "success" ? "complete" : "failed",
      merchant_reference: reference,
      amount: order.total_cfa,
      sandbox: data.mode === "sandbox",
    };

    const outcome = await finalizeNotchpayReference(reference, payload, event);

    const { data: finalOrder } = await supabaseAdmin
      .from("orders").select("status").eq("id", order.id).maybeSingle();
    const { data: finalTx } = await supabaseAdmin
      .from("wallet_transactions").select("status").eq("provider_ref", reference).maybeSingle();

    return {
      mode: data.mode,
      event,
      reference,
      outcome,
      order: { id: order.id, prior_status: priorStatus, new_status: finalOrder?.status ?? null },
      transaction: { status: finalTx?.status ?? null },
    };
  });

/**
 * Admin-only: recent NotchPay events (initialize → trx_ref → webhook → finalize)
 * with timestamps and latency, so you can verify status flips in < 1 min.
 */
export const listNotchpayEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { reference?: string; limit?: number } | undefined) => d ?? {})
  .handler(async ({ data, context }) => {
    const { data: adminRow } = await context.supabase
      .from("user_roles").select("user_id")
      .eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("notchpay_events")
      .select("id, reference, event, source, http_status, latency_ms, message, payload, created_at")
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 200, 500));
    if (data.reference) q = q.eq("reference", data.reference);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

