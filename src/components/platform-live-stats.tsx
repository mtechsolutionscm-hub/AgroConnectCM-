import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { fcfa } from "@/lib/format";
import { TrendingUp, Wallet, Package, ShoppingBasket } from "lucide-react";

type Stats = {
  listings_active: number;
  sellers: number;
  cooperatives: number;
  orders_total: number;
  orders_24h: number;
  gmv_total: number;
  gmv_24h: number;
  gmv_7d: number;
  commissions_24h: number;
  commissions_7d: number;
  commissions_30d: number;
  commission_pct: number | null;
  generated_at: string;
};

export function usePlatformStats() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["public-platform-stats"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("public_platform_stats");
      if (error) throw error;
      return data as Stats;
    },
    refetchInterval: 20000,
    refetchOnWindowFocus: true,
  });

  // Temps réel : toute nouvelle commande / transaction rafraîchit les compteurs
  useEffect(() => {
    const channel = supabase
      .channel("public-platform-stats")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        qc.invalidateQueries({ queryKey: ["public-platform-stats"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "wallet_transactions" }, () => {
        qc.invalidateQueries({ queryKey: ["public-platform-stats"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);

  return query;
}

function StatCard({
  label, value, hint, icon: Icon,
}: { label: string; value: string; hint: string; icon: typeof Wallet }) {
  return (
    <Card className="flex items-start justify-between gap-2 p-3 md:p-4">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-1 truncate font-display text-lg font-black md:text-2xl">{value}</p>
        <p className="mt-0.5 text-[10px] text-muted-foreground md:text-xs">{hint}</p>
      </div>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary md:h-10 md:w-10">
        <Icon className="h-4 w-4 md:h-5 md:w-5" />
      </span>
    </Card>
  );
}

/** Bandeau de statistiques réelles (données live de la base) affiché sur l'accueil. */
export function PlatformLiveStats({ showCommissions = false }: { showCommissions?: boolean }) {
  const { data, isLoading } = usePlatformStats();

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <Card key={i} className="h-20 animate-pulse bg-muted/50 md:h-24" />)}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
        </span>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Données en temps réel
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ventes 24 h" value={fcfa(Number(data.gmv_24h) || 0)} hint={`${data.orders_24h} commande(s)`} icon={TrendingUp} />
        <StatCard label="Ventes 7 jours" value={fcfa(Number(data.gmv_7d) || 0)} hint={`${data.orders_total} commandes au total`} icon={ShoppingBasket} />
        <StatCard label="Annonces actives" value={String(data.listings_active)} hint={`${data.sellers} vendeur(s)`} icon={Package} />
        {showCommissions ? (
          <StatCard
            label="Commissions 24 h"
            value={fcfa(Number(data.commissions_24h) || 0)}
            hint={`7 j : ${fcfa(Number(data.commissions_7d) || 0)}`}
            icon={Wallet}
          />
        ) : (
          <StatCard
            label="Volume total"
            value={fcfa(Number(data.gmv_total) || 0)}
            hint={`${data.cooperatives} coopérative(s)`}
            icon={Wallet}
          />
        )}
      </div>
    </div>
  );
}
