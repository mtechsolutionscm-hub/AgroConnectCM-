import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { userHasRole } from "./role-check";

const SITE = "https://agroconnectcm.com";

const audienceSchema = z.object({
  all_users: z.boolean().default(false),
  roles: z.array(z.string()).default([]),
  regions: z.array(z.string()).default([]),
  include_institutions: z.boolean().default(false),
  contacts: z.boolean().default(false),
  emails: z.array(z.string()).default([]),
});
export type Audience = z.infer<typeof audienceSchema>;

const contentSchema = z.object({
  subject: z.string().min(2).max(200),
  heading: z.string().min(2).max(200),
  body: z.string().min(2).max(8000),
  image_url: z.string().url().nullable().optional(),
  link: z.string().max(500).nullable().optional(),
});

async function adminCtx(context: unknown) {
  const { supabase, userId } = context as { supabase: any; userId: string };
  if (!(await userHasRole(supabase, userId, "admin"))) throw new Error("Accès réservé aux administrateurs");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { userId, db: supabaseAdmin as any };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function resolveAudience(db: any, a: Audience) {
  const out = new Map<string, { email: string | null; user_id: string | null }>();
  const wantsUsers = a.all_users || a.roles.length > 0 || a.regions.length > 0;
  if (wantsUsers) {
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      db.from("profiles").select("id, email, region_code, region").limit(50000),
      db.from("user_roles").select("user_id, role").limit(100000),
    ]);
    const rolesBy = new Map<string, Set<string>>();
    for (const r of roles ?? []) {
      if (!rolesBy.has(r.user_id)) rolesBy.set(r.user_id, new Set());
      rolesBy.get(r.user_id)!.add(r.role);
    }
    for (const p of profiles ?? []) {
      const rs = rolesBy.get(p.id) ?? new Set<string>();
      if (rs.has("institution") && !a.include_institutions && !a.roles.includes("institution")) continue;
      if (a.roles.length && ![...rs].some((r) => a.roles.includes(r))) continue;
      if (a.regions.length && !a.regions.includes(p.region_code ?? "") && !a.regions.includes(p.region ?? "")) continue;
      const email = p.email && EMAIL_RE.test(p.email) ? p.email.toLowerCase().trim() : null;
      out.set(email ?? `uid:${p.id}`, { email, user_id: p.id });
    }
  }
  const extra: string[] = [...a.emails];
  if (a.contacts) {
    const { data } = await db.from("marketing_contacts").select("email").limit(50000);
    for (const c of data ?? []) extra.push(c.email);
  }
  for (const raw of extra) {
    const e = raw.toLowerCase().trim();
    if (EMAIL_RE.test(e) && !out.has(e)) out.set(e, { email: e, user_id: null });
  }
  // link pasted emails to registered accounts for push
  const unlinked = [...out.values()].filter((v) => v.email && !v.user_id).map((v) => v.email!);
  for (let i = 0; i < unlinked.length; i += 500) {
    const { data } = await db.from("profiles").select("id, email").in("email", unlinked.slice(i, i + 500));
    for (const p of data ?? []) { const v = out.get(p.email.toLowerCase()); if (v) v.user_id = p.id; }
  }
  const { data: unsub } = await db.from("marketing_unsubscribes").select("email").not("unsubscribed_at", "is", null).limit(100000);
  const blocked = new Set((unsub ?? []).map((u: any) => u.email));
  return [...out.values()].map((v) => (v.email && blocked.has(v.email) ? { ...v, email: null } : v));
}

export const previewAudience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => audienceSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { db } = await adminCtx(context);
    const list = await resolveAudience(db, data);
    return { total: list.length, emails: list.filter((l) => l.email).length, accounts: list.filter((l) => l.user_id).length };
  });

async function unsubToken(db: any, email: string) {
  const { data: existing } = await db.from("marketing_unsubscribes").select("token").eq("email", email).maybeSingle();
  if (existing) return existing.token as string;
  const { data } = await db.from("marketing_unsubscribes").insert({ email }).select("token").single();
  return data.token as string;
}

export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => contentSchema.extend({ to: z.string().email() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db } = await adminCtx(context);
    const { openMailer, renderCampaign } = await import("./mailer.server");
    const token = await unsubToken(db, data.to.toLowerCase());
    const unsub = `${SITE}/api/public/unsubscribe?token=${token}`;
    const { html, text } = renderCampaign(data, unsub, SITE);
    const m = await openMailer();
    try {
      await m.send({ to: data.to, subject: `[TEST] ${data.subject}`, html, text, headers: { "List-Unsubscribe": `<${unsub}>` } });
    } finally { await m.close(); }
    return { ok: true };
  });

