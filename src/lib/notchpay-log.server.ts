// Server-only helper — DO NOT import from route/component modules directly.
// Detailed NotchPay event log. Non-blocking; failures are swallowed so a
// logging outage never breaks a payment flow.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type NotchpaySource =
  | "checkout_order"
  | "checkout_cod"
  | "wallet_topup"
  | "webhook"
  | "reconcile"
  | "finalize";

export async function logNotchpayEvent(input: {
  reference: string;
  event: string;
  source: NotchpaySource;
  http_status?: number;
  latency_ms?: number;
  message?: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  try {
    await supabaseAdmin.from("notchpay_events").insert({
      reference: input.reference,
      event: input.event,
      source: input.source,
      http_status: input.http_status ?? null,
      latency_ms: input.latency_ms ?? null,
      message: input.message ?? null,
      payload: (input.payload ?? {}) as any,
    });
  } catch {
    // never throw from the logger
  }
}
