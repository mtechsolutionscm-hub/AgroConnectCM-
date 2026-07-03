import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Admin-only manual reconciliation sweep.
 * Same logic as the 5-minute cron, but triggered from the admin dashboard.
 */
export const reconcileNotchpayNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: adminRow } = await context.supabase
      .from("user_roles").select("user_id")
      .eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs");
    const { sweepPendingNotchpay } = await import("@/lib/notchpay.server");
    return await sweepPendingNotchpay(30);
  });
