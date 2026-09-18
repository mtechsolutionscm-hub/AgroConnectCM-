import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * API server-side pour le tableau de bord institutionnel (MINADER et
 * apparentés). Toutes les lectures passent par la RLS avec le rôle
 * `institution` ou `admin`.
 */

async function assertInstitution(ctx: any) {
  const { data: isInstitution } = await ctx.supabase
    .rpc("has_role", { _user_id: ctx.userId, _role: "institution" });
  if (isInstitution) {
    const { data: membership } = await ctx.supabase
      .from("institution_members")
      .select("institution_id, institutions!inner(is_active)")
      .eq("user_id", ctx.userId)
      .eq("institutions.is_active", true)
      .limit(1)
      .maybeSingle();
    if (membership) return;
    throw new Error("Votre accès institutionnel est suspendu ou non rattaché");
  }
  const { data: isAdmin } = await ctx.supabase
    .rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (!isAdmin) throw new Error("Accès réservé aux institutions (MINADER)");
}

export const getInstitutionOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data, error } = await context.supabase.rpc("institution_overview");
    if (error) throw new Error(error.message);
    return data as Record<string, any>;
  });

export const listInstitutionCooperatives = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data, error } = await context.supabase
      .from("cooperatives")
      .select("id, name, entity_type, region, department, commune, country, contact_phone, filieres, commission_pct, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listInstitutionApplications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    // Colonnes sensibles (bank_info, pièces d'identité, documents) volontairement exclues :
    // la fonction ne renvoie que les données non sensibles aux comptes institutionnels.
    const { data, error } = await (context.supabase as any).rpc("institution_applications");

    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listInstitutionTrainings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data: modules, error } = await context.supabase
      .from("training_modules")
      .select("id, title, category, duration_min, is_published, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);

    const { data: enrolls } = await context.supabase
      .from("training_enrollments")
      .select("module_id, completed_at");

    const stats = new Map<string, { total: number; completed: number }>();
    for (const e of enrolls ?? []) {
      const s = stats.get(e.module_id) ?? { total: 0, completed: 0 };
      s.total += 1;
      if (e.completed_at) s.completed += 1;
      stats.set(e.module_id, s);
    }
    return (modules ?? []).map((m: any) => ({
      ...m,
      enrolled: stats.get(m.id)?.total ?? 0,
      completed: stats.get(m.id)?.completed ?? 0,
    }));
  });

export const listInstitutionFocalPoints = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data, error } = await context.supabase
      .from("focal_points")
      .select("id, region, country, phone, assigned_producers, active, notes, created_at")
      .order("region")
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/* -------------------------------------------------------------------------
 * Institution rattachée à l'utilisateur + modules (menus) activés par l'admin
 * ---------------------------------------------------------------------- */

export const getMyInstitution = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data: membership } = await (context.supabase as any)
      .from("institution_members")
      .select("institution_id, role")
      .eq("user_id", context.userId)
      .limit(1)
      .maybeSingle();

    if (membership?.institution_id) {
      const { data: inst } = await (context.supabase as any)
        .from("institutions").select("*").eq("id", membership.institution_id).maybeSingle();
      if (inst) return { ...inst, member_role: membership.role };
    }

    // Administrateur sans rattachement : accès complet en lecture.
    const { data: isAdmin } = await context.supabase
      .from("user_roles").select("user_id")
      .eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (isAdmin) {
      return {
        id: null, name: "Vue institutionnelle (admin)", acronym: "ADMIN",
        kind: "admin", modules: ["overview", "coops", "kyc", "trainings", "focal",
          "prices", "climate", "jobs", "listings"], is_active: true, member_role: "admin",
      };
    }
    return null;
  });

export const listInstitutionPrices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data, error } = await context.supabase
      .from("market_prices")
      .select("id, product, category, region, unit, price_fcfa, trend, delta_pct, source, recorded_at")
      .order("recorded_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listInstitutionClimate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data, error } = await context.supabase
      .from("climate_alerts")
      .select("id, region, title, message, severity, starts_at, ends_at, created_at")
      .order("starts_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listInstitutionJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data, error } = await context.supabase
      .from("jobs")
      .select("id, title, category, location, salary_cfa, status, created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listInstitutionListings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertInstitution(context);
    const { data, error } = await context.supabase
      .from("listings")
      .select("id, title, category, unit, price_cfa, stock, region, is_active, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
