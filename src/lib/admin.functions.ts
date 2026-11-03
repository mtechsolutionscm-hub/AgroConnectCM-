import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function isAdminUser(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles").select("user_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
  return !!data;
}
async function assertAdmin(supabase: any, userId: string) {
  if (!(await isAdminUser(supabase, userId))) throw new Error("Réservé aux administrateurs");
}

// ---------------- Offline / pick-up volume ----------------
const offlineSchema = z.object({
  offline_gmv_24h: z.number().int().min(0),
  offline_gmv_7d: z.number().int().min(0),
  offline_gmv_30d: z.number().int().min(0),
  offline_gmv_total: z.number().int().min(0),
  offline_orders_24h: z.number().int().min(0),
  offline_orders_total: z.number().int().min(0),
});
export const updateOfflineVolume = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => offlineSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("platform_settings")
      .update({ ...data, updated_at: new Date().toISOString() } as any).eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Platform settings ----------------
const settingsSchema = z.object({
  platform_commission_pct: z.number().min(0).max(50),
  points_rate_pct: z.number().min(0).max(20),
});

export const updatePlatformSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => settingsSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("platform_settings")
      .update({
        platform_commission_pct: data.platform_commission_pct,
        points_rate_pct: data.points_rate_pct,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Agency activation ----------------
const agencyToggleSchema = z.object({
  id: z.string().uuid(),
  is_active: z.boolean(),
});

export const setAgencyActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => agencyToggleSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("delivery_agencies")
      .update({ is_active: data.is_active })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Agency delivery fee tiers ----------------
const feeTiersSchema = z.object({
  id: z.string().uuid(),
  base_fee_fcfa: z.number().int().min(0).max(1_000_000).optional(),
  fee_tiers: z.array(z.object({
    max_kg: z.number().min(0).max(10_000),
    fee_fcfa: z.number().int().min(0).max(1_000_000),
  })).max(20),
});

export const updateAgencyFeeTiers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => feeTiersSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const payload: any = { fee_tiers: data.fee_tiers };
    if (typeof data.base_fee_fcfa === "number") payload.base_fee_fcfa = data.base_fee_fcfa;
    const { error } = await context.supabase
      .from("delivery_agencies")
      .update(payload)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const agencyCreateSchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().max(40).optional().nullable(),
  region: z.string().max(80).optional().nullable(),
  zone: z.string().max(80).optional().nullable(),
  base_fee_fcfa: z.number().int().min(0).max(1_000_000),
  per_km_fee_fcfa: z.number().int().min(0).max(100_000).optional(),
  is_active: z.boolean().optional(),
  owner_id: z.string().uuid().optional(),
});

export const createAgency = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => agencyCreateSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("delivery_agencies").insert({
      owner_id: data.owner_id ?? context.userId,
      name: data.name,
      phone: data.phone ?? null,
      region: data.region ?? null,
      zone: data.zone ?? null,
      base_fee_fcfa: data.base_fee_fcfa,
      per_km_fee_fcfa: data.per_km_fee_fcfa ?? 100,
      is_active: data.is_active ?? true,
      approval_status: "approved",
      reviewed_at: new Date().toISOString(),
      reviewed_by: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Agency approval ----------------
const agencyReviewSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
  note: z.string().max(1000).optional(),
});

export const reviewAgency = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => agencyReviewSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const approve = data.action === "approve";
    const { data: agency, error: readErr } = await context.supabase
      .from("delivery_agencies").select("owner_id, name").eq("id", data.id).single();
    if (readErr || !agency) throw new Error("Agence introuvable");

    const { error } = await context.supabase
      .from("delivery_agencies")
      .update({
        approval_status: approve ? "approved" : "rejected",
        is_active: approve,
        admin_note: data.note ?? null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: context.userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    await context.supabase.from("notifications").insert({
      user_id: agency.owner_id,
      title: approve ? "Agence approuvée" : "Agence refusée",
      body: approve
        ? `Votre agence "${agency.name}" est active.` + (data.note ? ` Note admin : ${data.note}` : "")
        : `Votre agence "${agency.name}" a été refusée.` + (data.note ? ` Motif : ${data.note}` : ""),
      link: "/dashboard",
    });
    return { ok: true };
  });

