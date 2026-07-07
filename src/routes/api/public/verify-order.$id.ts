import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/verify-order/$id")({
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
            .select("id, status, payment_method, payment_status, total_amount, currency, created_at, paid_at, settled_at, delivery_city, delivery_region")
            .eq("id", id)
            .maybeSingle();
          if (error || !order) {
            return Response.json({ ok: false, error: "not_found" }, { status: 404 });
          }
          const { data: sigs } = await supabaseAdmin
            .from("order_signatures")
            .select("role, signed_at, id")
            .eq("order_id", id);
          const agentSig = (sigs ?? []).find((s: any) => s.role === "agent") ?? null;
          const buyerSig = (sigs ?? []).find((s: any) => s.role === "buyer") ?? null;
          return Response.json({
            ok: true,
            order: {
              id: order.id,
              status: order.status,
              payment_method: order.payment_method,
              payment_status: order.payment_status,
              total_amount: order.total_amount,
              currency: order.currency,
              created_at: order.created_at,
              paid_at: order.paid_at,
              settled_at: order.settled_at,
              delivery_city: order.delivery_city,
              delivery_region: order.delivery_region,
            },
            proof: {
              agent: agentSig ? { signed_at: agentSig.signed_at, signature_id: agentSig.id } : null,
              buyer: buyerSig ? { signed_at: buyerSig.signed_at, signature_id: buyerSig.id } : null,
            },
          }, {
            headers: { "Cache-Control": "public, max-age=30" },
          });
        } catch (e) {
          return Response.json({ ok: false, error: "server_error" }, { status: 500 });
        }
      },
    },
  },
});
