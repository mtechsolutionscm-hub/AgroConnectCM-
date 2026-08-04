import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@tanstack/react-router";
import { fcfa } from "@/lib/format";
import {
  Package, AlertTriangle, UserCog, Truck, Wallet, Users, TrendingUp,
} from "lucide-react";

function KpiCard({
  label, value, hint, icon: Icon, tone = "primary", to,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: typeof Package;
  tone?: "primary" | "amber" | "rose" | "emerald" | "sky";
  to?: string;
}) {
  const toneMap: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    amber: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    rose: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
    emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    sky: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  };
  const inner = (
    <Card className="flex items-start justify-between gap-3 p-4 transition-shadow hover:shadow-md">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-1 truncate font-display text-2xl font-black">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${toneMap[tone]}`}>
        <Icon className="h-5 w-5" />
      </span>
    </Card>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}

export function AdminOverview({
  agenciesPending, disputesOpen, roleRequestsPending, ordersActive, usersTotal,
  onGoto,
}: {
  agenciesPending: number;
  disputesOpen: number;
  roleRequestsPending: number;
  ordersActive: number;
  usersTotal: number;
  onGoto: (tab: string) => void;
}) {
  // Platform revenue via wallet transactions (commissions)
  const { data: revenue } = useQuery({
    queryKey: ["admin-overview-revenue"],
    queryFn: async () => {
      const since = new Date(); since.setDate(since.getDate() - 30);
      const { data } = await supabase
        .from("wallet_transactions")
        .select("amount_fcfa, created_at, category, direction, status")
        .eq("category", "commission")
        .gte("created_at", since.toISOString())
        .limit(2000);
      const rows = (data ?? []) as { amount_fcfa: number; created_at: string; direction: string; status: string }[];
      const day = new Date(); day.setHours(0, 0, 0, 0);
      const week = new Date(); week.setDate(week.getDate() - 7);
      let today = 0, w = 0, m = 0;
      const daily = new Map<string, number>();
      for (const r of rows) {
        if (r.status !== "completed") continue;
        const amt = Number(r.amount_fcfa) || 0;
        const t = new Date(r.created_at);
        m += amt;
        if (t >= week) w += amt;
        if (t >= day) today += amt;
        const key = t.toISOString().slice(0, 10);
        daily.set(key, (daily.get(key) ?? 0) + amt);
      }
      // last 14 days sparkline
      const spark: number[] = [];
      const base = new Date(); base.setHours(0, 0, 0, 0);
      for (let i = 13; i >= 0; i--) {
        const d = new Date(base); d.setDate(d.getDate() - i);
        spark.push(daily.get(d.toISOString().slice(0, 10)) ?? 0);
      }
      return { today, week: w, month: m, spark };
    },
    refetchInterval: 20000,
  });

  const max = Math.max(1, ...(revenue?.spark ?? [1]));

  return (
    <div className="space-y-5">
      {/* Revenue row */}
      <div>
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Revenus plateforme</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard label="24 h" value={fcfa(revenue?.today ?? 0)} hint="Commissions du jour" icon={Wallet} tone="emerald" />
          <KpiCard label="7 jours" value={fcfa(revenue?.week ?? 0)} hint="Semaine glissante" icon={Wallet} tone="emerald" />
          <KpiCard label="30 jours" value={fcfa(revenue?.month ?? 0)} hint="Mois glissant" icon={TrendingUp} tone="primary" />
        </div>
      </div>

      {/* Operations row */}
      <div>
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Opérations</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard label="Commandes actives" value={ordersActive} hint="En cours" icon={Package} tone="sky" />
          <KpiCard label="Litiges" value={disputesOpen} hint="À arbitrer" icon={AlertTriangle} tone="rose" />
          <KpiCard label="Agences" value={agenciesPending} hint="En attente" icon={Truck} tone="amber" />
          <KpiCard label="Demandes rôle" value={roleRequestsPending} hint="À valider" icon={UserCog} tone="amber" />
          <KpiCard label="Utilisateurs" value={usersTotal} hint="Comptes créés" icon={Users} tone="primary" />
        </div>
      </div>

      {/* Sparkline */}
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Commissions plateforme</p>
            <p className="font-display text-base font-bold">14 derniers jours</p>
          </div>
          <Badge variant="secondary">Total {fcfa((revenue?.spark ?? []).reduce((a, b) => a + b, 0))}</Badge>
        </div>
        <svg viewBox="0 0 280 60" className="h-14 w-full">
          {(revenue?.spark ?? Array(14).fill(0)).map((v, i, arr) => {
            const x = (i / (arr.length - 1)) * 280;
            const y = 55 - (v / max) * 50;
            const nextV = arr[i + 1];
            if (nextV === undefined) return null;
            const x2 = ((i + 1) / (arr.length - 1)) * 280;
            const y2 = 55 - (nextV / max) * 50;
            return <line key={i} x1={x} y1={y} x2={x2} y2={y2} stroke="hsl(var(--primary, 142 76% 36%))" strokeWidth="2" strokeLinecap="round" />;
          })}
          {(revenue?.spark ?? Array(14).fill(0)).map((v, i, arr) => (
            <circle key={`c${i}`} cx={(i / (arr.length - 1)) * 280} cy={55 - (v / max) * 50} r="1.8" fill="hsl(var(--primary, 142 76% 36%))" />
          ))}
        </svg>
      </Card>

      {/* Action queue */}
      {(agenciesPending + disputesOpen + roleRequestsPending > 0) && (
        <Card className="border-amber-400/60 bg-amber-50/40 p-5 dark:bg-amber-900/10">
          <p className="mb-3 flex items-center gap-2 font-display text-base font-bold text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-5 w-5" />
            À traiter maintenant
          </p>
          <ul className="space-y-2 text-sm">
            {disputesOpen > 0 && (
              <li className="flex items-center justify-between gap-2">
                <span><strong>{disputesOpen}</strong> litige(s) à arbitrer</span>
                <button className="text-primary hover:underline" onClick={() => onGoto("disputes")}>Ouvrir →</button>
              </li>
            )}
            {agenciesPending > 0 && (
              <li className="flex items-center justify-between gap-2">
                <span><strong>{agenciesPending}</strong> agence(s) à approuver</span>
                <button className="text-primary hover:underline" onClick={() => onGoto("agencies")}>Ouvrir →</button>
              </li>
            )}
            {roleRequestsPending > 0 && (
              <li className="flex items-center justify-between gap-2">
                <span><strong>{roleRequestsPending}</strong> demande(s) de rôle</span>
                <button className="text-primary hover:underline" onClick={() => onGoto("role-requests")}>Ouvrir →</button>
              </li>
            )}
          </ul>
        </Card>
      )}
    </div>
  );
}
