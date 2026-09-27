import { notchpayFetch } from "@/lib/notchpay-fetch";
// Server-only helper — DO NOT import from route/component modules directly.
// Idempotent NotchPay POST /payments/initialize + PUT /payments/{trx_ref} flow.
//
// Idempotency contract:
//   • Caller provides a stable `reference` (unique per payment attempt).
//   • On first call: inserts a pending wallet_transactions row keyed by
//     (provider, provider_ref), calls initialize, then charges via PUT.
//   • On retry with the SAME reference:
//       - the pending row already exists (unique index prevents dup insert);
//       - if a trx_ref is already stored → we SKIP /payments/initialize and
//         just re-issue the PUT charge (NotchPay treats same trx_ref idempotently);
//       - if not, we call initialize once more — NotchPay itself dedupes on
//         merchant reference and returns the same transaction.
//   • If the row is already `completed`, the call is a no-op success.
//   • If the row is `failed`, we reset to pending and retry.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logNotchpayEvent, type NotchpaySource } from "@/lib/notchpay-log.server";

const NOTCHPAY_BASE = "https://api.notchpay.co";

export type NotchpayInitInput = {
  reference: string;
  amount: number;
  phone: string;
  channel: "cm.mtn" | "cm.orange";
  description: string;
  customerEmail: string;
  source: NotchpaySource;
  // Only used when the pending row does not yet exist (first call).
  pendingRow?: {
    wallet_id: string;
    direction: "credit" | "debit";
    amount_fcfa: number;
    category: string;
    description: string;
    related_order_id?: string | null;
    metadata?: Record<string, unknown>;
  };
};

export type NotchpayInitResult = {
  reference: string;
  trx_ref: string;
  reused: boolean;
  status: "pending" | "completed";
};

export async function initializeNotchpayIdempotent(input: NotchpayInitInput): Promise<NotchpayInitResult> {
  const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
  const secretKey = process.env.NOTCHPAY_SECRET_KEY;
  if (!publicKey || !secretKey) throw new Error("NotchPay non configuré");

  // 1) Look up an existing row by (provider, provider_ref). The unique index
  //    guarantees at most one row per reference.
  const { data: existing } = await supabaseAdmin
    .from("wallet_transactions")
    .select("id, status, metadata")
    .eq("provider", "notchpay")
    .eq("provider_ref", input.reference)
    .maybeSingle();

  let trxRef: string | undefined = (existing?.metadata as any)?.trx_ref;
  let reused = existing !== null;

  if (!existing) {
    if (!input.pendingRow) throw new Error("pendingRow requis pour la première initialisation");
    const { error: insErr } = await supabaseAdmin.from("wallet_transactions").insert({
      ...input.pendingRow,
      status: "pending",
      provider: "notchpay",
      provider_ref: input.reference,
      metadata: { ...(input.pendingRow.metadata ?? {}) },
    } as any);

    // Concurrent duplicate → the other caller inserted first; treat as reused.
    if (insErr && !/duplicate|unique/i.test(insErr.message)) throw new Error(insErr.message);
    if (insErr) reused = true;
  } else if (existing.status === "completed") {
    await logNotchpayEvent({ reference: input.reference, event: "initialize.noop", source: input.source,
      message: "Transaction déjà completed — no-op idempotent",
      payload: { existing_status: existing.status } });
    return { reference: input.reference, trx_ref: trxRef ?? "", reused: true, status: "completed" };
  } else if (existing.status === "failed") {
    // Reset for retry
    await supabaseAdmin.from("wallet_transactions")
      .update({ status: "pending" })
      .eq("id", existing.id);
  }

  // 2) Call /payments/initialize only if we don't yet have a trx_ref.
  if (!trxRef) {
    await logNotchpayEvent({ reference: input.reference, event: "initialize.request", source: input.source,
      message: `Init MoMo ${input.channel} · ${input.amount} FCFA${reused ? " (retry)" : ""}`,
      payload: { amount: input.amount, channel: input.channel, reused } });
    const t0 = Date.now();
    const initRes = await notchpayFetch(`/payments/initialize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: publicKey, "X-Grant": secretKey,
                 "Idempotency-Key": input.reference },
      body: JSON.stringify({
        amount: input.amount, currency: "XAF",
        description: input.description,
        reference: input.reference,
        customer: { email: input.customerEmail, phone: input.phone },
      }),
    });
    const initJson: any = await initRes.json().catch(() => ({}));
    await logNotchpayEvent({ reference: input.reference, event: "initialize.response", source: input.source,
      http_status: initRes.status, latency_ms: Date.now() - t0,
      message: initRes.ok ? "Init acceptée" : `Init refusée: ${initJson?.message ?? "erreur"}`,
      payload: initJson });

    if (!initRes.ok || !initJson?.transaction?.reference) {
      await supabaseAdmin.from("wallet_transactions")
        .update({ status: "failed", metadata: { ...((existing?.metadata ?? {}) as any), init_error: initJson } })
        .eq("provider", "notchpay").eq("provider_ref", input.reference);
      throw new Error(initJson?.message || `Échec initialisation (${initRes.status})`);
    }
    trxRef = initJson.transaction.reference as string;

    await supabaseAdmin.from("wallet_transactions")
      .update({ metadata: { ...((existing?.metadata ?? {}) as any), trx_ref: trxRef,
                            channel: input.channel, phone: input.phone } })
      .eq("provider", "notchpay").eq("provider_ref", input.reference);
    await logNotchpayEvent({ reference: input.reference, event: "trx_ref.attached", source: input.source,
      message: `trx_ref NotchPay: ${trxRef}`, payload: { trx_ref: trxRef } });
  } else {
    await logNotchpayEvent({ reference: input.reference, event: "initialize.skipped", source: input.source,
      message: `Réutilise trx_ref existant: ${trxRef}`, payload: { trx_ref: trxRef } });
  }

  // 3) PUT /payments/{trx_ref} — safe to call again; NotchPay dedupes on trx_ref.
  const t1 = Date.now();
  const chargeRes = await notchpayFetch(`/payments/${trxRef}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: publicKey, "X-Grant": secretKey,
               "Idempotency-Key": `${input.reference}:charge` },
    body: JSON.stringify({ channel: input.channel, data: { phone: input.phone } }),
  });
  const chargeJson: any = await chargeRes.json().catch(() => ({}));
  await logNotchpayEvent({ reference: input.reference, event: "charge.response", source: input.source,
    http_status: chargeRes.status, latency_ms: Date.now() - t1,
    message: chargeRes.ok ? "USSD envoyé à l'acheteur" : `Charge KO: ${chargeJson?.message ?? "erreur"}`,
    payload: chargeJson });
  if (!chargeRes.ok) {
    // Do NOT mark as failed just for a charge retry error if the transaction is already in-flight.
    // Only mark failed when NotchPay explicitly says the transaction itself failed.
    const alreadyInFlight = chargeJson?.code === "transaction_already_processing"
      || /already/i.test(chargeJson?.message ?? "");
    if (!alreadyInFlight) {
      await supabaseAdmin.from("wallet_transactions")
        .update({ status: "failed" })
        .eq("provider", "notchpay").eq("provider_ref", input.reference);
      throw new Error(chargeJson?.message || `Échec du paiement (${chargeRes.status})`);
    }
  }

  return { reference: input.reference, trx_ref: trxRef!, reused, status: "pending" };
}
