import { createFileRoute } from "@tanstack/react-router";
import { buildPushPayload } from "@block65/webcrypto-web-push";

export const Route = createFileRoute("/api/public/webpush-send")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = request.headers.get("x-webpush-secret") ?? "";
        if (secret !== (process.env.WEBPUSH_TRIGGER_SECRET ?? "")) {
          return new Response("Unauthorized", { status: 401 });
        }
        const publicKey = process.env.VAPID_PUBLIC_KEY;
        const privateKey = process.env.VAPID_PRIVATE_KEY;
        const subject = process.env.VAPID_SUBJECT ?? "mailto:info@agroconnectcm.com";
        if (!publicKey || !privateKey) return new Response("VAPID keys missing", { status: 500 });

        let payload: { user_id?: string; title?: string; body?: string; link?: string };
        try { payload = await request.json(); } catch { return new Response("bad json", { status: 400 }); }
        const { user_id, title = "AgroConnect", body = "", link = "/" } = payload;
        if (!user_id) return new Response("user_id required", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: subs, error } = await supabaseAdmin
          .from("push_subscriptions" as never)
          .select("id, endpoint, p256dh, auth")
          .eq("user_id", user_id);
        if (error) return new Response(error.message, { status: 500 });
        if (!subs || subs.length === 0) return Response.json({ sent: 0 });

        const message = {
          data: JSON.stringify({ title, body, link, tag: link }),
          options: { ttl: 60, urgency: "high" as const },
        };
        const vapid = { subject, publicKey, privateKey };

        let sent = 0;
        const expired: string[] = [];
        await Promise.all(
          (subs as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>).map(async (s) => {
            try {
              const sub = { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } };
              const req = await buildPushPayload(message, sub, vapid);
              const res = await fetch(s.endpoint, {
                method: req.method,
                headers: req.headers as unknown as Record<string, string>,
                body: req.body as unknown as BodyInit,
              });
              if (res.status === 404 || res.status === 410) expired.push(s.id);
              else if (res.ok) sent++;
            } catch { /* ignore */ }
          }),
        );
        if (expired.length) {
          await supabaseAdmin.from("push_subscriptions" as never).delete().in("id", expired);
        }
        return Response.json({ sent, expired: expired.length, total: subs.length });
      },
    },
  },
});