export const createCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    contentSchema.extend({
      audience: audienceSchema,
      source_module: z.string().nullable().optional(),
      source_id: z.string().nullable().optional(),
      send_email: z.boolean(),
      send_push: z.boolean(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { db, userId } = await adminCtx(context);
    if (!data.send_email && !data.send_push) throw new Error("Choisissez email et/ou notification");
    const list = await resolveAudience(db, data.audience);
    const rows = list.filter((l) => (data.send_email && l.email) || (data.send_push && l.user_id));
    if (!rows.length) throw new Error("Aucun destinataire pour cette sélection");
    const { data: camp, error } = await db.from("marketing_campaigns").insert({
      created_by: userId, source_module: data.source_module ?? null, source_id: data.source_id ?? null,
      subject: data.subject, heading: data.heading, body: data.body, image_url: data.image_url ?? null, link: data.link ?? null,
      audience: data.audience, send_email: data.send_email, send_push: data.send_push, status: "sending", total: rows.length,
    }).select("id").single();
    if (error) throw new Error(error.message);
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((r) => ({ campaign_id: camp.id, email: data.send_email ? r.email : null, user_id: r.user_id }));
      const { error: e } = await db.from("marketing_recipients").insert(chunk);
      if (e) throw new Error(e.message);
    }
    return { id: camp.id as string, total: rows.length };
  });

/** Processes one small batch; the client calls it repeatedly until done. */
export const sendCampaignBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db } = await adminCtx(context);
    const { data: c } = await db.from("marketing_campaigns").select("*").eq("id", data.id).single();
    if (!c) throw new Error("Campagne introuvable");
    const { data: batch } = await db.from("marketing_recipients").select("id, email, user_id").eq("campaign_id", data.id).eq("status", "pending").limit(15);
    if (!batch?.length) {
      await db.from("marketing_campaigns").update({ status: "done", updated_at: new Date().toISOString() }).eq("id", data.id);
      return { done: true, sent: c.sent, failed: c.failed, pushed: c.pushed, total: c.total };
    }
    let sent = 0, failed = 0, pushed = 0; let lastError: string | null = null;
    const needMail = c.send_email && batch.some((b: any) => b.email);
    let mailer: Awaited<ReturnType<typeof import("./mailer.server").openMailer>> | null = null;
    const mod = await import("./mailer.server");
    if (needMail) {
      try { mailer = await mod.openMailer(); } catch (e) { lastError = e instanceof Error ? e.message : String(e); }
    }
    const pushRows: any[] = [];
    for (const r of batch) {
      let status = "sent"; let err: string | null = null;
      if (c.send_email && r.email) {
        if (!mailer) { status = "failed"; err = lastError; }
        else {
          try {
            const token = await unsubToken(db, r.email);
            const unsub = `${SITE}/api/public/unsubscribe?token=${token}`;
            const { html, text } = mod.renderCampaign(c, unsub, SITE);
            await mailer.send({ to: r.email, subject: c.subject, html, text, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
            sent++;
          } catch (e) { status = "failed"; err = e instanceof Error ? e.message : String(e); lastError = err; }
        }
        if (status === "failed") failed++;
      }
      if (c.send_push && r.user_id) {
        pushRows.push({ user_id: r.user_id, title: c.heading.slice(0, 200), body: c.body.slice(0, 180), link: c.link || "/" });
        pushed++;
      }
      await db.from("marketing_recipients").update({ status, error: err, sent_at: new Date().toISOString() }).eq("id", r.id);
    }
    if (mailer) await mailer.close();
    if (pushRows.length) await db.from("notifications").insert(pushRows);
    const upd = { sent: c.sent + sent, failed: c.failed + failed, pushed: c.pushed + pushed, last_error: lastError, updated_at: new Date().toISOString() };
    await db.from("marketing_campaigns").update(upd).eq("id", data.id);
    return { done: false, ...upd, total: c.total };
  });

export const importContacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ rows: z.array(z.object({ email: z.string(), name: z.string().nullable().optional() })).max(20000), tag: z.string().nullable().optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db } = await adminCtx(context);
    const rows = data.rows.map((r) => ({ email: r.email.toLowerCase().trim(), name: r.name ?? null, tag: data.tag ?? null })).filter((r) => EMAIL_RE.test(r.email));
    const uniq = [...new Map(rows.map((r) => [r.email, r])).values()];
    for (let i = 0; i < uniq.length; i += 500) {
      const { error } = await db.from("marketing_contacts").upsert(uniq.slice(i, i + 500), { onConflict: "email" });
      if (error) throw new Error(error.message);
    }
    return { imported: uniq.length };
  });

export const smtpStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await adminCtx(context);
    const { smtpConfigured } = await import("./mailer.server");
    return { configured: smtpConfigured(), from: process.env.SMTP_USER ?? null };
  });
