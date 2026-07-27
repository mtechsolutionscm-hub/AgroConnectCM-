// Server-only helper — DO NOT import from route/component modules directly.
// Shared finalization for NotchPay references. Called by:
//   • /api/public/notchpay-webhook  (live push, signature-verified)
//   • /api/public/notchpay-reconcile (cron sweep every 5 min)
//   • reconcileNotchpayNow          (admin one-off sweep)
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const NOTCHPAY_BASE = "https://api.notchpay.co";
const PLATFORM_WALLET_ID = "4c98d704-abaf-4e37-a109-cb39c5b38f21";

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
          const { error: cErr } = await supabaseAdmin.from("wallet_transactions").insert({
            wallet_id: PLATFORM_WALLET_ID,
            direction: "credit",
            amount_fcfa: meta.platform_fee,
            category: "commission",
            status: "completed",
            description: `Commission plateforme commande ${pendingTx.related_order_id.slice(0, 8)}`,
            related_order_id: pendingTx.related_order_id,
          });
          if (cErr && !/duplicate|unique/i.test(cErr.message)) throw new Error(cErr.message);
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
            const { error: cErr } = await supabaseAdmin.from("wallet_transactions").insert({
              wallet_id: cw.id,
              direction: "credit",
              amount_fcfa: meta.coop_fee,
              category: "commission",
              status: "completed",
              description: `Commission coop commande ${pendingTx.related_order_id.slice(0, 8)}`,
              related_order_id: pendingTx.related_order_id,
            });
            if (cErr && !/duplicate|unique/i.test(cErr.message)) throw new Error(cErr.message);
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
 * Sweep every pending or recently-failed NotchPay ref from the last N days
 * and reconcile against NotchPay's live status. Recently-failed rows are
 * re-checked because an `initialize.request` may have failed on our side
 * while NotchPay actually created the transaction and later fired the
 * `payment.complete` webhook (late webhook / init failure).
 */
export async function sweepPendingNotchpay(daysBack = 7) {
  const cutoff = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows } = await supabaseAdmin
    .from("wallet_transactions")
    .select("provider_ref, status")
    .eq("provider", "notchpay")
    .in("status", ["pending", "failed"])
    .gte("created_at", cutoff)
    .limit(500);

  const summary = { checked: 0, completed: 0, failed: 0, still_pending: 0, noop: 0, recovered: 0 };
  for (const row of rows ?? []) {
    if (!row.provider_ref) continue;
    summary.checked++;
    try {
      const outcome = await finalizeNotchpayReference(row.provider_ref);
      if (outcome === "completed") {
        summary.completed++;
        if (row.status === "failed") summary.recovered++;
      } else if (outcome === "failed") summary.failed++;
      else if (outcome === "pending") summary.still_pending++;
      else summary.noop++;
    } catch (_e) {
      summary.still_pending++;
    }
  }
  return summary;
}

/**
 * Per-order reconciliation. Called by the buyer/admin from the order page or
 * by an automated retry. Reconciles every NotchPay attempt tied to this order
 * against NotchPay's live status — handles late webhooks AND init failures.
 */
export async function reconcileOrder(orderId: string) {
  const { data: txs } = await supabaseAdmin
    .from("wallet_transactions")
    .select("provider_ref, status")
    .eq("provider", "notchpay")
    .eq("related_order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(20);

  const results: Array<{ reference: string; before: string; after: FinalizeOutcome }> = [];
  for (const tx of txs ?? []) {
    if (!tx.provider_ref) continue;
    let outcome: FinalizeOutcome = "noop";
    try {
      outcome = await finalizeNotchpayReference(tx.provider_ref);
    } catch (_e) {
      outcome = "pending";
    }
    results.push({ reference: tx.provider_ref, before: tx.status, after: outcome });
  }

  const { data: order } = await supabaseAdmin
    .from("orders").select("id, status").eq("id", orderId).maybeSingle();

  return {
    attempts: results.length,
    recovered: results.filter((r) => r.before !== "completed" && r.after === "completed").length,
    order_status: order?.status ?? null,
    details: results,
  };
}

