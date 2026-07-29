// Clé publique VAPID — sûre côté client (utilisée pour subscribe()).
export const VAPID_PUBLIC_KEY =
  "BIbayt2M2bUqP0G0gDAFANv2xYEbZpkufk0gMaoy7HAesjkxQkR3x01fCBanY7Ire_GXz_wqsbOBpBc1ng8Duks";

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const b64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
