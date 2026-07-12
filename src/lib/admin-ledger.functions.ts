import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.from("user_roles")
    .select("user_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (!data) throw new Error("Réservé aux administrateurs");
}

/**
 * Return the full general_ledger between two dates as CSV.
 * Also returns a reconciliation summary comparing wallets vs ledger.
 */
export const exportLedgerCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
    }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const from = data.from ?? new Date(Date.now() - 30 * 86400 * 1000).toISOString();
    const to = data.to ?? new Date().toISOString();

    const { data: rows, error } = await context.supabase
      .from("general_ledger")
      .select("id, created_at, account, debit_fcfa, credit_fcfa, category, description, related_order_id")
      .gte("created_at", from)
      .lte("created_at", to)
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) throw new Error(error.message);

    const header = "id,created_at,account,debit,credit,category,description,order_id";
    const lines = (rows ?? []).map((r: any) => [
      r.id, r.created_at, r.account, r.debit_fcfa, r.credit_fcfa,
      r.category, JSON.stringify(r.description ?? ""), r.related_order_id ?? "",
    ].join(","));
    return { csv: [header, ...lines].join("\n"), count: rows?.length ?? 0 };
  });

/**
 * Wallets vs ledger reconciliation. Admin only.
 */
export const walletReconciliation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("v_wallet_reconciliation")
      .select("*")
      .order("delta", { ascending: false });
    if (error) throw new Error(error.message);
    const mismatches = (data ?? []).filter((r: any) => r.delta !== 0);
    return {
      wallets: data ?? [],
      mismatches,
      total_wallet_balance: (data ?? []).reduce((s: number, r: any) => s + Number(r.wallet_balance || 0), 0),
      total_ledger_balance: (data ?? []).reduce((s: number, r: any) => s + Number(r.ledger_balance || 0), 0),
    };
  });
