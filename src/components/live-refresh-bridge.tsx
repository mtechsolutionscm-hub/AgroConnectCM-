import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

/**
 * Rafraîchit automatiquement tous les tableaux de bord (utilisateur, coopérative,
 * transporteur, institution, admin) dès qu'une donnée change côté base ou
 * lorsque l'onglet redevient actif.
 */
const WATCHED_TABLES = [
  "listings", "orders", "order_events", "wallet_transactions", "wallets",
  "climate_alerts", "institutions", "institution_members", "cooperatives",
  "cooperative_members", "cooperative_applications", "training_modules",
  "jobs", "market_prices", "notifications", "user_roles", "focal_points",
];

export function LiveRefreshBridge() {
  const qc = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | null = null;
    const invalidate = () => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = null;
        void qc.invalidateQueries();
        void router.invalidate();
      }, 400);
    };

    const channel = supabase.channel("live-refresh-bridge");
    for (const table of WATCHED_TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, invalidate);
    }
    channel.subscribe();

    const onFocus = () => invalidate();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      if (pending) clearTimeout(pending);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [qc, router]);

  return null;
}