// ---------------- Coop commission ----------------
const coopCommSchema = z.object({
  coop_id: z.string().uuid(),
  commission_pct: z.number().min(0).max(30),
});

export const updateCoopCommission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => coopCommSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: coop } = await supabase
      .from("cooperatives").select("owner_id").eq("id", data.coop_id).single();
    if (!coop) throw new Error("Coopérative introuvable");
    const isAdmin = await isAdminUser(supabase, userId);
    if (coop.owner_id !== userId && !isAdmin) throw new Error("Non autorisé");
    const { error } = await supabase
      .from("cooperatives")
      .update({ commission_pct: data.commission_pct })
      .eq("id", data.coop_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Disputes ----------------
const openDisputeSchema = z.object({
  order_id: z.string().uuid(),
  reason: z.string().min(5).max(1000),
});

export const openDispute = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => openDisputeSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order } = await supabase
      .from("orders").select("id, buyer_id, seller_id, delivery_agency_id, status, dispute_status")
      .eq("id", data.order_id).single();
    if (!order) throw new Error("Commande introuvable");
    if (order.dispute_status === "open") throw new Error("Litige déjà ouvert");
    if (order.status === "settled" || order.status === "refunded") {
      throw new Error("Commande déjà clôturée");
    }
    // Only buyer or delivery agent (agency owner) may open dispute
    let allowed = order.buyer_id === userId;
    if (!allowed && order.delivery_agency_id) {
      const { data: agency } = await supabase
        .from("delivery_agencies").select("owner_id").eq("id", order.delivery_agency_id).single();
      allowed = agency?.owner_id === userId;
    }
    if (!allowed) throw new Error("Non autorisé à signaler ce litige");

    const { error } = await supabase.from("orders").update({
      dispute_status: "open",
      dispute_reason: data.reason,
      disputed_at: new Date().toISOString(),
      disputed_by: userId,
    }).eq("id", data.order_id);
    if (error) throw new Error(error.message);

    // Notify admins via notifications (find admin ids)
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: admins } = await supabaseAdmin
      .from("user_roles").select("user_id").eq("role", "admin");
    for (const a of admins ?? []) {
      await supabaseAdmin.from("notifications").insert({
        user_id: (a as any).user_id,
        title: "Nouveau litige",
        body: `Commande ${data.order_id.slice(0, 8)} : ${data.reason.slice(0, 80)}`,
        link: `/admin`,
      });
    }
    return { ok: true };
  });

const resolveSchema = z.object({
  order_id: z.string().uuid(),
  action: z.enum(["refund", "release"]),
});

export const resolveDispute = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => resolveSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ord } = await supabaseAdmin.from("orders")
      .select("buyer_id, seller_id, id").eq("id", data.order_id).single();
    if (data.action === "refund") {
      const { error } = await supabaseAdmin.rpc("refund_order", { _order_id: data.order_id });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.rpc("settle_order", { _order_id: data.order_id });
      if (error) throw new Error(error.message);
      await supabaseAdmin.from("orders")
        .update({ dispute_status: "resolved_release" }).eq("id", data.order_id);
    }
    // Notify parties
    const label = data.action === "refund" ? "Litige résolu : remboursement" : "Litige résolu : paiement libéré";
    const body = `Commande ${data.order_id.slice(0, 8)} — décision : ${data.action === "refund" ? "remboursement" : "libération des fonds"}.`;
    const targets = [ord?.buyer_id, ord?.seller_id].filter(Boolean) as string[];
    for (const uid of targets) {
      await supabaseAdmin.from("notifications").insert({
        user_id: uid, title: label, body, link: `/orders/${data.order_id}`,
      });
    }
    // Optional SMS
    try {
      const { sendOrderSms } = await import("@/lib/sms.server");
      for (const uid of targets) {
        const { data: prof } = await supabaseAdmin.from("profiles").select("phone").eq("id", uid).single();
        await sendOrderSms(prof?.phone as string | undefined, `${label}. ${body}`);
      }
    } catch {}
    return { ok: true };
  });

