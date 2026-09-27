/** Hostinger SMTP sender (Cloudflare TCP sockets via worker-mailer). Works on the published site only. */
export type OutMail = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

export function smtpConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function openMailer() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) throw new Error("Email non configuré (identifiants Hostinger manquants)");
  const port = Number(process.env.SMTP_PORT || 465);
  let mod: typeof import("worker-mailer");
  try {
    mod = await import("worker-mailer");
  } catch {
    throw new Error("L'envoi d'emails fonctionne uniquement sur le site publié (agroconnectcm.com)");
  }
  const mailer = await mod.WorkerMailer.connect({
    host, port,
    secure: port === 465,
    startTls: port !== 465,
    credentials: { username: user, password: pass },
    authType: "login",
  });
  const fromName = process.env.SMTP_FROM_NAME || "AgroConnect";
  return {
    async send(m: OutMail) {
      await mailer.send({
        from: { name: fromName, email: user },
        to: { email: m.to },
        subject: m.subject,
        html: m.html,
        text: m.text,
        headers: m.headers,
      });
    },
    async close() { try { await mailer.close(); } catch { /* ignore */ } },
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function renderCampaign(c: { heading: string; body: string; image_url?: string | null; link?: string | null }, unsubUrl: string, siteUrl: string) {
  const link = c.link ? (c.link.startsWith("http") ? c.link : siteUrl + c.link) : siteUrl;
  const paras = c.body.split(/\n{2,}|\n/).filter(Boolean).map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b3a2e">${esc(p)}</p>`).join("");
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:24px 12px">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border:1px solid #e6eadf;border-radius:12px">
<tr><td style="background:#1f4d2b;padding:18px 24px;border-radius:12px 12px 0 0;color:#ffffff;font-size:20px;font-weight:bold">AgroConnect</td></tr>
${c.image_url ? `<tr><td><img src="${esc(c.image_url)}" alt="" width="600" style="display:block;width:100%;max-height:320px;object-fit:cover"></td></tr>` : ""}
<tr><td style="padding:24px">
<h1 style="margin:0 0 16px;font-size:22px;color:#1f4d2b">${esc(c.heading)}</h1>${paras}
<p style="margin:22px 0 0"><a href="${esc(link)}" style="background:#2f7d43;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block">Voir sur AgroConnect</a></p>
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e6eadf;font-size:12px;color:#6b7a6e;line-height:1.5">
AgroConnect · Cameroun · <a href="${siteUrl}" style="color:#6b7a6e">agroconnectcm.com</a><br>
Vous recevez cet email car vous êtes inscrit sur AgroConnect ou en contact avec nous.
<a href="${esc(unsubUrl)}" style="color:#6b7a6e">Se désabonner / Unsubscribe</a>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${c.heading}\n\n${c.body}\n\nVoir : ${link}\n\n—\nAgroConnect · agroconnectcm.com\nSe désabonner : ${unsubUrl}`;
  return { html, text };
}
