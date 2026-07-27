import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import bcrypt from "bcryptjs";


const COOKIE = "coop_session";
const SESSION_TTL_DAYS = 7;

// --- helpers -----------------------------------------------------
const generatePassword = async () => {
  const { randomBytes } = await import("node:crypto");
  // 12-char human-friendly password: uppercase + digits (no ambiguous chars)
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = randomBytes(12);
  let out = "";
  for (let i = 0; i < 12; i++) out += alphabet[buf[i] % alphabet.length];
  return out;
};


const buildLoginId = (coopId: string) =>
  `coop-${coopId.replace(/-/g, "").slice(0, 8)}`;

const readCookie = () => {
  const raw = getRequestHeader("cookie") ?? "";
  const match = raw.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : null;
};

const setSessionCookie = (token: string, maxAgeSec: number) => {
  const parts = [
    `${COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Secure",
    `Max-Age=${maxAgeSec}`,
  ];
  setResponseHeader("set-cookie", parts.join("; "));
};

const clearSessionCookie = () => {
  setResponseHeader(
    "set-cookie",
    `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`,
  );
};

// --- ADMIN: create or regenerate credentials --------------------
export const generateCoopCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ cooperative_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: adminRow } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");


    const { data: coop, error: coopErr } = await supabaseAdmin
      .from("cooperatives")
      .select("id, name")
      .eq("id", data.cooperative_id)
      .single();
    if (coopErr || !coop) throw new Error("Coopérative introuvable");

    const password = await generatePassword();
    const password_hash = await bcrypt.hash(password, 12);

    const login_id = buildLoginId(coop.id);

    // Upsert credentials (regenerate password if already exists)
    const { error: upErr } = await supabaseAdmin
      .from("coop_credentials")
      .upsert(
        {
          cooperative_id: coop.id,
          login_id,
          password_hash,
          must_change_password: true,
          created_by: userId,
        },
        { onConflict: "cooperative_id" },
      );
    if (upErr) throw new Error(upErr.message);

    // Revoke any existing sessions so old ones can't stay logged in
    await supabaseAdmin.from("coop_sessions").delete().eq("cooperative_id", coop.id);

    return { login_id, password, coop_name: coop.name };
  });

// --- PUBLIC: login ---------------------------------------------
export const coopLogin = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        login_id: z.string().trim().min(3).max(64),
        password: z.string().min(6).max(128),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cred } = await supabaseAdmin
      .from("coop_credentials")
      .select("cooperative_id, password_hash")
      .eq("login_id", data.login_id.toLowerCase())
      .maybeSingle();

    // Always do a bcrypt compare to keep timing similar even when user missing
    const hash = cred?.password_hash ?? "$2a$12$00000000000000000000000000000000000000000000000000000";
    const ok = await bcrypt.compare(data.password, hash);
    if (!cred || !ok) throw new Error("Identifiants invalides");

    const { randomBytes } = await import("node:crypto");
    const token = randomBytes(32).toString("hex");
    const expires_at = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000);
    const { error } = await supabaseAdmin.from("coop_sessions").insert({
      token,
      cooperative_id: cred.cooperative_id,
      expires_at: expires_at.toISOString(),
    });
    if (error) throw new Error(error.message);

    await supabaseAdmin
      .from("coop_credentials")
      .update({ last_login_at: new Date().toISOString() })
      .eq("cooperative_id", cred.cooperative_id);

    setSessionCookie(token, SESSION_TTL_DAYS * 86400);
    return { ok: true as const };
  });

// --- session resolver used by dashboard fns --------------------
async function resolveCoopSession(admin: any) {
  const token = readCookie();
  if (!token) return null;
  const { data: session } = await admin
    .from("coop_sessions")
    .select("cooperative_id, expires_at")
    .eq("token", token)
    .maybeSingle();
  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await admin.from("coop_sessions").delete().eq("token", token);
    return null;
  }
  // Timing-safe token comparison isn't needed here (lookup is unique + indexed);
  // but touch last_seen_at to track activity.
  await admin
    .from("coop_sessions")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("token", token);
  return session.cooperative_id as string;
}

// --- Logout ----------------------------------------------------
export const coopLogout = createServerFn({ method: "POST" }).handler(async () => {
  const token = readCookie();
  if (token) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("coop_sessions").delete().eq("token", token);
  }
  clearSessionCookie();
  return { ok: true as const };
});

// --- Current session (for the dashboard bootstrap) -------------
export const getCoopSession = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const coopId = await resolveCoopSession(supabaseAdmin);
  if (!coopId) return { authenticated: false as const };
  const { data: coop } = await supabaseAdmin
    .from("cooperatives")
    .select("id, name, region, country, commission_pct, logo_url")
    .eq("id", coopId)
    .single();
  return { authenticated: true as const, cooperative: coop };
});

// --- Dashboard data --------------------------------------------
export const getCoopDashboard = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const coopId = await resolveCoopSession(supabaseAdmin);
  if (!coopId) throw new Error("Session expirée");

  const [{ data: wallets }, { data: members }, { data: pending }, { data: orders }] =
    await Promise.all([
      supabaseAdmin
        .from("wallets")
        .select("id, kind, label, balance_fcfa, currency")
        .eq("owner_kind", "cooperative")
        .eq("owner_id", coopId),
      supabaseAdmin
        .from("cooperative_members")
        .select("id, user_id, role, joined_at, profiles:profiles!cooperative_members_user_id_fkey(full_name, email, phone)")
        .eq("cooperative_id", coopId)
        .order("joined_at", { ascending: false }),
      supabaseAdmin
        .from("cooperative_join_requests")
        .select("id, user_id, status, message, created_at, profiles:profiles!cooperative_join_requests_user_id_fkey(full_name, email)")
        .eq("cooperative_id", coopId)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("orders")
        .select("id, status, total_cfa, created_at, order_escrow(coop_fee_fcfa)")
        .eq("cooperative_id", coopId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  const walletIds = (wallets ?? []).map((w) => w.id);
  const { data: txs } = walletIds.length
    ? await supabaseAdmin
        .from("wallet_transactions")
        .select("id, wallet_id, direction, amount_fcfa, category, status, description, created_at, related_order_id")
        .in("wallet_id", walletIds)
        .order("created_at", { ascending: false })
        .limit(100)
    : { data: [] as any[] };

  return {
    wallets: wallets ?? [],
    transactions: txs ?? [],
    members: members ?? [],
    pending_requests: pending ?? [],
    orders: orders ?? [],
  };
});

// --- Approve / reject member requests --------------------------
export const reviewCoopJoinRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        request_id: z.string().uuid(),
        action: z.enum(["approve", "reject"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const coopId = await resolveCoopSession(supabaseAdmin);
    if (!coopId) throw new Error("Session expirée");

    const { data: req } = await supabaseAdmin
      .from("cooperative_join_requests")
      .select("id, cooperative_id, status")
      .eq("id", data.request_id)
      .single();
    if (!req || req.cooperative_id !== coopId) throw new Error("Demande introuvable");
    if (req.status !== "pending") throw new Error("Déjà traitée");

    const newStatus = data.action === "approve" ? "approved" : "rejected";
    const { error } = await supabaseAdmin
      .from("cooperative_join_requests")
      .update({ status: newStatus })
      .eq("id", data.request_id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

// --- Remove a member -------------------------------------------
export const removeCoopMember = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ member_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const coopId = await resolveCoopSession(supabaseAdmin);
    if (!coopId) throw new Error("Session expirée");

    const { data: mem } = await supabaseAdmin
      .from("cooperative_members")
      .select("id, cooperative_id")
      .eq("id", data.member_id)
      .single();
    if (!mem || mem.cooperative_id !== coopId) throw new Error("Membre introuvable");

    const { error } = await supabaseAdmin
      .from("cooperative_members")
      .delete()
      .eq("id", data.member_id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

// --- Update member role (CMS) ----------------------------------
export const updateCoopMemberRole = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        member_id: z.string().uuid(),
        role: z.enum(["president", "treasurer", "secretary", "member"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const coopId = await resolveCoopSession(supabaseAdmin);
    if (!coopId) throw new Error("Session expirée");

    const { data: mem } = await supabaseAdmin
      .from("cooperative_members")
      .select("id, cooperative_id")
      .eq("id", data.member_id)
      .single();
    if (!mem || mem.cooperative_id !== coopId) throw new Error("Membre introuvable");

    const { error } = await supabaseAdmin
      .from("cooperative_members")
      .update({ role: data.role })
      .eq("id", data.member_id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });


