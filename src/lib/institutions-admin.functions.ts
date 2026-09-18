import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles").select("user_id")
    .eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (!data) throw new Error("Réservé aux administrateurs");
}

const MODULE_IDS = [
  "overview", "coops", "kyc", "trainings", "focal",
  "prices", "climate", "jobs", "listings",
] as const;

const institutionSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(2).max(200),
  acronym: z.string().max(30).optional().nullable(),
  slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/),
  kind: z.string().min(2).max(40),
  description: z.string().max(2000).optional().nullable(),
  country: z.string().max(80).optional().nullable(),
  region: z.string().max(80).optional().nullable(),
  contact_email: z.string().email().optional().nullable().or(z.literal("")),
  contact_phone: z.string().max(40).optional().nullable(),
  logo_url: z.string().max(500).optional().nullable(),
  modules: z.array(z.enum(MODULE_IDS)).default([]),
  is_active: z.boolean().default(true),
});

export const listInstitutions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await (context.supabase as any)
      .from("institutions")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const { data: members } = await (context.supabase as any)
      .from("institution_members").select("institution_id, user_id, role");
    return (data ?? []).map((i: any) => ({
      ...i,
      member_count: (members ?? []).filter((m: any) => m.institution_id === i.id).length,
    }));
  });

export const upsertInstitution = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => institutionSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const payload: any = {
      name: data.name,
      acronym: data.acronym || null,
      slug: data.slug,
      kind: data.kind,
      description: data.description || null,
      country: data.country || "Cameroun",
      region: data.region || null,
      contact_email: data.contact_email || null,
      contact_phone: data.contact_phone || null,
      logo_url: data.logo_url || null,
      modules: data.modules,
      is_active: data.is_active,
    };
    if (data.id) {
      const { error } = await (context.supabase as any)
        .from("institutions").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true, id: data.id };
    }
    payload.created_by = context.userId;
    const { data: created, error } = await (context.supabase as any)
      .from("institutions").insert(payload).select("id").single();
    if (error) throw new Error(error.message);
    return { ok: true, id: created.id };
  });

export const setInstitutionModules = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ id: z.string().uuid(), modules: z.array(z.enum(MODULE_IDS)) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await (context.supabase as any)
      .from("institutions").update({ modules: data.modules }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteInstitution = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await (context.supabase as any)
      .from("institutions").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listInstitutionMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ institution_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: rows, error } = await (context.supabase as any)
      .from("institution_members")
      .select("id, user_id, role, created_at")
      .eq("institution_id", data.institution_id);
    if (error) throw new Error(error.message);
    const ids = (rows ?? []).map((r: any) => r.user_id);
    if (!ids.length) return [];
    const { data: profiles } = await context.supabase
      .from("profiles").select("id, full_name, email, phone").in("id", ids);
    return (rows ?? []).map((r: any) => ({
      ...r,
      profile: (profiles ?? []).find((p: any) => p.id === r.user_id) ?? null,
    }));
  });

/** Rattache un utilisateur existant (par e-mail) et lui donne le rôle institution. */
export const addInstitutionMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    institution_id: z.string().uuid(),
    email: z.string().email(),
    role: z.string().max(40).default("agent"),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: profile } = await supabaseAdmin
      .from("profiles").select("id").ilike("email", data.email).maybeSingle();

    let userId = profile?.id as string | undefined;
    if (!userId) {
      const { data: invited, error: inviteErr } =
        await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
          redirectTo: "https://agroconnectcm.com/institution-login",
        });
      if (inviteErr) throw new Error(inviteErr.message);
      userId = invited.user?.id;
    }
    if (!userId) throw new Error("Impossible de résoudre l'utilisateur");

    const { error } = await (supabaseAdmin as any)
      .from("institution_members")
      .upsert({ institution_id: data.institution_id, user_id: userId, role: data.role },
        { onConflict: "institution_id,user_id" });
    if (error) throw new Error(error.message);

    await supabaseAdmin.from("user_roles")
      .upsert({ user_id: userId, role: "institution" as any }, { onConflict: "user_id,role" });

    return { ok: true, user_id: userId };
  });

const createAccountSchema = z.object({
  institution_id: z.string().uuid(),
  email: z.string().email(),
  full_name: z.string().min(2).max(120),
  role: z.enum(["agent", "analyste", "responsable"]),
});

/** Crée un compte institutionnel confirmé et retourne le mot de passe temporaire une seule fois. */
export const createInstitutionAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createAccountSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: institution } = await supabaseAdmin
      .from("institutions")
      .select("id, name, is_active")
      .eq("id", data.institution_id)
      .maybeSingle();
    if (!institution) throw new Error("Institution introuvable");
    if (!institution.is_active) throw new Error("Activez l’institution avant de créer un accès");

    const { randomBytes } = await import("node:crypto");
    const temporaryPassword = `AgC-${randomBytes(9).toString("base64url")}`;
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: data.full_name, institution_name: institution.name },
    });
    if (createError) throw new Error(createError.message);
    const userId = created.user?.id;
    if (!userId) throw new Error("Le compte n’a pas pu être créé");

    const { error: membershipError } = await (supabaseAdmin as any)
      .from("institution_members")
      .upsert(
        { institution_id: data.institution_id, user_id: userId, role: data.role },
        { onConflict: "institution_id,user_id" },
      );
    if (membershipError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error(membershipError.message);
    }

    const { error: roleError } = await supabaseAdmin.from("user_roles")
      .upsert({ user_id: userId, role: "institution" as any }, { onConflict: "user_id,role" });
    if (roleError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error(roleError.message);
    }

    return {
      ok: true,
      email: data.email,
      password: temporaryPassword,
      institution_name: institution.name,
      login_url: "https://agroconnectcm.com/institution-login",
    };
  });

export const removeInstitutionMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: membership } = await (supabaseAdmin as any)
      .from("institution_members").select("user_id").eq("id", data.id).maybeSingle();
    if (!membership) throw new Error("Compte institutionnel introuvable");

    const { error } = await (supabaseAdmin as any)
      .from("institution_members").delete().eq("id", data.id);
    if (error) throw new Error(error.message);

    const { count } = await (supabaseAdmin as any)
      .from("institution_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", membership.user_id);
    if (!count) {
      await supabaseAdmin.from("user_roles")
        .delete().eq("user_id", membership.user_id).eq("role", "institution" as any);
    }
    return { ok: true };
  });
