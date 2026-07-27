import "@tanstack/start-client-core/dist/esm/serverRoute.js";
import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

export const Route = createFileRoute("/api/public/notchpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const receivedAt = Date.now();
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
        const reference: string | undefined =
          data.merchant_reference || data.trxref || data.reference;
        console.log("[notchpay-webhook]", { event, reference, has_data: !!data });

        const { logNotchpayEvent } = await import("@/lib/notchpay-log.server");
        await logNotchpayEvent({
          reference: reference ?? "(missing)",
          event: event || "webhook.received",
          source: "webhook",
          message: `Webhook reçu (${event || "sans event"})`,
          payload: { data, notch_reference: data?.reference, trx_ref: data?.trxref },
        });

        if (!reference) return new Response("Missing reference", { status: 400 });

        const { finalizeNotchpayReference } = await import("@/lib/notchpay.server");
        const startedAt = Date.now();
        const outcome = await finalizeNotchpayReference(reference, data, event);
        await logNotchpayEvent({
          reference,
          event: `finalize.${outcome}`,
          source: "finalize",
          latency_ms: Date.now() - startedAt,
          message: `Finalisation → ${outcome} (webhook total ${Date.now() - receivedAt} ms)`,
          payload: { outcome, event },
        });
        return Response.json({ ok: true, outcome });
      },
    },
  },
});


