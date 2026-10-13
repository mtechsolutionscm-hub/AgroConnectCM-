import { createFileRoute } from "@tanstack/react-router";

const page = (title: string, msg: string) =>
  new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="font-family:Arial,sans-serif;background:#f6f4ec;margin:0;padding:40px 16px"><div style="max-width:480px;margin:auto;background:#fff;border-radius:12px;padding:28px;border:1px solid #e6eadf">
<h1 style="color:#1f4d2b;font-size:22px">${title}</h1><p style="color:#2b3a2e;line-height:1.6">${msg}</p>
<p><a href="https://agroconnectcm.com" style="color:#2f7d43">agroconnectcm.com</a></p></div></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

async function unsubscribe(token: string | null) {
  if (!token || !/^[a-f0-9]{20,64}$/.test(token)) return page("Lien invalide", "Ce lien de désabonnement n'est pas valide. / This unsubscribe link is invalid.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await (supabaseAdmin as any).from("marketing_unsubscribes").update({ unsubscribed_at: new Date().toISOString() }).eq("token", token).select("email").maybeSingle();
  if (!data) return page("Lien invalide", "Ce lien de désabonnement n'est pas valide. / This unsubscribe link is invalid.");
  return page("Désabonnement confirmé", "Vous ne recevrez plus nos emails d'information. Les notifications liées à votre compte (commandes, paiements) continuent. / You have been unsubscribed from AgroConnect marketing emails.");
}

export const Route = createFileRoute("/api/public/unsubscribe")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => unsubscribe(new URL(request.url).searchParams.get("token")),
      POST: async ({ request }) => unsubscribe(new URL(request.url).searchParams.get("token")),
    },
  },
});
