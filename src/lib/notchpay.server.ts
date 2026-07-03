// Server-only helper — DO NOT import from route/component modules directly.
// Shared finalization for NotchPay references. Called by:
//   • /api/public/notchpay-webhook  (live push, signature-verified)
//   • /api/public/notchpay-reconcile (cron sweep every 5 min)
//   • reconcileNotchpayNow          (admin one-off sweep)
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const NOTCHPAY_BASE = "https://api.notchpay.co";
const PLATFORM_WALLET_ID = "00000000-0000-0000-0000-000000000001";

type FinalizeOutcome = "completed" | "failed" | "pending" | "noop";

/**
 * Apply the terminal state of a NotchPay payment to our wallet_transactions
 * + orders. Safe to call many times — every UPDATE filters `neq('status','completed')`
 * and the pg triggers apply the wallet balance delta exactly once.
 *
 * @param reference — our internal reference stored as provider_ref (e.g. `ord_<uuid>_<ts>` or `wal_<uuid>_<ts>`)
 * @param data      — optional payload from webhook body; when absent we look it up via HTTP
 * @param event     — optional webhook event name (e.g. `payment.complete`)
 */
export async function finalizeNotchpayReference(
  reference: string,
  data?: any,
  event?: string,
): Promise<FinalizeOutcome> {
  const { data: pendingTx } = await supabaseAdmin
    .from("wallet_transactions")
    .select("*")
    .eq("provider", "notchpay")
    .eq("provider_ref", reference)
    .maybeSingle();

  if (!pendingTx) return "noop";
  if (pendingTx.status === "completed") return "completed";

  // If we don't have push data, ask NotchPay for the current status
  let paymentData = data;
  if (!paymentData) {
    const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
    const secretKey = process.env.NOTCHPAY_SECRET_KEY;
    if (!publicKey || !secretKey) throw new Error("NotchPay non configuré");
    const meta = (pendingTx.metadata ?? {}) as Record<string, any>;
    const trxRef: string | undefined = meta.trx_ref;
    if (!trxRef) return "pending";
    const res = await fetch(`${NOTCHPAY_BASE}/payments/${trxRef}`, {
      method: "GET",
      headers: { Authorization: publicKey, "X-Grant": secretKey },
    });
    if (!res.ok) return "pending";
    const j: any = await res.json().catch(() => ({}));
    paymentData = j?.transaction ?? j?.data ?? j ?? {};
  }

  const status = String(paymentData?.status ?? "").toLowerCase();
  const success =
    event === "payment.complete" ||
    event === "payment.success" ||
    status === "complete" ||
    status === "completed" ||
    status === "success";
  const failure =
    event === "payment.failed" ||
    event === "payment.canceled" ||
    status === "failed" ||
    status === "canceled" ||
    status === "cancelled" ||
    status === "expired";

  if (success) {
    await supabaseAdmin
      .from("wallet_transactions")
      .update({
        status: "completed",
        metadata: {
          ...((pendingTx.metadata ?? {}) as Record<string, unknown>),
          webhook: paymentData,
          finalized_at: new Date().toISOString(),
        },
      })
      .eq("provider", "notchpay")
      .eq("provider_ref", reference)
      .neq("status", "completed");

    if (reference.startsWith("ord_") && pendingTx.related_order_id) {
      const meta: any = pendingTx.metadata ?? {};
      await supabaseAdmin
        .from("orders")
        .update({ status: "paid" })
        .eq("id", pendingTx.related_order_id)
        .neq("status", "paid")
        .neq("status", "shipped")
        .neq("status", "delivered_by_agent")
        .neq("status", "settled");

      if (meta.platform_fee > 0) {
        // Avoid double-crediting on repeated calls: skip if already credited
        const { data: existing } = await supabaseAdmin
          .from("wallet_transactions")
          .select("id")
          .eq("related_order_id", pendingTx.related_order_id)
          .eq("category", "commission")
          .eq("wallet_id", PLATFORM_WALLET_ID)
          .maybeSingle();
        if (!existing) {
          await supabaseAdmin.from("wallet_transactions").insert({
            wallet_id: PLATFORM_WALLET_ID,
            direction: "credit",
            amount_fcfa: meta.platform_fee,
            category: "commission",
            status: "completed",
            description: `Commission plateforme commande ${pendingTx.related_order_id.slice(0, 8)}`,
            related_order_id: pendingTx.related_order_id,
          });
        }
      }
      if (meta.coop_fee > 0 && meta.coop_id) {
        const { data: cw } = await supabaseAdmin
          .from("wallets")
          .select("id")
          .eq("owner_kind", "cooperative")
          .eq("owner_id", meta.coop_id)
          .eq("kind", "general")
          .single();
        if (cw) {
          const { data: existing } = await supabaseAdmin
            .from("wallet_transactions")
            .select("id")
            .eq("related_order_id", pendingTx.related_order_id)
            .eq("category", "commission")
            .eq("wallet_id", cw.id)
            .maybeSingle();
          if (!existing) {
            await supabaseAdmin.from("wallet_transactions").insert({
              wallet_id: cw.id,
              direction: "credit",
              amount_fcfa: meta.coop_fee,
              category: "commission",
              status: "completed",
              description: `Commission coop commande ${pendingTx.related_order_id.slice(0, 8)}`,
              related_order_id: pendingTx.related_order_id,
            });
          }
        }
      }
    }
    return "completed";
  }

  if (failure) {
    await supabaseAdmin
      .from("wallet_transactions")
      .update({
        status: "failed",
        metadata: {
          ...((pendingTx.metadata ?? {}) as Record<string, unknown>),
          webhook: paymentData,
          finalized_at: new Date().toISOString(),
        },
      })
      .eq("provider", "notchpay")
      .eq("provider_ref", reference)
      .neq("status", "completed");
    if (reference.startsWith("ord_") && pendingTx.related_order_id) {
      await supabaseAdmin
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", pendingTx.related_order_id)
        .in("status", ["pending_payment"]);
    }
    return "failed";
  }

  return "pending";
}

/**
 * Sweep every pending NotchPay ref from the last N days and reconcile.
 * Called by the cron endpoint and by the admin one-off button.
 */
export async function sweepPendingNotchpay(daysBack = 7) {
  const cutoff = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
  const { data: pending } = await supabaseAdmin
    .from("wallet_transactions")
    .select("provider_ref")
    .eq("provider", "notchpay")
    .eq("status", "pending")
    .gte("created_at", cutoff)
    .limit(200);

  const summary = { checked: 0, completed: 0, failed: 0, still_pending: 0, noop: 0 };
  for (const row of pending ?? []) {
    if (!row.provider_ref) continue;
    summary.checked++;
    try {
      const outcome = await finalizeNotchpayReference(row.provider_ref);
      if (outcome === "completed") summary.completed++;
      else if (outcome === "failed") summary.failed++;
      else if (outcome === "pending") summary.still_pending++;
      else summary.noop++;
    } catch (e) {
      summary.still_pending++;
    }
  }
  return summary;
}
