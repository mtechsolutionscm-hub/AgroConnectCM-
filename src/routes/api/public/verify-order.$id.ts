import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/verify-order/$id")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { id } = params as { id: string };
        // Basic UUID sanity check
        if (!/^[0-9a-f-]{16,40}$/i.test(id)) {
          return Response.json({ ok: false, error: "invalid_id" }, { status: 400 });
        }
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: order, error } = await supabaseAdmin
            .from("orders")
            .select("id, status, payment_method, total_cfa, created_at, updated_at, settled_at, delivery_address, fulfillment_mode")
            .eq("id", id)
            .maybeSingle();
          if (error || !order) {
            return Response.json({ ok: false, error: "not_found" }, { status: 404 });
          }
          const { data: sigs } = await supabaseAdmin
            .from("order_signatures")
            .select("role, signed_at, id")
            .eq("order_id", id);
          const { data: events } = await supabaseAdmin
            .from("order_events")
            .select("id, kind, actor_role, message, created_at")
            .eq("order_id", id)
            .order("created_at", { ascending: true })
            .limit(50);
          const agentSig = (sigs ?? []).find((s: any) => s.role === "agent") ?? null;
          const buyerSig = (sigs ?? []).find((s: any) => s.role === "buyer") ?? null;
          return Response.json({
            ok: true,
            server_time: new Date().toISOString(),
            order: {
              id: order.id,
              status: order.status,
              payment_method: order.payment_method,
              total_cfa: order.total_cfa,
              created_at: order.created_at,
              updated_at: (order as any).updated_at ?? null,
              settled_at: order.settled_at,
              delivery_address: order.delivery_address,
              fulfillment_mode: (order as any).fulfillment_mode ?? null,
            },
            events: (events ?? []).map((e: any) => ({
              id: e.id,
              kind: e.kind,
              actor_role: e.actor_role,
              message: e.message,
              created_at: e.created_at,
            })),
            proof: {
              agent: agentSig ? { signed_at: agentSig.signed_at, signature_id: agentSig.id } : null,
              buyer: buyerSig ? { signed_at: buyerSig.signed_at, signature_id: buyerSig.id } : null,
            },
          }, {
            headers: { "Cache-Control": "no-store" },
          });

        } catch (e) {
          return Response.json({ ok: false, error: "server_error" }, { status: 500 });
        }
      },
    },
  },
});
