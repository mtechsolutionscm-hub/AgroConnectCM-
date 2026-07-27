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

/**
 * Admin-only: run all 8 selected NotchPay webhook events in sequence
 * against a real order (+ a synthetic wallet top-up) and return an
 * expected-vs-actual report. Bypasses HMAC by calling finalize directly,
 * exactly like the webhook route does after signature verification.
 */
type BatteryStep = {
  event: string;
  reference: string;
  scope: "order" | "wallet" | "unhandled";
  expected: { tx?: string; order?: string; outcome?: string };
  actual: { tx: string | null; order: string | null; outcome: string };
  latency_ms: number;
  ok: boolean;
  note?: string;
};

export const runNotchpayEventBattery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { orderId: string }) => d)
  .handler(async ({ data, context }): Promise<{ order_id: string; steps: BatteryStep[]; summary: { total: number; passed: number; failed: number } }> => {
    const { data: adminRow } = await context.supabase
      .from("user_roles").select("user_id")
      .eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { finalizeNotchpayReference } = await import("@/lib/notchpay.server");

    const { data: order } = await supabaseAdmin
      .from("orders").select("id, buyer_id, total_cfa").eq("id", data.orderId).maybeSingle();
    if (!order) throw new Error("Commande introuvable");
    const { data: wallet } = await supabaseAdmin
      .from("wallets").select("id").eq("owner_kind", "user").eq("owner_id", order.buyer_id).eq("kind", "general").maybeSingle();
    if (!wallet) throw new Error("Portefeuille acheteur introuvable");

    const seedOrderTx = async () => {
      const ref = `ord_${order.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await supabaseAdmin.from("wallet_transactions").insert({
        wallet_id: wallet.id, direction: "debit", amount_fcfa: order.total_cfa,
        category: "purchase", status: "pending", provider: "notchpay", provider_ref: ref,
        related_order_id: order.id, description: `[BATTERIE] ${ref}`,
        metadata: { simulated: true, trx_ref: `sim_${Date.now()}` },
      });
      return ref;
    };
    const seedWalletTx = async () => {
      const ref = `wal_${order.buyer_id}_${Date.now()}`;
      await supabaseAdmin.from("wallet_transactions").insert({
        wallet_id: wallet.id, direction: "credit", amount_fcfa: 1000,
        category: "topup", status: "pending", provider: "notchpay", provider_ref: ref,
        description: `[BATTERIE] Top-up ${ref}`,
        metadata: { simulated: true, trx_ref: `sim_${Date.now()}` },
      });
      return ref;
    };

    const scenarios: Array<{
      event: string; scope: BatteryStep["scope"]; status: string;
      kind: "order" | "wallet" | "unhandled"; expected: BatteryStep["expected"];
    }> = [
      { event: "payment.complete", scope: "order",  status: "complete", kind: "order",  expected: { tx: "completed", order: "paid",      outcome: "completed" } },
      { event: "payment.failed",   scope: "order",  status: "failed",   kind: "order",  expected: { tx: "failed",    order: "cancelled", outcome: "failed" } },
      { event: "payment.expired",  scope: "order",  status: "expired",  kind: "order",  expected: { tx: "failed",    order: "cancelled", outcome: "failed" } },
      { event: "payment.canceled", scope: "order",  status: "canceled", kind: "order",  expected: { tx: "failed",    order: "cancelled", outcome: "failed" } },
      { event: "payment.complete", scope: "wallet", status: "complete", kind: "wallet", expected: { tx: "completed", outcome: "completed" } },
      { event: "refund.complete",  scope: "unhandled", status: "complete", kind: "unhandled", expected: { outcome: "noop" } },
      { event: "transfer.complete",scope: "unhandled", status: "complete", kind: "unhandled", expected: { outcome: "noop" } },
      { event: "transfer.failed",  scope: "unhandled", status: "failed",   kind: "unhandled", expected: { outcome: "noop" } },
    ];

    const steps: BatteryStep[] = [];
    for (const s of scenarios) {
      if (s.kind === "order") {
        await supabaseAdmin.from("orders").update({ status: "pending_payment" }).eq("id", order.id);
      }
      const ref = s.kind === "order" ? await seedOrderTx()
                : s.kind === "wallet" ? await seedWalletTx()
                : `noop_${s.event}_${Date.now()}`;
      const t0 = Date.now();
      let outcome = "noop";
      try {
        outcome = await finalizeNotchpayReference(ref, { merchant_reference: ref, status: s.status }, s.event);
      } catch (e: any) {
        outcome = `error:${e?.message ?? "unknown"}`;
      }
      const latency = Date.now() - t0;
      const { data: tx } = await supabaseAdmin
        .from("wallet_transactions").select("status").eq("provider_ref", ref).maybeSingle();
      const { data: ord } = await supabaseAdmin
        .from("orders").select("status").eq("id", order.id).maybeSingle();
      const actual = { tx: tx?.status ?? null, order: ord?.status ?? null, outcome };
      const ok =
        (!s.expected.outcome || actual.outcome === s.expected.outcome) &&
        (!s.expected.tx      || actual.tx === s.expected.tx) &&
        (s.kind !== "order"  || !s.expected.order || actual.order === s.expected.order);
      steps.push({
        event: s.event, reference: ref, scope: s.scope,
        expected: s.expected, actual, latency_ms: latency, ok,
        note: s.kind === "unhandled" ? "Non câblé côté app — finalize retourne noop (attendu)" : undefined,
      });
    }

    const passed = steps.filter((x) => x.ok).length;
    return { order_id: order.id, steps, summary: { total: steps.length, passed, failed: steps.length - passed } };
  });


