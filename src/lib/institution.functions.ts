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
  if (isInstitution) return;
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
    const { data, error } = await context.supabase
      .from("cooperative_applications")
      .select("id, legal_name, entity_type, region, department, commune, filieres, member_count, representative_name, representative_phone, representative_email, status, reviewed_at, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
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
