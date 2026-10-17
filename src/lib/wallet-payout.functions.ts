import { notchpayFetch } from "@/lib/notchpay-fetch";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const NOTCHPAY_BASE = "https://api.notchpay.co";

const requestSchema = z.object({
  wallet_id: z.string().uuid(),
  amount_fcfa: z.number().int().positive().max(5_000_000),
  channel: z.enum(["cm.mtn", "cm.orange"]),
  phone: z.string().min(8).max(20),
});

/**
 * Request a Mobile Money payout from a wallet.
 * Immediately places a HOLD (pending debit) equal to the amount, so the
 * available balance drops and the funds cannot be re-spent while admin reviews.
 */
export const requestPayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => requestSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: allowed } = await supabase.rpc("can_access_wallet", {
      _user: userId, _wallet: data.wallet_id,
    });
    if (!allowed) throw new Error("Portefeuille inaccessible");

    const { data: wallet } = await supabase.from("wallets")
      .select("balance_fcfa,kind").eq("id", data.wallet_id).single();
    if (!wallet) throw new Error("Portefeuille introuvable");
    // Available = balance minus payouts already on hold (pending)
    const { data: holds } = await supabase.from("wallet_transactions")
      .select("amount_fcfa").eq("wallet_id", data.wallet_id)
      .eq("category", "payout").eq("status", "pending").eq("direction", "debit");
    const held = (holds ?? []).reduce((s, h: any) => s + Number(h.amount_fcfa), 0);
    const available = Number(wallet.balance_fcfa) - held;
    if (available < data.amount_fcfa) {
      throw new Error(`Solde disponible insuffisant (${Math.max(0, available)} FCFA, ${held} FCFA déjà en attente de retrait)`);
    }

    // Create pending debit (hold) — will be flipped to completed on approval
    const { data: holdTx, error: txErr } = await supabase
      .from("wallet_transactions")
      .insert({
        wallet_id: data.wallet_id,
        direction: "debit",
        amount_fcfa: data.amount_fcfa,
        category: "payout",
        status: "pending",
        description: "Demande de retrait Mobile Money",
        provider: (await import("@/lib/apay.server")).apayConfigured() ? "apay" : "notchpay_payout",
        provider_ref: `payout_${data.wallet_id}_${Date.now()}`,
        metadata: { channel: data.channel, phone: data.phone },
        created_by: userId,
      })
      .select("id")
      .single();
    if (txErr) throw new Error(txErr.message);

    const { data: req, error: reqErr } = await supabase
      .from("payout_requests")
      .insert({
        user_id: userId,
        wallet_id: data.wallet_id,
        amount_fcfa: data.amount_fcfa,
        channel: data.channel,
        phone: data.phone.replace(/\s+/g, ""),
        hold_tx_id: holdTx.id,
      })
      .select()
      .single();
    if (reqErr) throw new Error(reqErr.message);

    // Small withdrawals (< 5 000 FCFA) are paid out instantly, no admin review.
    if (data.amount_fcfa >= AUTO_PAYOUT_LIMIT) {
      return { id: req.id, status: req.status as string, auto: false, message: "Demande envoyée pour validation" };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const phone = data.phone.replace(/\s+/g, "");
    const result = await sendNotchpayTransfer({
      amount: data.amount_fcfa, channel: data.channel, phone, reference: `payout_${req.id}`,
      description: `Retrait AgroConnect ${req.id.slice(0, 8)}`,
    });

    if (!result.ok) {
      // Refund the hold immediately
      await supabaseAdmin.from("wallet_transactions")
        .update({ status: "failed", metadata: { channel: data.channel, phone, error: result.error } })
        .eq("id", holdTx.id);
      await supabaseAdmin.from("payout_requests")
        .update({ status: "failed", admin_note: `Auto: ${result.error}`.slice(0, 500), provider: "notchpay" })
        .eq("id", req.id);
      throw new Error(`Retrait refusé par l'opérateur : ${result.error}. Votre solde n'a pas été débité.`);
    }

    await supabaseAdmin.from("wallet_transactions")
      .update({ status: "completed", metadata: { channel: data.channel, phone, provider_ref: result.ref, apay_ref: result.ref, auto: true } })
      .eq("id", holdTx.id);
    const paid = ["complete", "completed", "success", "sent"].includes(result.status);
    await supabaseAdmin.from("payout_requests").update({
      status: paid ? "paid" : "processing", provider: "apay", provider_ref: result.ref,
      admin_note: "Retrait automatique (< 5 000 FCFA)", reviewed_at: new Date().toISOString(),
    }).eq("id", req.id);

    return {
      id: req.id, status: paid ? "paid" : "processing", auto: true,
      message: paid ? "Argent envoyé sur votre Mobile Money" : "Transfert en cours vers votre Mobile Money",
    };
  });

const AUTO_PAYOUT_LIMIT = 5000;

