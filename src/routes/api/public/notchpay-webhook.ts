import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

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
        // Prefer OUR merchant_reference (matches provider_ref like `ord_xxx_ts`)
        // over Notchpay's own reference (`trx.xxx`) which never matches our rows.
        const reference: string | undefined =
          data.merchant_reference || data.trxref || data.reference;
        console.log("[notchpay-webhook]", { event, reference, has_data: !!data });
        if (!reference) return new Response("Missing reference", { status: 400 });

        const { finalizeNotchpayReference } = await import("@/lib/notchpay.server");
        const outcome = await finalizeNotchpayReference(reference, data, event);
        return Response.json({ ok: true, outcome });
      },
    },
  },
});

