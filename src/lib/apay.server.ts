// APAY public API client (server only). Docs: https://apay.usfurcm.com/api/public/v1
const BASE = "https://apay.usfurcm.com/api/public/v1";

let cached: { token: string; exp: number } | null = null;

function privateKey() {
  const raw = (process.env.APAY_PRIVATE_KEY || process.env.STRIPE_LIVE_API_KEY || "").trim();
  if (!raw) throw new Error("APAY private key missing");
  return raw.startsWith("ap.") ? raw : `ap.${raw}`;
}

async function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(s: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
export async function hmacHex(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}

function apayDomain() {
  return (process.env.APAY_DOMAIN || "agroconnectcm.com").trim().toLowerCase().replace(/\.$/, "");
}
async function signHeaders(method: string, path: string, body: string) {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const domain = apayDomain();
  const canonical = `${ts}\n${nonce}\n${method}\n/api/public/v1${path}\n${await sha256(body)}\n${domain}`;
  return {
    "x-apay-key": process.env.APAY_PUBLIC_KEY ?? "",
    "x-apay-domain": domain,
    "x-apay-timestamp": ts,
    "x-apay-nonce": nonce,
    "x-apay-signature": await hmacHex(process.env.APAY_HMAC_KEY ?? "", canonical),
  } as Record<string, string>;
}

async function token() {
  if (cached && Date.now() < cached.exp - 30_000) return cached.token;
  const body = JSON.stringify({ key: privateKey() });
  const r = await fetch(`${BASE}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await signHeaders("POST", "/auth/token", body)) },
    body,
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`APAY auth ${r.status}: ${j?.error?.code ?? "error"}`);
  cached = { token: j.access_token, exp: Date.now() + Number(j.expires_in ?? 900) * 1000 };
  return cached.token;
}

export async function apayRequest(method: "GET" | "POST", path: string, payload?: unknown, idempotencyKey?: string) {
  const body = payload === undefined ? "" : JSON.stringify(payload);
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const domain = (process.env.APAY_DOMAIN || "agroconnectcm.com").trim().toLowerCase().replace(/\.$/, "");
  const canonical = `${ts}\n${nonce}\n${method}\n/api/public/v1${path}\n${await sha256(body)}\n${domain}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${await token()}`,
    "x-apay-key": process.env.APAY_PUBLIC_KEY ?? "",
    "x-apay-domain": domain,
    "x-apay-timestamp": ts,
    "x-apay-nonce": nonce,
    "x-apay-signature": await hmacHex(process.env.APAY_HMAC_KEY ?? "", canonical),
  };
  if (method === "POST") headers["X-Idempotency-Key"] = idempotencyKey ?? nonce;
  const r = await fetch(`${BASE}${path}`, { method, headers, body: body || undefined });
  const j: any = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data: j };
}

/** Name shown to AgroConnect users on Apay payments (not the Apay account owner). */
export const APAY_MERCHANT_NAME = "Apay AgroConnect Wallet";

export const apayAccount = () => apayRequest("GET", "/account");
export const apayCollect = (p: { amount: number; phone: string; channel: "mtn" | "orange"; reference: string; description?: string }) =>
  apayRequest("POST", "/collections", { ...p, currency: "XAF",
    description: `${APAY_MERCHANT_NAME} — ${p.description ?? "Paiement"}`.slice(0, 120) }, p.reference);
export const apayDisburse = (p: { amount: number; account: string; channel: "mtn" | "orange" | "wallet"; reference: string; note?: string }) =>
  apayRequest("POST", "/disbursements", { ...p, currency: "XAF",
    note: `${APAY_MERCHANT_NAME} — ${p.note ?? "Retrait"}`.slice(0, 120) }, p.reference);
export const apayStatus = (ref: string) => apayRequest("GET", `/transactions/${encodeURIComponent(ref)}`);

export const apayConfigured = () =>
  !!((process.env.APAY_PRIVATE_KEY || process.env.STRIPE_LIVE_API_KEY) && process.env.APAY_PUBLIC_KEY && process.env.APAY_HMAC_KEY);

/** "cm.mtn" | "cm.orange" → "mtn" | "orange" */
export const apayChannel = (c: string): "mtn" | "orange" => (c.includes("orange") ? "orange" : "mtn");

export const APAY_DONE = ["completed", "complete", "success"];
export const APAY_FAIL = ["failed", "reversed", "canceled", "cancelled", "expired"];

/**
 * Constant-time verification of x-apay-signature-v1 (t=..,v1=..) or legacy x-apay-signature.
 * Accepts the current and previous secret (rotation) and the whsec_ value with or without prefix.
 */
export async function verifyApayWebhook(raw: string, headers: Headers) {
  const base = [process.env.APAY_WEBHOOK_SECRET, process.env.STRIPE_WEBHOOK_SECRET,
    process.env.APAY_HMAC_KEY, process.env.APAY_USER_SECRET]
    .map((s) => (s ?? "").trim()).filter(Boolean);
  const secrets = [...new Set(base.flatMap((s) => [s, s.replace(/^whsec_/, "")]))];
  if (!secrets.length) return false;
  const eq = (a: string, b: string) => {
    if (a.length !== b.length) return false;
    let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  };
  const v1 = headers.get("x-apay-signature-v1");
  const legacy = headers.get("x-apay-signature");
  let parts: Record<string, string> = {};
  if (v1) {
    parts = Object.fromEntries(v1.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
    const t = Number(parts.t);
    if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !parts.v1) parts = {};
  }
  for (const [i, s] of secrets.entries()) {
    if (parts.v1 && eq(await hmacHex(s, `${parts.t}.${raw}`), parts.v1.toLowerCase())) { console.log("[apay-webhook] ok v1 key#", i); return true; }
    if (legacy && eq(await hmacHex(s, raw), legacy.trim().toLowerCase())) { console.log("[apay-webhook] ok legacy key#", i); return true; }
  }
  const t = Number((v1 ?? "").match(/t=(\d+)/)?.[1] ?? 0);
  console.warn("[apay-webhook] signature mismatch", { hasV1: !!v1, v1Format: /^t=\d{10},v1=[a-f0-9]{64}$/.test(v1 ?? ""),
    legacyFormat: /^[a-f0-9]{64}$/i.test(legacy ?? ""), driftSec: t ? Math.round(Date.now() / 1000 - t) : null,
    keys: secrets.length, bodyLen: raw.length });
  return false;
}

/**
 * Apply a final APAY status to our wallet ledger (idempotent).
 * Balance changes happen only through the apply_wallet_tx trigger on status flips.
 */
export async function applyApayStatus(admin: any, ref: string, statusRaw: string, payload?: any) {
  const status = String(statusRaw || "").toLowerCase();
  const done = APAY_DONE.includes(status), fail = APAY_FAIL.includes(status);
  if (!done && !fail) return { changed: false };
  const { data: tx } = await admin.from("wallet_transactions")
    .select("id, status, direction, category, metadata, provider_ref")
    .eq("provider", "apay").or(`provider_ref.eq.${ref},metadata->>apay_ref.eq.${ref}`).limit(1).maybeSingle();
  if (!tx) return { changed: false };
  const meta = { ...(tx.metadata ?? {}), apay_status: status };
  if (tx.category === "escrow_hold") {
    // Order payment: same verified flow as NotchPay (amount check, order → paid, commissions).
    await admin.from("wallet_transactions").update({ metadata: meta }).eq("id", tx.id);
    const { finalizeNotchpayReference } = await import("@/lib/notchpay.server");
    const out = await finalizeNotchpayReference(tx.provider_ref ?? ref, { ...(payload ?? {}), status }, undefined, "apay");
    return { changed: out === "completed" || out === "failed" };
  }
  if (tx.direction === "credit") {
    // top-up: pending → completed / failed
    if (tx.status !== "pending") return { changed: false };
    await admin.from("wallet_transactions").update({ status: done ? "completed" : "failed", metadata: meta }).eq("id", tx.id);
  } else {
    // payout hold: success keeps the debit; failure refunds (completed/pending → failed)
    const { data: pr } = await admin.from("payout_requests").select("id,status").eq("hold_tx_id", tx.id).maybeSingle();
    if (done) {
      if (tx.status === "pending") await admin.from("wallet_transactions").update({ status: "completed", metadata: meta }).eq("id", tx.id);
      if (pr && pr.status !== "paid") await admin.from("payout_requests").update({ status: "paid" }).eq("id", pr.id);
    } else {
      if (tx.status !== "failed") await admin.from("wallet_transactions").update({ status: "failed", metadata: meta }).eq("id", tx.id);
      if (pr && pr.status !== "failed") await admin.from("payout_requests").update({ status: "failed", admin_note: `APAY: ${status}` }).eq("id", pr.id);
    }
  }
  return { changed: true };
}

/** Poll APAY for every non-final APAY transaction (missed webhooks). */
export async function reconcileApayPending(admin: any) {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: rows } = await admin.from("wallet_transactions")
    .select("provider_ref, metadata, status, direction")
    .eq("provider", "apay").gte("created_at", since).limit(200);
  let checked = 0, changed = 0;
  for (const r of rows ?? []) {
    const ref = r.metadata?.apay_ref || r.provider_ref;
    const final = r.metadata?.apay_status && (APAY_DONE.includes(r.metadata.apay_status) || APAY_FAIL.includes(r.metadata.apay_status));
    if (!ref || final) continue;
    checked++;
    const s = await apayStatus(ref).catch(() => null);
    if (s?.ok && s.data?.status) { const x = await applyApayStatus(admin, r.provider_ref || ref, s.data.status, s.data); if (x.changed) changed++; }
  }
  return { checked, changed };
}

const PLATFORM_WALLET_ID = "4c98d704-abaf-4e37-a109-cb39c5b38f21";

/** Normalise a Cameroon MoMo number to +237XXXXXXXXX. */
export function apayPhone(p: string) {
  const d = p.replace(/[^\d+]/g, "");
  return d.startsWith("+") ? d : `+237${d.replace(/^237/, "")}`;
}

/**
 * Start an Apay collection for an order (escrow held on the platform wallet).
 * Inserts the pending row first so the webhook / cron can always match it.
 */
export async function apayCollectForOrder(admin: any, p: {
  reference: string; orderId: string; amount: number; phone: string;
  channel: "cm.mtn" | "cm.orange"; description: string; metadata?: Record<string, unknown>;
}) {
  const phone = apayPhone(p.phone);
  const baseMeta = { channel: p.channel, phone, order_id: p.orderId, ...(p.metadata ?? {}) };
  const { error: insErr } = await admin.from("wallet_transactions").insert({
    wallet_id: PLATFORM_WALLET_ID, direction: "credit", amount_fcfa: p.amount,
    category: "escrow_hold", status: "pending", description: p.description,
    related_order_id: p.orderId, provider: "apay", provider_ref: p.reference, metadata: baseMeta,
  });
  if (insErr && !/duplicate|unique/i.test(insErr.message)) throw new Error(insErr.message);
  const r = await apayCollect({ amount: p.amount, phone, channel: apayChannel(p.channel),
    reference: p.reference, description: p.description });
  if (!r.ok) {
    await admin.from("wallet_transactions")
      .update({ status: "failed", metadata: { ...baseMeta, error: r.data?.error ?? r.status } })
      .eq("provider", "apay").eq("provider_ref", p.reference);
    throw new Error(`Paiement refusé (${r.data?.error?.code ?? r.status}). Aucun montant débité.`);
  }
  await admin.from("wallet_transactions")
    .update({ metadata: { ...baseMeta, apay_ref: r.data?.reference ?? p.reference } })
    .eq("provider", "apay").eq("provider_ref", p.reference);
  return { reference: p.reference, message: r.data?.customer_instruction as string | undefined };
}
