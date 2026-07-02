import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

const PLATFORM_WALLET_ID = "00000000-0000-0000-0000-000000000001";

export const Route = createFileRoute("/api/public/notchpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const hash = process.env.NOTCHPAY_WEBHOOK_HASH;
        if (!hash) return new Response("Webhook not configured", { status: 500 });

        const raw = await request.text();
        const signature = request.headers.get("x-notch-signature") ?? "";
        const expected = createHmac("sha256", hash).update(raw).digest("hex");
        const sigBuf = Buffer.from(signature);
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
          return new Response("Invalid signature", { status: 401 });
        }

        let payload: any;
        try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }

        const event: string = payload?.event ?? "";
        const data = payload?.data ?? {};
        const reference: string | undefined = data.reference || data.merchant_reference;
        if (!reference) return new Response("Missing reference", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const success = event === "payment.complete" || event === "payment.success" || data?.status === "complete";
        const failure = event === "payment.failed" || event === "payment.canceled"
                     || data?.status === "failed" || data?.status === "canceled";

        // Load the pending tx to know if it's a wallet topup or an order payment
        const { data: pendingTx } = await supabaseAdmin
          .from("wallet_transactions")
          .select("*")
          .eq("provider", "notchpay")
          .eq("provider_ref", reference)
          .maybeSingle();

        if (success) {
          await supabaseAdmin
            .from("wallet_transactions")
            .update({ status: "completed", metadata: { ...((pendingTx?.metadata ?? {}) as Record<string,unknown>), webhook: data } })
            .eq("provider", "notchpay")
            .eq("provider_ref", reference)
            .neq("status", "completed");

          // Order payment: mark order paid, release platform+coop commissions
          if (reference.startsWith("ord_") && pendingTx?.related_order_id) {
            const meta: any = pendingTx.metadata ?? {};
            await supabaseAdmin.from("orders").update({ status: "paid" }).eq("id", pendingTx.related_order_id);
            if (meta.platform_fee > 0) {
              await supabaseAdmin.from("wallet_transactions").insert({
                wallet_id: PLATFORM_WALLET_ID, direction: "credit",
                amount_fcfa: meta.platform_fee, category: "commission", status: "completed",
                description: `Commission plateforme commande ${pendingTx.related_order_id.slice(0, 8)}`,
                related_order_id: pendingTx.related_order_id,
              });
            }
            if (meta.coop_fee > 0 && meta.coop_id) {
              const { data: cw } = await supabaseAdmin.from("wallets")
                .select("id").eq("owner_kind","cooperative").eq("owner_id", meta.coop_id).eq("kind","general").single();
              if (cw) {
                await supabaseAdmin.from("wallet_transactions").insert({
                  wallet_id: cw.id, direction: "credit",
                  amount_fcfa: meta.coop_fee, category: "commission", status: "completed",
                  description: `Commission coop commande ${pendingTx.related_order_id.slice(0, 8)}`,
                  related_order_id: pendingTx.related_order_id,
                });
              }
            }
          }
        } else if (failure) {
          await supabaseAdmin
            .from("wallet_transactions")
            .update({ status: "failed", metadata: { ...((pendingTx?.metadata ?? {}) as Record<string,unknown>), webhook: data } })
            .eq("provider", "notchpay")
            .eq("provider_ref", reference)
            .neq("status", "completed");
          if (reference.startsWith("ord_") && pendingTx?.related_order_id) {
            await supabaseAdmin.from("orders").update({ status: "cancelled" }).eq("id", pendingTx.related_order_id);
          }
        }

        return Response.json({ ok: true });
      },
    },
  },
});
