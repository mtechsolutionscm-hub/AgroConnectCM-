import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fcfa, dateShort } from "@/lib/format";
import {
  Wallet, Package, Truck, Star, RotateCcw,
  ShoppingBasket, Users, MapPinned, Headphones,
  ChevronRight, Settings, Printer, Download, Share2,
} from "lucide-react";
import { toast } from "sonner";
import { RedirectRoles } from "@/components/redirect-roles";
import { LiveDeliveryMap } from "@/components/live-delivery-map";

export const Route = createFileRoute("/orders/")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Mes commandes — AgroConnect" }] }),
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><OrdersPage /></RedirectRoles>,
});

type Order = {
  id: string; status: string; total_cfa: number; created_at: string;
  delivery_address: string | null;
  payment_method: string | null;
  order_items: { id: string; quantity: number; unit_price_cfa: number; title_snapshot: string }[];
};

// Group order statuses into the 5 pinduoduo-style tabs
const TAB_MAP: Record<string, "pay"|"prep"|"ship"|"review"> = {
  pending_payment: "pay",
  pending: "pay",
  paid: "prep",
  confirmed: "prep",
  preparing: "prep",
  shipped: "ship",
  delivered_by_agent: "ship",
  delivered_confirmed: "review",
  settled: "review",
};

const STATUS_META: Record<string, { label: string; className: string }> = {
  pending_payment: { label: "À payer", className: "bg-amber-500/15 text-amber-700 border-amber-500/30" },
  pending: { label: "En attente", className: "bg-amber-500/15 text-amber-700 border-amber-500/30" },
  paid: { label: "Payée", className: "bg-blue-500/15 text-blue-700 border-blue-500/30" },
  preparing: { label: "Emballage", className: "bg-blue-500/15 text-blue-700 border-blue-500/30" },
  shipped: { label: "En route", className: "bg-leaf/20 text-forest border-leaf/40" },
  delivered_by_agent: { label: "Livrée", className: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
  delivered_confirmed: { label: "Reçue", className: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
  settled: { label: "Réglée", className: "bg-emerald-600/20 text-emerald-800 border-emerald-600/40" },
  cancelled: { label: "Annulée", className: "bg-red-500/15 text-red-700 border-red-500/30" },
  refunded: { label: "Remboursée", className: "bg-red-500/15 text-red-700 border-red-500/30" },
};

// COD orders are marked "paid" internally so the delivery agency can see them
// and prepare the package, but for the buyer the money is not yet paid —
// display "Paiement à la livraison" until delivery is signed.
function statusMetaFor(o: { status: string; payment_method?: string | null }) {
  if (o.payment_method === "cod" && (o.status === "paid" || o.status === "preparing" || o.status === "shipped")) {
    return { label: "Paiement à la livraison", className: "bg-amber-500/15 text-amber-700 border-amber-500/30" };
  }
  return STATUS_META[o.status] ?? { label: o.status, className: "" };
}

function OrdersPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("profiles")
        .select("full_name, avatar_url, phone").eq("id", user!.id).maybeSingle();
      return data;
    },
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["orders", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("orders")
        .select("id,status,payment_method,total_cfa,created_at,delivery_address, order_items(id, quantity, unit_price_cfa, title_snapshot)")
        .eq("buyer_id", user!.id).order("created_at", { ascending: false });
      return (data ?? []) as Order[];
    },
  });

  // Realtime : dès qu'une commande de l'utilisateur change de statut,
  // la liste et les compteurs d'onglets se mettent à jour instantanément.
  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel(`orders-live-${user.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `buyer_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["orders", user.id] }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, qc]);


  const counts = useMemo(() => {
    const c = { pay: 0, prep: 0, ship: 0, review: 0 };
    for (const o of orders) {
      const t = TAB_MAP[o.status];
      if (t) c[t]++;
    }
    return c;
  }, [orders]);

  if (!user) return null;

  const displayName = profile?.full_name ?? user.email?.split("@")[0] ?? "Client";
  const initials = displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen bg-cream/50 pb-24">
      {/* Header profil */}
      <header className="bg-gradient-to-b from-forest to-forest/90 pb-16 pt-6 text-cream">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-gold/60 bg-cream/10 font-display text-lg font-black text-cream">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full rounded-full object-cover" />
              ) : initials}
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold">{displayName}</p>
              <p className="truncate text-xs text-cream/70">{profile?.phone ?? user.email}</p>
            </div>
          </div>
          <Button asChild size="sm" variant="ghost" className="shrink-0 rounded-full bg-cream/10 text-cream hover:bg-cream/20">
            <Link to="/profil"><Settings className="mr-1 h-4 w-4" />Profil</Link>
          </Button>
        </div>
      </header>

      {/* Card étapes de commande — chevauche le header */}
      <div className="mx-auto -mt-12 max-w-4xl px-4">
        <Card className="p-4 shadow-lift">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide">Mes commandes</h2>
            <span className="flex items-center text-xs font-semibold text-primary">
              Tout voir <ChevronRight className="h-3 w-3" />
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            <StepTab icon={Wallet}   label="À payer"    count={counts.pay}    tint="text-amber-600" />
            <StepTab icon={Package}  label="Emballage"  count={counts.prep}   tint="text-blue-600" />
            <StepTab icon={Truck}    label="Expédiée"   count={counts.ship}   tint="text-forest" active />
            <StepTab icon={Star}     label="À noter"    count={counts.review} tint="text-gold" />
            <StepTab icon={RotateCcw} label="Retours"   count={0}             tint="text-muted-foreground" />
          </div>
        </Card>

        {/* Quick actions colorées */}
        <div className="mt-3 grid grid-cols-4 gap-2">
          <QuickAction to="/cart"          icon={ShoppingBasket} label="Panier"    color="bg-gold/15 text-gold" />
          <QuickAction to="/cooperatives"  icon={Users}          label="Coops"     color="bg-leaf/20 text-forest" />
          <QuickAction to="/deliveries"    icon={MapPinned}      label="Livraisons" color="bg-blue-500/15 text-blue-700" />
          <QuickAction to="/support"       icon={Headphones}     label="Support"   color="bg-red-500/10 text-red-700" />
        </div>
      </div>

      {/* Suivi en direct des livraisons actives */}
      {(() => {
        const active = orders.filter((o) => ["paid", "preparing", "shipped", "delivered_by_agent"].includes(o.status));
        if (active.length === 0) return null;
        return (
          <section className="mx-auto mt-5 max-w-4xl px-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Suivi en direct 🛰️</h3>
              <span className="text-xs text-muted-foreground">{active.length} en cours</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {active.slice(0, 4).map((o) => (
                <div key={o.id} className="space-y-2">
                  <LiveDeliveryMap orderId={o.id} height="h-44" compact />
                  <Link
                    to="/orders/$id"
                    params={{ id: o.id }}
                    className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-xs font-medium hover:bg-accent"
                  >
                    <span className="truncate">#{o.id.slice(0, 8)} · {statusMetaFor(o).label}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-primary" />
                  </Link>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Liste des commandes */}
      <section className="mx-auto mt-5 max-w-4xl px-4">
        <h3 className="mb-3 font-display text-base font-bold">Commandes récentes</h3>
        {orders.length === 0 ? (
          <Card className="grid place-items-center gap-3 p-10 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Package className="h-7 w-7" />
            </div>
            <div>
              <p className="font-display text-lg font-semibold">Aucune commande</p>
              <p className="text-sm text-muted-foreground">Découvrez le marché et passez votre première commande.</p>
            </div>
            <Button asChild><Link to="/">Aller au marché</Link></Button>
          </Card>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => {
              const meta = statusMetaFor(o);
              const firstItem = o.order_items?.[0];
              const otherCount = Math.max(0, (o.order_items?.length ?? 0) - 1);
              return (
                <Card key={o.id} className="overflow-hidden p-0 transition-shadow hover:shadow-lift">
                  <Link to="/orders/$id" params={{ id: o.id }} className="block">
                    <div className="flex items-center justify-between border-b px-4 py-2.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        #{o.id.slice(0, 8)} · {dateShort(o.created_at)}
                      </p>
                      <Badge variant="outline" className={meta.className}>{meta.label}</Badge>
                    </div>
                    <div className="flex gap-3 p-4">
                      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-accent text-2xl">
                        📦
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold">
                          {firstItem?.title_snapshot ?? "Commande"}
                          {otherCount > 0 && <span className="text-muted-foreground"> + {otherCount} autre{otherCount > 1 ? "s" : ""}</span>}
                        </p>
                        {o.delivery_address && (
                          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">📍 {o.delivery_address}</p>
                        )}
                        <div className="mt-2 flex items-center justify-between">
                          <p className="font-display text-base font-black text-primary">{fcfa(o.total_cfa)}</p>
                          <span className="flex items-center gap-1 text-xs font-semibold text-primary">
                            Suivre <ChevronRight className="h-3 w-3" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                  {["paid","preparing","shipped","delivered_by_agent","delivered_confirmed","settled"].includes(o.status) && (
                    <div className="grid grid-cols-3 divide-x border-t bg-accent/30 text-xs font-semibold text-primary">
                      <Link
                        to="/orders/$id/ticket"
                        params={{ id: o.id }}
                        className="flex items-center justify-center gap-1 px-2 py-2 hover:bg-accent/60"
                      >
                        <Printer className="h-3.5 w-3.5" />Reçu
                      </Link>
                      <Link
                        to="/orders/$id/ticket"
                        params={{ id: o.id }}
                        hash="download"
                        className="flex items-center justify-center gap-1 px-2 py-2 hover:bg-accent/60"
                      >
                        <Download className="h-3.5 w-3.5" />PDF
                      </Link>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.preventDefault();
                          const url = `${window.location.origin}/orders/${o.id}/ticket`;
                          const data = {
                            title: `Reçu commande #${o.id.slice(0, 8).toUpperCase()}`,
                            text: "Voici le reçu de ma commande AgroConnect.",
                            url,
                          };
                          try {
                            if ((navigator as any).share) await (navigator as any).share(data);
                            else { await navigator.clipboard.writeText(url); toast.success("Lien copié"); }
                          } catch (err: any) {
                            if (err?.name !== "AbortError") toast.error("Partage impossible");
                          }
                        }}
                        className="flex items-center justify-center gap-1 px-2 py-2 hover:bg-accent/60"
                      >
                        <Share2 className="h-3.5 w-3.5" />Partager
                      </button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
        <p className="mt-6 text-center text-sm">
          <Link to="/" className="text-primary hover:underline">Continuer les achats →</Link>
        </p>
      </section>
    </div>
  );
}

function StepTab({
  icon: Icon, label, count, tint, active,
}: { icon: React.ComponentType<{ className?: string }>; label: string; count: number; tint: string; active?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1 py-1">
      <div className="relative">
        <div className={`grid h-10 w-10 place-items-center rounded-2xl ${active ? "bg-forest text-cream shadow-lift" : "bg-muted"} ${!active ? tint : ""}`}>
          <Icon className="h-5 w-5" />
        </div>
        {count > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-[16px] place-items-center rounded-full border-2 border-background bg-red-500 px-1 text-[9px] font-bold text-white">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </div>
      <span className={`text-[10px] font-semibold ${active ? "text-forest" : "text-muted-foreground"}`}>{label}</span>
    </div>
  );
}

function QuickAction({
  to, icon: Icon, label, color,
}: { to: string; icon: React.ComponentType<{ className?: string }>; label: string; color: string }) {
  return (
    <Link to={to as "/cart"} className="group">
      <Card className="flex flex-col items-center gap-1.5 p-3 transition-all group-hover:-translate-y-0.5 group-hover:shadow-lift">
        <div className={`grid h-10 w-10 place-items-center rounded-2xl ${color}`}>
          <Icon className="h-5 w-5" />
        </div>
        <span className="text-[11px] font-semibold">{label}</span>
      </Card>
    </Link>
  );
}

