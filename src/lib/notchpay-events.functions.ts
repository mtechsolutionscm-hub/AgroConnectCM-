import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Returns the NotchPay event history (initialize → trx_ref → webhook → finalize)
 * for a specific order. Accessible to the buyer of the order, the seller, the
 * assigned delivery agent, cooperative members of the order, and any admin.
 */
export const listOrderNotchpayEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { order_id: string }) => z.object({ order_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // is_order_party is a SECURITY DEFINER helper already used across the app.
    const { data: allowed } = await context.supabase
      .rpc("is_order_party", { _user: context.userId, _order: data.order_id });
    if (!allowed) throw new Error("Accès refusé");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Collect every reference tied to this order (there can be multiple retry attempts).
    const { data: txs } = await supabaseAdmin
      .from("wallet_transactions")
      .select("provider_ref")
      .eq("related_order_id", data.order_id)
      .eq("provider", "notchpay");
    const refs = Array.from(new Set((txs ?? []).map((t: any) => t.provider_ref).filter(Boolean)));
    if (refs.length === 0) return [];

    const { data: events } = await supabaseAdmin
      .from("notchpay_events")
      .select("id, reference, event, source, http_status, latency_ms, message, payload, created_at")
      .in("reference", refs)
      .order("created_at", { ascending: false })
      .limit(200);
    return events ?? [];
  });
