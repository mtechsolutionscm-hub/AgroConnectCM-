import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Admin-only manual reconciliation sweep.
 * Same logic as the 5-minute cron, but triggered from the admin dashboard.
 */
export const reconcileNotchpayNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Réservé aux administrateurs");
    const { sweepPendingNotchpay } = await import("@/lib/notchpay.server");
    return await sweepPendingNotchpay(30);
  });
