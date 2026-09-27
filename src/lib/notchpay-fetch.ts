/**
 * Every NotchPay API call goes through here.
 * If NOTCHPAY_RELAY_URL is set, the request is sent to our fixed-IP relay
 * (whitelisted at NotchPay), which forwards it to api.notchpay.co.
 * Only call from server handlers (reads process.env at call time).
 */
const NOTCHPAY_DIRECT = "https://api.notchpay.co";

export async function notchpayFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const relay = process.env.NOTCHPAY_RELAY_URL?.replace(/\/+$/, "");
  const token = process.env.NOTCHPAY_RELAY_TOKEN;
  const p = path.startsWith("/") ? path : `/${path}`;
  if (!relay) return fetch(`${NOTCHPAY_DIRECT}${p}`, init);
  if (!token) throw new Error("Relais NotchPay mal configuré (jeton manquant)");
  const headers = new Headers(init.headers);
  headers.set("X-Relay-Token", token);
  return fetch(`${relay}${p}`, { ...init, headers });
}
