import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Tests for the shared Notchpay finalizer. Focus:
 *   1. A brand-new pending ref is credited exactly once.
 *   2. Repeat calls (webhook + cron collision, future retries) never
 *      double-credit the platform / coop commission or re-flip the wallet_tx.
 *   3. The sweep function reconciles legacy (past) pending refs by fetching
 *      NotchPay status when no webhook payload is provided.
 */

// ---- in-memory fake DB ---------------------------------------------------
type Row = Record<string, any>;
type Store = { [table: string]: Row[] };

const store: Store = {
  wallet_transactions: [],
  orders: [],
  wallets: [],
};

function matches(row: Row, filters: Array<[string, string, any]>) {
  return filters.every(([op, col, val]) => {
    switch (op) {
      case "eq": return row[col] === val;
      case "neq": return row[col] !== val;
      case "gte": return row[col] >= val;
      case "in": return (val as any[]).includes(row[col]);
      default: return true;
    }
  });
}

function builder(table: string) {
  const filters: Array<[string, string, any]> = [];
  let mode: "select" | "update" | "insert" | "delete" = "select";
  let updatePayload: Row | null = null;
  let insertPayload: Row | Row[] | null = null;

  const exec = async () => {
    const rows = store[table] ?? [];
    if (mode === "select") {
      return { data: rows.filter((r) => matches(r, filters)), error: null };
    }
    if (mode === "update") {
      const hits = rows.filter((r) => matches(r, filters));
      for (const r of hits) Object.assign(r, updatePayload);
      return { data: hits, error: null };
    }
    if (mode === "insert") {
      const many = Array.isArray(insertPayload) ? insertPayload : [insertPayload!];
      store[table] = [...(store[table] ?? []), ...many];
      return { data: many, error: null };
    }
    return { data: null, error: null };
  };

  const api: any = {
    select() { mode = "select"; return api; },
    update(p: Row) { mode = "update"; updatePayload = p; return api; },
    insert(p: Row | Row[]) { mode = "insert"; insertPayload = p; return exec(); },
    eq(col: string, val: any) { filters.push(["eq", col, val]); return api; },
    neq(col: string, val: any) { filters.push(["neq", col, val]); return api; },
    gte(col: string, val: any) { filters.push(["gte", col, val]); return api; },
    in(col: string, vals: any[]) { filters.push(["in", col, vals]); return api; },
    limit() { return api; },
    order() { return api; },
    async maybeSingle() { const r = await exec(); return { data: (r.data as any[])[0] ?? null, error: null }; },
    async single() { const r = await exec(); return { data: (r.data as any[])[0] ?? null, error: null }; },
    then(res: any, rej: any) { return exec().then(res, rej); },
  };
  return api;
}

const supabaseAdminMock: any = { from: (t: string) => builder(t) };

vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() { return supabaseAdminMock; },
}));

// ---- test setup ----------------------------------------------------------
const PLATFORM_WALLET = "4c98d704-abaf-4e37-a109-cb39c5b38f21";
const COOP_ID = "coop-1111";
const COOP_WALLET = "wallet-coop-1";
const ORDER_ID = "order-abcd-1234";
const REF = `ord_${ORDER_ID}_1700000000`;

beforeEach(() => {
  store.wallet_transactions = [];
  store.orders = [{ id: ORDER_ID, status: "pending_payment" }];
  store.wallets = [
    { id: COOP_WALLET, owner_kind: "cooperative", owner_id: COOP_ID, kind: "general" },
  ];
  process.env.NOTCHPAY_PUBLIC_KEY = "pk_test";
  process.env.NOTCHPAY_SECRET_KEY = "sk_test";
  vi.restoreAllMocks();
});

function seedPending() {
  store.wallet_transactions.push({
    id: "tx-1",
    provider: "notchpay",
    provider_ref: REF,
    status: "pending",
    direction: "debit",
    amount_fcfa: 10_000,
    related_order_id: ORDER_ID,
    metadata: { trx_ref: "np-xyz", platform_fee: 500, coop_fee: 300, coop_id: COOP_ID },
    created_at: new Date().toISOString(),
    wallet_id: "buyer-wallet",
    category: "purchase",
  });
}

