import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Organigramme institutionnel : Cabinet du Ministre → Délégations Régionales →
 * Délégations Départementales → Postes agricoles.
 */

const LEVELS = ["national", "regional", "departmental", "local"] as const;
type Level = (typeof LEVELS)[number];

const CAN_CREATE: Record<Level, Level[]> = {
  national: ["national", "regional", "departmental", "local"],
  regional: ["regional", "departmental", "local"],
  departmental: ["departmental", "local"],
  local: [],
};

const RANK: Record<Level, number> = { national: 0, regional: 1, departmental: 2, local: 3 };

/** Un compte ne gère que les comptes strictement subordonnés et situés dans son ressort. */
function canManage(me: any, target: any): boolean {
  if (!me || target.id === me.id) return false;
  const my = me.hierarchy_level as Level;
  const t = target.hierarchy_level as Level;
  if (RANK[t] <= RANK[my] && my !== "national") return false;
  if (my === "national") return t !== "national" || false;
  if (my === "regional") return target.region === me.region;
  if (my === "departmental") return target.region === me.region && target.department === me.department;
  return false;
}

async function isAdmin(ctx: any) {
  const { data } = await ctx.supabase
    .from("user_roles").select("user_id")
    .eq("user_id", ctx.userId).eq("role", "admin").maybeSingle();
  return Boolean(data);
}

async function myMembership(ctx: any) {
  const { data } = await (ctx.supabase as any)
    .from("institution_members")
    .select("id, institution_id, role, hierarchy_level, title, region, department, arrondissement, parent_member_id, is_active")
    .eq("user_id", ctx.userId)
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

/** Profil hiérarchique du compte connecté. */
export const getMyHierarchyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await isAdmin(context);
    const membership = await myMembership(context);
    if (!membership && !admin) throw new Error("Accès réservé aux comptes institutionnels");

    let institution: any = null;
    if (membership?.institution_id) {
      const { data } = await (context.supabase as any)
        .from("institutions").select("id, name, acronym, slug, kind, is_active")
        .eq("id", membership.institution_id).maybeSingle();
      institution = data ?? null;
    }

    const level: Level = (membership?.hierarchy_level as Level) ?? "national";
    return {
      is_admin: admin,
      membership,
      institution,
      can_create: admin ? CAN_CREATE.national : CAN_CREATE[level] ?? [],
    };
  });

/** Organigramme complet de l'institution (filtré selon le ressort territorial). */
export const listHierarchy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ institution_id: z.string().uuid().optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    const admin = await isAdmin(context);
    const membership = await myMembership(context);
    const institutionId = membership?.institution_id ?? data.institution_id;
    if (!institutionId) return [];
    if (!admin && membership?.institution_id !== institutionId) {
      throw new Error("Accès refusé à cette institution");
    }

    const { data: rows, error } = await (context.supabase as any)
      .from("institution_members")
      .select("id, user_id, role, hierarchy_level, title, region, department, arrondissement, parent_member_id, is_active, created_at")
      .eq("institution_id", institutionId);
    if (error) throw new Error(error.message);

    const ids = (rows ?? []).map((r: any) => r.user_id);
    const { data: profiles } = ids.length
      ? await context.supabase.from("profiles").select("id, full_name, email, phone").in("id", ids)
      : { data: [] as any[] };

    let visible = rows ?? [];
    if (!admin && membership) {
      const lvl = membership.hierarchy_level as Level;
      if (lvl === "regional") {
        visible = visible.filter((r: any) => r.region === membership.region || r.id === membership.id);
      } else if (lvl === "departmental") {
        visible = visible.filter(
          (r: any) => (r.region === membership.region && r.department === membership.department) || r.id === membership.id,
        );
      } else if (lvl === "local") {
        visible = visible.filter((r: any) => r.id === membership.id);
      }
    }

    return visible.map((r: any) => ({
      ...r,
      profile: (profiles ?? []).find((p: any) => p.id === r.user_id) ?? null,
      can_manage: admin ? true : canManage(membership, r),
    }));
  });

const subAccountSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(2).max(120),
  hierarchy_level: z.enum(LEVELS),
  title: z.string().min(2).max(120),
  region: z.string().max(80).optional().nullable(),
  department: z.string().max(80).optional().nullable(),
  arrondissement: z.string().max(80).optional().nullable(),
  institution_id: z.string().uuid().optional(),
});

