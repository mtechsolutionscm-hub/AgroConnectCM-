import { notchpayFetch } from "@/lib/notchpay-fetch";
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
  provider: "notchpay" | "apay" = "notchpay",
): Promise<FinalizeOutcome> {
  const { data: pendingTx } = await supabaseAdmin
    .from("wallet_transactions")
    .select("*")
    .eq("provider", provider)
    .eq("provider_ref", reference)
    .maybeSingle();

  if (!pendingTx) return "noop";
  if (pendingTx.status === "completed") return "completed";

  // If we don't have push data, ask NotchPay for the current status
  let paymentData = data;
  if (!paymentData && provider === "apay") return "pending";
  if (!paymentData) {
    const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
    const secretKey = process.env.NOTCHPAY_SECRET_KEY;
    if (!publicKey || !secretKey) throw new Error("NotchPay non configuré");
    const meta = (pendingTx.metadata ?? {}) as Record<string, any>;
    const trxRef: string | undefined = meta.trx_ref;
    if (!trxRef) return "pending";
    const res = await notchpayFetch(`/payments/${trxRef}`, {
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
    // --- Amount verification -------------------------------------------------
    // The authoritative amount is the escrow breakdown computed server-side at
    // order creation. We never trust the amount echoed by the provider or the
    // pending row metadata for commission splits.
    let escrow: {
      subtotal_fcfa: number; platform_fee_fcfa: number; coop_fee_fcfa: number;
      delivery_fee_fcfa: number; seller_net_fcfa: number; cooperative_id: string | null;
    } | null = null;
    if (reference.startsWith("ord_") && pendingTx.related_order_id) {
      const { data: esc } = await supabaseAdmin
        .from("order_escrow")
        .select("subtotal_fcfa, platform_fee_fcfa, coop_fee_fcfa, delivery_fee_fcfa, seller_net_fcfa, cooperative_id")
        .eq("order_id", pendingTx.related_order_id)
        .maybeSingle();
      escrow = (esc as any) ?? null;
    }
    const expectedTotal = escrow ? escrow.subtotal_fcfa + escrow.delivery_fee_fcfa : null;
    const providerAmount = Number(paymentData?.amount ?? paymentData?.amount_total ?? NaN);
    const chargedAmount = Number(pendingTx.amount_fcfa);

    const mismatch =
      (expectedTotal !== null && chargedAmount !== expectedTotal) ||
      (expectedTotal !== null && Number.isFinite(providerAmount) && Math.round(providerAmount) !== expectedTotal);

    if (mismatch) {
      // Do NOT flip the order to paid, and do NOT credit any commission.
      await supabaseAdmin
        .from("wallet_transactions")
        .update({
          metadata: {
            ...((pendingTx.metadata ?? {}) as Record<string, unknown>),
            webhook: paymentData,
            amount_mismatch: {
              expected_total_fcfa: expectedTotal,
              charged_fcfa: chargedAmount,
              provider_amount: Number.isFinite(providerAmount) ? providerAmount : null,
              detected_at: new Date().toISOString(),
            },
          },
        })
        .eq("provider", provider)
        .eq("provider_ref", reference);
      if (pendingTx.related_order_id) {
        await supabaseAdmin.rpc("log_order_event", {
          _order: pendingTx.related_order_id,
          _kind: "payment_amount_mismatch",
          _actor: null as unknown as string,
          _actor_role: "system",
          _message: `Montant encaissé incohérent — attendu ${expectedTotal} FCFA, reçu ${Number.isFinite(providerAmount) ? providerAmount : chargedAmount} FCFA. Commande non validée.`,
          _meta: {
            expected_total_fcfa: expectedTotal,
            charged_fcfa: chargedAmount,
            provider_amount: Number.isFinite(providerAmount) ? providerAmount : null,
            reference,
          },
        });
      }
      return "pending";
    }

    await supabaseAdmin
      .from("wallet_transactions")
      .update({
        status: "completed",
        metadata: {
          ...((pendingTx.metadata ?? {}) as Record<string, unknown>),
          webhook: paymentData,
          verified_total_fcfa: expectedTotal,
          finalized_at: new Date().toISOString(),
        },
      })
      .eq("provider", provider)
      .eq("provider_ref", reference)
      .neq("status", "completed");

    if (reference.startsWith("ord_") && pendingTx.related_order_id && escrow) {
      await supabaseAdmin
        .from("orders")
        .update({ status: "paid" })
        .eq("id", pendingTx.related_order_id)
        .neq("status", "paid")
        .neq("status", "shipped")
        .neq("status", "delivered_by_agent")
        .neq("status", "settled");

      const platformFee = Number(escrow.platform_fee_fcfa ?? 0);
      const coopFee = Number(escrow.coop_fee_fcfa ?? 0);
      const coopId = escrow.cooperative_id;

      if (platformFee > 0) {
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
            amount_fcfa: platformFee,
            category: "commission",
            status: "completed",
            description: `Commission plateforme commande ${pendingTx.related_order_id.slice(0, 8)}`,
            related_order_id: pendingTx.related_order_id,
          });
          if (cErr && !/duplicate|unique/i.test(cErr.message)) throw new Error(cErr.message);
        }

      }
      if (coopFee > 0 && coopId) {
        const { data: cw } = await supabaseAdmin
          .from("wallets")
          .select("id")
          .eq("owner_kind", "cooperative")
          .eq("owner_id", coopId)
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
              amount_fcfa: coopFee,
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
      .eq("provider", provider)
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
    .select("provider_ref, status, provider")
    .in("provider", ["notchpay", "apay"])
    .eq("related_order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(20);

  const results: Array<{ reference: string; before: string; after: FinalizeOutcome }> = [];
  for (const tx of txs ?? []) {
    if (!tx.provider_ref) continue;
    let outcome: FinalizeOutcome = "noop";
    try {
      if ((tx as any).provider === "apay") {
        const apay = await import("@/lib/apay.server");
        const live = await apay.apayStatus(tx.provider_ref).catch(() => null);
        const st = live?.ok ? String(live.data?.status ?? "") : "";
        if (st) await apay.applyApayStatus(supabaseAdmin, tx.provider_ref, st, live?.data);
        const { data: after } = await supabaseAdmin.from("wallet_transactions")
          .select("status").eq("provider", "apay").eq("provider_ref", tx.provider_ref).maybeSingle();
        outcome = (after?.status === "completed" ? "completed" : after?.status === "failed" ? "failed" : "pending");
      } else {
        outcome = await finalizeNotchpayReference(tx.provider_ref);
      }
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

