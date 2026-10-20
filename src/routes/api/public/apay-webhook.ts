import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

/** APAY signed webhook: collection.* and payout.* events. */
export const Route = createFileRoute("/api/public/apay-webhook")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const apay = await import("@/lib/apay.server");
        if (!(await apay.verifyApayWebhook(raw, request.headers))) {
          return new Response("Invalid signature", { status: 401 });
        }
        let evt: any;
        try { evt = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
        const d = evt?.data ?? {};
        if (d.test || String(d.reference ?? "").startsWith("TEST-")) return Response.json({ ok: true, test: true });
        if (typeof d.reference !== "string" || d.reference.length > 200) return new Response("Bad payload", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Never trust the payload status alone: confirm with APAY's API.
        const live = await apay.apayStatus(d.reference).catch(() => null);
        const status = live?.ok && live.data?.status ? live.data.status : null;
        if (status) await apay.applyApayStatus(supabaseAdmin, d.reference, status, live?.data);
        return Response.json({ ok: true });
      },
    },
  },
});