// ---- tests ---------------------------------------------------------------
describe("finalizeNotchpayReference", () => {
  it("credits platform + coop commission exactly once on success", async () => {
    seedPending();
    const { finalizeNotchpayReference } = await import("./notchpay.server");

    const first = await finalizeNotchpayReference(REF, { status: "complete" }, "payment.complete");
    expect(first).toBe("completed");

    const commissions = store.wallet_transactions.filter((t) => t.category === "commission");
    expect(commissions).toHaveLength(2);
    expect(commissions.find((c) => c.wallet_id === PLATFORM_WALLET)?.amount_fcfa).toBe(500);
    expect(commissions.find((c) => c.wallet_id === COOP_WALLET)?.amount_fcfa).toBe(300);
    expect(store.orders[0].status).toBe("paid");
  });

  it("does not double-credit when webhook + cron both finalize the same ref", async () => {
    seedPending();
    const { finalizeNotchpayReference } = await import("./notchpay.server");

    await finalizeNotchpayReference(REF, { status: "complete" }, "payment.complete");
    // Simulate cron sweep arriving right after the webhook
    const second = await finalizeNotchpayReference(REF, { status: "complete" }, "payment.complete");
    // Third call — a manual admin reconciliation later
    const third = await finalizeNotchpayReference(REF, { status: "complete" }, "payment.complete");

    expect(second).toBe("completed");
    expect(third).toBe("completed");

    const commissions = store.wallet_transactions.filter((t) => t.category === "commission");
    expect(commissions).toHaveLength(2); // still just platform + coop
    const paidUpdates = store.orders.filter((o) => o.status === "paid");
    expect(paidUpdates).toHaveLength(1);
  });

  it("marks the tx failed and cancels the order on payment failure", async () => {
    seedPending();
    const { finalizeNotchpayReference } = await import("./notchpay.server");

    const outcome = await finalizeNotchpayReference(REF, { status: "failed" }, "payment.failed");
    expect(outcome).toBe("failed");
    expect(store.wallet_transactions[0].status).toBe("failed");
    expect(store.orders[0].status).toBe("cancelled");
    // no commissions credited on failure
    expect(store.wallet_transactions.filter((t) => t.category === "commission")).toHaveLength(0);
  });

  it("returns noop for an unknown reference (no side effects)", async () => {
    const { finalizeNotchpayReference } = await import("./notchpay.server");
    const outcome = await finalizeNotchpayReference("ord_unknown_0", { status: "complete" }, "payment.complete");
    expect(outcome).toBe("noop");
    expect(store.wallet_transactions).toHaveLength(0);
  });

  it("fetches NotchPay status for legacy pending refs when no webhook payload is supplied", async () => {
    seedPending();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response(JSON.stringify({ transaction: { status: "complete" } }), { status: 200 }) as any,
    );

    const { finalizeNotchpayReference } = await import("./notchpay.server");

    const outcome = await finalizeNotchpayReference(REF);
    expect(outcome).toBe("completed");
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(store.wallet_transactions.filter((t) => t.category === "commission")).toHaveLength(2);
  });
});

describe("sweepPendingNotchpay", () => {
  it("reconciles every pending ref and never double-credits on repeat sweeps", async () => {
    seedPending();
    store.wallet_transactions.push({
      id: "tx-2",
      provider: "notchpay",
      provider_ref: "wal_deadbeef_1",
      status: "pending",
      direction: "credit",
      amount_fcfa: 5_000,
      metadata: { trx_ref: "np-wal-2" },
      created_at: new Date().toISOString(),
      wallet_id: "buyer-wallet",
      category: "topup",
    });

    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response(JSON.stringify({ transaction: { status: "complete" } }), { status: 200 }) as any,
    );


    const { sweepPendingNotchpay } = await import("./notchpay.server");
    const first = await sweepPendingNotchpay(7);
    expect(first.checked).toBe(2);
    expect(first.completed).toBe(2);

    // Second sweep: nothing left pending, no new commissions.
    const commissionsAfterFirst = store.wallet_transactions.filter((t) => t.category === "commission").length;
    const second = await sweepPendingNotchpay(7);
    expect(second.checked).toBe(0);
    const commissionsAfterSecond = store.wallet_transactions.filter((t) => t.category === "commission").length;
    expect(commissionsAfterSecond).toBe(commissionsAfterFirst);
  });
});
