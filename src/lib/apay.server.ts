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

export const apayAccount = () => apayRequest("GET", "/account");
export const apayCollect = (p: { amount: number; phone: string; channel: "mtn" | "orange"; reference: string; description?: string }) =>
  apayRequest("POST", "/collections", { ...p, currency: "XAF" }, p.reference);
export const apayDisburse = (p: { amount: number; account: string; channel: "mtn" | "orange" | "wallet"; reference: string; note?: string }) =>
  apayRequest("POST", "/disbursements", { ...p, currency: "XAF" }, p.reference);
export const apayStatus = (ref: string) => apayRequest("GET", `/transactions/${encodeURIComponent(ref)}`);
