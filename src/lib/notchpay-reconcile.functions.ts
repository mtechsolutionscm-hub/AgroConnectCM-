import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Per-order reconciliation callable by the buyer, seller, delivery agent,
 * cooperative members or admins. Reconciles wallet_transactions ↔ provider_ref
 * ↔ payment status against NotchPay live API — handles late webhooks and
 * initialize failures.
 */
export const reconcileOrderPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { order_id: string }) => z.object({ order_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase
      .rpc("is_order_party", { _user: context.userId, _order: data.order_id });
    if (!allowed) throw new Error("Accès refusé");

    const { reconcileOrder } = await import("@/lib/notchpay.server");
    return await reconcileOrder(data.order_id);
  });
