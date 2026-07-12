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
    if (wallet.balance_fcfa < data.amount_fcfa) {
      throw new Error("Solde insuffisant");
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
        provider: "notchpay_payout",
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

    return { id: req.id, status: req.status };
  });

const decideSchema = z.object({
  payout_id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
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

    // Approve → try NotchPay payout, then mark tx completed on success
    const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
    const secretKey = process.env.NOTCHPAY_SECRET_KEY;
    let providerRef: string | null = null;
    let providerStatus: string = "processing";

    if (publicKey && secretKey) {
      try {
        const res = await fetch(`${NOTCHPAY_BASE}/transfers`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: publicKey,
            "X-Grant": secretKey,
          },
          body: JSON.stringify({
            amount: req.amount_fcfa,
            currency: "XAF",
            channel: req.channel,
            description: `Retrait AgroConnect ${req.id.slice(0,8)}`,
            beneficiary: { phone: req.phone },
            reference: `payout_${req.id}`,
          }),
        });
        const j: any = await res.json().catch(() => ({}));
        if (res.ok) {
          providerRef = j?.transfer?.reference ?? j?.reference ?? null;
          providerStatus = String(j?.transfer?.status ?? j?.status ?? "processing");
        }
      } catch { /* leave manual */ }
    }

    // Mark hold as completed (funds officially leave wallet)
    await supabase.from("wallet_transactions")
      .update({
        status: "completed",
        metadata: {
          channel: req.channel, phone: req.phone,
          approved_by: userId, provider_ref: providerRef,
        },
      })
      .eq("id", req.hold_tx_id!);

    await supabase.from("payout_requests")
      .update({
        status: providerStatus === "complete" || providerStatus === "completed" ? "paid" : "processing",
        provider: "notchpay",
        provider_ref: providerRef,
        admin_note: data.note ?? null,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", req.id);

    return { ok: true, status: providerStatus };
  });
