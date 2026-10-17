import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron endpoint called every 5 minutes by pg_cron/pg_net.
 * Auth: Supabase anon key in `apikey` header (bypasses no middleware since
 * `/api/public/*` skips edge auth; the anon key is verified here explicitly).
 */
export const Route = createFileRoute("/api/public/notchpay-reconcile")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const provided = request.headers.get("apikey") ?? "";
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? "";
        if (!expected || provided !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { sweepPendingNotchpay } = await import("@/lib/notchpay.server");
        const summary = await sweepPendingNotchpay(7);
        // APAY: catch up on missed webhooks, then align every wallet balance with its ledger.
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const apay = await import("@/lib/apay.server");
        const apaySummary = apay.apayConfigured() ? await apay.reconcileApayPending(supabaseAdmin).catch(() => null) : null;
        const { data: harmonized } = await supabaseAdmin.rpc("wallet_harmonize");
        return Response.json({ ok: true, ...summary, apay: apaySummary, wallets_harmonized: harmonized ?? 0 });
      },
    },
  },
});