// ---------------- Admin lists ----------------
async function safeList<T>(fn: () => Promise<T[]>, label: string): Promise<T[]> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[admin] ${label} failed:`, e);
    return [];
  }
}

export const listAdminAgencies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return safeList(async () => {
      await assertAdmin(context.supabase, context.userId);
      const { data, error } = await context.supabase
        .from("delivery_agencies")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    }, "listAdminAgencies");
  });

export const listAdminDisputes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return safeList(async () => {
      await assertAdmin(context.supabase, context.userId);
      const { data, error } = await context.supabase
        .from("orders")
        .select("id, buyer_id, seller_id, total_cfa, status, dispute_status, dispute_reason, disputed_at, payment_method")
        .eq("dispute_status", "open")
        .order("disputed_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    }, "listAdminDisputes");
  });

// ---------------- Admin oversight: orders, users, transactions ----------------
export const listAdminOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return safeList(async () => {
      await assertAdmin(context.supabase, context.userId);
      const { data, error } = await context.supabase
        .from("orders")
        .select("id, created_at, status, payment_method, total_cfa, delivery_fee_fcfa, buyer_id, seller_id, delivery_agency_id, cooperative_id, dispute_status")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw new Error(error.message);
      return data ?? [];
    }, "listAdminOrders");
  });

export const listAdminUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return safeList(async () => {
      await assertAdmin(context.supabase, context.userId);
      const [{ data: profiles }, { data: roles }] = await Promise.all([
        context.supabase.from("profiles").select("id, full_name, email, phone, created_at").order("created_at", { ascending: false }).limit(500),
        context.supabase.from("user_roles").select("user_id, role"),
      ]);
      const byUser: Record<string, string[]> = {};
      (roles ?? []).forEach((r: any) => { (byUser[r.user_id] ??= []).push(r.role); });
      return (profiles ?? []).map((p: any) => ({ ...p, roles: byUser[p.id] ?? [] }));
    }, "listAdminUsers");
  });

const roleSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["admin", "customer", "farmer", "cooperative", "transformer", "transporter", "institution"]),
  action: z.enum(["grant", "revoke"]),
});

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => roleSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.action === "grant") {
      const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: data.user_id, role: data.role as any });
      if (error && !String(error.message).includes("duplicate")) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("user_roles").delete().eq("user_id", data.user_id).eq("role", data.role as any);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// ---------------- Admin user management (invite / disable / enable / delete) ----------------
const inviteSchema = z.object({
  email: z.string().email(),
  full_name: z.string().max(120).optional(),
  roles: z.array(z.enum(["admin","customer","farmer","cooperative","transformer","transporter","institution"])).default(["customer"]),
});
export const adminInviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => inviteSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
      data: data.full_name ? { full_name: data.full_name } : undefined,
    });
    if (error) throw new Error(error.message);
    const uid = created.user?.id;
    if (uid && data.roles.length) {
      await supabaseAdmin.from("user_roles").upsert(
        data.roles.map((r) => ({ user_id: uid, role: r as any })),
        { onConflict: "user_id,role" },
      );
    }
    return { ok: true, user_id: uid };
  });

const uidSchema = z.object({ user_id: z.string().uuid() });
const banSchema = z.object({ user_id: z.string().uuid(), banned: z.boolean() });

export const adminSetUserBanned = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => banSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.user_id === context.userId) throw new Error("Impossible sur votre propre compte");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
      ban_duration: data.banned ? "876000h" : "none",
    } as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => uidSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.user_id === context.userId) throw new Error("Impossible sur votre propre compte");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });




export const listAdminTransactions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return safeList(async () => {
      await assertAdmin(context.supabase, context.userId);
      const { data, error } = await context.supabase
        .from("wallet_transactions")
        .select("id, created_at, wallet_id, direction, amount_fcfa, category, status, description, related_order_id, provider")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw new Error(error.message);
      return data ?? [];
    }, "listAdminTransactions");
  });