async function sendNotchpayTransfer(p: {
  amount: number; channel: string; phone: string; reference: string; description: string;
}): Promise<{ ok: true; ref: string | null; status: string } | { ok: false; error: string }> {
  const apay = await import("@/lib/apay.server");
  if (apay.apayConfigured()) {
    try {
      const phone = p.phone.startsWith("+") ? p.phone : `+237${p.phone.replace(/^237/, "")}`;
      const r = await apay.apayDisburse({ amount: p.amount, account: phone, channel: apay.apayChannel(p.channel), reference: p.reference, note: p.description });
      if (!r.ok) return { ok: false, error: String(r.data?.error?.message ?? r.data?.error?.code ?? `APAY ${r.status}`) };
      return { ok: true, ref: r.data?.reference ?? p.reference, status: String(r.data?.status ?? "pending").toLowerCase() };
    } catch (e: any) { return { ok: false, error: e?.message || "Erreur APAY" }; }
  }
  const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
  const secretKey = process.env.NOTCHPAY_SECRET_KEY;
  if (!publicKey || !secretKey) return { ok: false, error: "NotchPay non configuré" };
  try {
    const res = await notchpayFetch(`/transfers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: publicKey, "X-Grant": secretKey },
      body: JSON.stringify({
        amount: p.amount, currency: "XAF", channel: p.channel, description: p.description,
        beneficiary: { phone: p.phone, name: "AgroConnect user" }, reference: p.reference,
      }),
    });
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: String(j?.message || `HTTP ${res.status}`) };
    return {
      ok: true,
      ref: j?.transfer?.reference ?? j?.reference ?? null,
      status: String(j?.transfer?.status ?? j?.status ?? "processing").toLowerCase(),
    };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Erreur réseau" };
  }
}

const decideSchema = z.object({
  payout_id: z.string().uuid(),
  action: z.enum(["approve", "reject", "mark_paid", "mark_failed"]),
  note: z.string().max(500).optional(),
});

/**
 * Admin approves or rejects a payout request.
 * On approve → attempts NotchPay disbursement and marks tx completed on success.
 * On reject  → cancels the pending hold so funds return to available balance.
 */
export const decidePayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => decideSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: adminRow } = await supabase.from("user_roles")
      .select("user_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");


    const { data: req } = await supabase.from("payout_requests")
      .select("*").eq("id", data.payout_id).single();
    if (!req) throw new Error("Demande introuvable");

    // Stuck "processing" payouts: admin confirms manual payment or refunds
    if (data.action === "mark_paid" || data.action === "mark_failed") {
      if (req.status !== "processing" && req.status !== "approved") throw new Error("Demande non en cours");
      if (data.action === "mark_failed" && req.hold_tx_id) {
        // Flipping completed → failed returns the funds via apply_wallet_tx
        await supabase.from("wallet_transactions")
          .update({ status: "failed", metadata: { failed: true, note: data.note } })
          .eq("id", req.hold_tx_id);
      }
      await supabase.from("payout_requests").update({
        status: data.action === "mark_paid" ? "paid" : "failed",
        admin_note: data.note ?? req.admin_note,
        reviewed_by: userId, reviewed_at: new Date().toISOString(),
      }).eq("id", req.id);
      return { ok: true, status: data.action === "mark_paid" ? "paid" : "failed" };
    }

    if (req.status !== "pending") throw new Error("Demande déjà traitée");

    if (data.action === "reject") {
      // Cancel hold — set the pending debit to failed so no ledger post
      await supabase.from("wallet_transactions")
        .update({ status: "failed", metadata: { rejected: true, note: data.note } })
        .eq("id", req.hold_tx_id!);
      await supabase.from("payout_requests")
        .update({
          status: "rejected", admin_note: data.note ?? null,
          reviewed_by: userId, reviewed_at: new Date().toISOString(),
        })
        .eq("id", req.id);
      return { ok: true, status: "rejected" };
    }

    // Re-check the wallet still holds the funds before paying out
    const { data: w } = await supabase.from("wallets")
      .select("balance_fcfa").eq("id", req.wallet_id).single();
    if (!w || Number(w.balance_fcfa) < Number(req.amount_fcfa)) {
      throw new Error("Solde du portefeuille insuffisant pour ce retrait — refusez la demande");
    }

    // Approve → APAY (or NotchPay fallback) payout
    let providerRef: string | null = null;
    let providerStatus: string = "processing";
    const sent = await sendNotchpayTransfer({
      amount: Number(req.amount_fcfa), channel: req.channel, phone: req.phone,
      reference: `payout_${req.id}`, description: `Retrait AgroConnect ${req.id.slice(0, 8)}`,
    });
    if (!sent.ok) throw new Error(`Transfert refusé : ${sent.error}. Rien n'a été débité.`);
    providerRef = sent.ref; providerStatus = sent.status;

    // Mark hold as completed (funds officially leave wallet)
    await supabase.from("wallet_transactions")
      .update({
        status: "completed",
        metadata: {
          channel: req.channel, phone: req.phone,
          approved_by: userId, provider_ref: providerRef, apay_ref: providerRef,
        },
      })
      .eq("id", req.hold_tx_id!);

    await supabase.from("payout_requests")
      .update({
        status: providerStatus === "complete" || providerStatus === "completed" ? "paid" : "processing",
        provider: "apay",
        provider_ref: providerRef,
        admin_note: data.note ?? null,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", req.id);

    return { ok: true, status: providerStatus };
  });
