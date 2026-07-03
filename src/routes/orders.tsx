import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fcfa, dateShort } from "@/lib/format";
import { Package, CheckCircle2, Truck, Clock, XCircle, MapPin } from "lucide-react";

import { RedirectRoles } from "@/components/redirect-roles";

export const Route = createFileRoute("/orders")({
  head: () => ({ meta: [{ title: "Mes commandes — AgroConnect" }] }),
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><OrdersPage /></RedirectRoles>,
});

const STATUS_STEPS = ["pending", "confirmed", "preparing", "shipped", "delivered"] as const;
const STATUS_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; color: string }> = {
  pending: { label: "En attente", icon: Clock, color: "text-amber-600" },
  confirmed: { label: "Confirmée", icon: CheckCircle2, color: "text-blue-600" },
  preparing: { label: "Préparation", icon: Package, color: "text-blue-600" },
  shipped: { label: "Expédiée", icon: Truck, color: "text-primary" },
  delivered: { label: "Livrée", icon: CheckCircle2, color: "text-green-600" },
  cancelled: { label: "Annulée", icon: XCircle, color: "text-destructive" },
};

function OrdersPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: orders = [] } = useQuery({
    queryKey: ["orders", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("orders")
        .select("*, order_items(id, quantity, unit_price_cfa, title_snapshot)")
        .eq("buyer_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  if (!user) return null;

  return (
    <div className="container-app py-10">
      <h1 className="mb-6 font-display text-3xl font-bold">Mes commandes</h1>
      {orders.length === 0 ? (
        <Card className="p-16 text-center text-muted-foreground">Aucune commande.</Card>
      ) : (
        <div className="grid gap-4">
          {(orders as { id: string; status: string; total_cfa: number; created_at: string; delivery_address: string | null; order_items: { id: string; quantity: number; unit_price_cfa: number; title_snapshot: string }[] }[]).map((o) => {
            const meta = STATUS_META[o.status] ?? STATUS_META.pending;
            const Icon = meta.icon;
            const stepIndex = STATUS_STEPS.indexOf(o.status as typeof STATUS_STEPS[number]);
            return (
              <Card key={o.id} className="p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-bold">Commande #{o.id.slice(0, 8)}</p>
                    <p className="text-sm text-muted-foreground">{dateShort(o.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-xl font-bold text-primary">{fcfa(o.total_cfa)}</p>
                    <Badge variant="outline" className={meta.color}>
                      <Icon className="mr-1 h-3 w-3" /> {meta.label}
                    </Badge>
                  </div>
                </div>

                {o.status !== "cancelled" && (
                  <div className="mb-3 flex items-center gap-1">
                    {STATUS_STEPS.map((s, i) => (
                      <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= stepIndex ? "bg-primary" : "bg-muted"}`} />
                    ))}
                  </div>
                )}

                <ul className="divide-y divide-border text-sm">
                  {o.order_items?.map((it) => (
                    <li key={it.id} className="flex justify-between py-2">
                      <span>{it.title_snapshot} × {it.quantity}</span>
                      <span className="font-semibold">{fcfa(it.quantity * it.unit_price_cfa)}</span>
                    </li>
                  ))}
                </ul>
                {o.delivery_address && (
                  <p className="mt-3 text-xs text-muted-foreground">📍 {o.delivery_address}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link to="/orders/$id" params={{ id: o.id }}>
                      <MapPin className="mr-1 h-3.5 w-3.5" />Suivre la commande
                    </Link>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/" className="text-primary hover:underline">Continuer les achats →</Link>
      </p>
    </div>
  );
}