/** Mandate un sous-compte officiel sous l'autorité du compte connecté. */
export const createSubAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => subAccountSchema.parse(i))
  .handler(async ({ data, context }) => {
    const admin = await isAdmin(context);
    const membership = await myMembership(context);
    if (!membership && !admin) throw new Error("Accès réservé aux comptes institutionnels");
    if (membership && membership.is_active === false) throw new Error("Votre compte est suspendu");

    const myLevel: Level = admin && !membership ? "national" : (membership!.hierarchy_level as Level);
    const allowed = admin ? CAN_CREATE.national : CAN_CREATE[myLevel] ?? [];
    if (!allowed.includes(data.hierarchy_level)) {
      throw new Error("Votre échelon ne permet pas de créer ce type de compte");
    }

    const institutionId = membership?.institution_id ?? data.institution_id;
    if (!institutionId) throw new Error("Institution non déterminée");

    // Étanchéité territoriale : on ne mandate que dans son propre ressort.
    let region = data.region?.trim() || null;
    let department = data.department?.trim() || null;
    if (!admin && myLevel === "regional") {
      region = membership!.region;
    }
    if (!admin && myLevel === "departmental") {
      region = membership!.region;
      department = membership!.department;
    }
    const arrondissement = data.hierarchy_level === "local" ? (data.arrondissement?.trim() || null) : null;
    if (data.hierarchy_level === "national") { region = null; department = null; }
    if (data.hierarchy_level === "regional") { department = null; }
    if (["regional", "departmental", "local"].includes(data.hierarchy_level) && !region) {
      throw new Error("Sélectionnez la région de compétence");
    }
    if (["departmental", "local"].includes(data.hierarchy_level) && !department) {
      throw new Error("Sélectionnez le département de compétence");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: institution } = await supabaseAdmin
      .from("institutions").select("id, name, is_active").eq("id", institutionId).maybeSingle();
    if (!institution) throw new Error("Institution introuvable");
    if (!institution.is_active) throw new Error("Institution inactive");

    const email = data.email.trim().toLowerCase();
    const { data: existing } = await supabaseAdmin
      .from("profiles").select("id").ilike("email", email).maybeSingle();

    let userId = existing?.id as string | undefined;
    let temporaryPassword: string | null = null;

    if (!userId) {
      const { randomBytes } = await import("node:crypto");
      temporaryPassword = `AgC-${randomBytes(9).toString("base64url")}`;
      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { full_name: data.full_name, institution_name: institution.name },
      });
      if (createError) throw new Error(createError.message);
      userId = created.user?.id;
    }
    if (!userId) throw new Error("Le compte n’a pas pu être créé");

    // Isolation : ne jamais déplacer/écraser un poste existant (autre région, autre échelon).
    if (existing?.id) {
      const { data: already } = await (supabaseAdmin as any)
        .from("institution_members")
        .select("id, hierarchy_level, region, department")
        .eq("institution_id", institutionId).eq("user_id", userId).maybeSingle();
      if (already) {
        const where = [already.region, already.department].filter(Boolean).join(" · ") || "national";
        throw new Error(`Cet e-mail occupe déjà un poste dans cette institution (${already.hierarchy_level} — ${where}). Utilisez un autre e-mail.`);
      }
    }

    const { error: memberError } = await (supabaseAdmin as any)
      .from("institution_members")
      .insert(
        {
          institution_id: institutionId,
          user_id: userId,
          role: data.hierarchy_level === "national" ? "responsable" : "agent",
          hierarchy_level: data.hierarchy_level,
          title: data.title.trim(),
          region,
          department,
          arrondissement,
          parent_member_id: membership?.id ?? null,
          is_active: true,
        },
      );
    if (memberError) throw new Error(memberError.message);

    await supabaseAdmin.from("user_roles")
      .upsert({ user_id: userId, role: "institution" as any }, { onConflict: "user_id,role" });

    return {
      ok: true,
      email,
      password: temporaryPassword,
      login_url: "/institution-login",
    };
  });

/** Suspend ou réactive un sous-compte placé sous sa tutelle. */
export const setSubAccountActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ member_id: z.string().uuid(), is_active: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const admin = await isAdmin(context);
    const membership = await myMembership(context);
    if (!membership && !admin) throw new Error("Accès réservé aux comptes institutionnels");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: target } = await (supabaseAdmin as any)
      .from("institution_members")
      .select("id, institution_id, hierarchy_level, region, department, parent_member_id")
      .eq("id", data.member_id).maybeSingle();
    if (!target) throw new Error("Compte introuvable");

    if (!admin) {
      if (membership!.is_active === false) throw new Error("Votre compte est suspendu");
      if (target.institution_id !== membership!.institution_id) throw new Error("Accès refusé");
      if (target.id === membership!.id) throw new Error("Vous ne pouvez pas suspendre votre propre compte");
      if (!canManage(membership, target)) throw new Error("Ce compte n’est pas sous votre autorité");
    }

    const { error } = await (supabaseAdmin as any)
      .from("institution_members").update({ is_active: data.is_active }).eq("id", data.member_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
