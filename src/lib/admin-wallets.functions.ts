import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.from("user_roles")
    .select("user_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (!data) throw new Error("Réservé aux administrateurs");
}

/**
 * List every wallet with resolved owner label (user full_name/email or cooperative name).
 * Basic search across owner label.
 */
export const listAllWallets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      search: z.string().max(120).optional(),
      owner_kind: z.enum(["user", "cooperative"]).optional(),
      kind: z.enum(["general", "sales", "savings"]).optional(),
      limit: z.number().int().min(1).max(500).default(200),
    }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);

    let q = context.supabase.from("wallets")
      .select("id,owner_kind,owner_id,kind,label,balance_fcfa,currency,created_at,updated_at")
      .order("updated_at", { ascending: false })
      .limit(data.limit);
    if (data.owner_kind) q = q.eq("owner_kind", data.owner_kind);
    if (data.kind) q = q.eq("kind", data.kind);
    const { data: wallets, error } = await q;
    if (error) throw new Error(error.message);

    const userIds = Array.from(new Set((wallets ?? []).filter((w: any) => w.owner_kind === "user").map((w: any) => w.owner_id)));
    const coopIds = Array.from(new Set((wallets ?? []).filter((w: any) => w.owner_kind === "cooperative").map((w: any) => w.owner_id)));

    const [{ data: profiles }, { data: coops }] = await Promise.all([
      userIds.length
        ? context.supabase.from("profiles").select("id,full_name,email").in("id", userIds)
        : Promise.resolve({ data: [] as any[] }),
      coopIds.length
        ? context.supabase.from("cooperatives").select("id,name").in("id", coopIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const pMap = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const cMap = new Map((coops ?? []).map((c: any) => [c.id, c]));

    const rows = (wallets ?? []).map((w: any) => {
      const owner = w.owner_kind === "user" ? pMap.get(w.owner_id) : cMap.get(w.owner_id);
      const owner_label = w.owner_kind === "user"
        ? (owner?.full_name || owner?.email || w.owner_id.slice(0, 8))
        : (owner?.name || w.owner_id.slice(0, 8));
      const owner_email = w.owner_kind === "user" ? (owner?.email ?? null) : null;
      return { ...w, owner_label, owner_email };
    });

    const s = data.search?.trim().toLowerCase();
    const filtered = s
      ? rows.filter((r: any) =>
          r.owner_label.toLowerCase().includes(s) ||
          (r.owner_email && r.owner_email.toLowerCase().includes(s)) ||
          r.owner_id.toLowerCase().includes(s))
      : rows;

    return {
      wallets: filtered,
      total: filtered.length,
      total_balance: filtered.reduce((s: number, r: any) => s + Number(r.balance_fcfa || 0), 0),
    };
  });

/**
 * Recent transactions for a specific wallet.
 */
export const listWalletTransactions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      wallet_id: z.string().uuid(),
      limit: z.number().int().min(1).max(200).default(50),
    }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: rows, error } = await context.supabase
      .from("wallet_transactions")
      .select("id,created_at,direction,amount_fcfa,category,status,description,provider,provider_ref,related_order_id")
      .eq("wallet_id", data.wallet_id)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/**
 * Manual credit/debit adjustment on a wallet.
 * Writes a wallet_transactions row with category='adjustment' and status='completed'.
 * The apply_wallet_tx trigger updates the balance; post_wallet_tx_to_ledger journalises it.
 */
export const adjustWalletBalance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({
      wallet_id: z.string().uuid(),
      direction: z.enum(["credit", "debit"]),
      amount_fcfa: z.number().int().positive().max(50_000_000),
      reason: z.string().trim().min(3).max(500),
    }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);

    const { data: wallet, error: wErr } = await context.supabase
      .from("wallets").select("id,balance_fcfa").eq("id", data.wallet_id).single();
    if (wErr || !wallet) throw new Error("Portefeuille introuvable");

    if (data.direction === "debit" && wallet.balance_fcfa < data.amount_fcfa) {
      throw new Error(`Solde insuffisant (${wallet.balance_fcfa} FCFA disponibles)`);
    }

    const { error } = await context.supabase.from("wallet_transactions").insert({
      wallet_id: data.wallet_id,
      direction: data.direction,
      amount_fcfa: data.amount_fcfa,
      category: "adjustment",
      status: "completed",
      description: `Ajustement admin : ${data.reason}`,
      provider: "admin",
      provider_ref: `adj_${data.wallet_id}_${Date.now()}`,
      metadata: { reason: data.reason, admin_id: context.userId },
      created_by: context.userId,
    });
    if (error) throw new Error(error.message);

    return { ok: true };
  });

/**
 * Provision missing standard wallets for a user (general/sales/savings).
 * Useful when handle_new_user was skipped for legacy accounts.
 */
export const ensureUserWallets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ user_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const rows = [
      { owner_kind: "user" as const, owner_id: data.user_id, kind: "general" as const, label: "Portefeuille" },
      { owner_kind: "user" as const, owner_id: data.user_id, kind: "sales" as const, label: "Ventes" },
      { owner_kind: "user" as const, owner_id: data.user_id, kind: "savings" as const, label: "Épargne" },
    ];
    const { error } = await context.supabase.from("wallets").upsert(rows, {
      onConflict: "owner_kind,owner_id,kind",
      ignoreDuplicates: true,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
