import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Truck, Radio, Package } from "lucide-react";
import { fcfa, dateShort } from "@/lib/format";

/**
 * Live orders widget for admin & transporter profiles.
 * - Admin: sees every active order platform-wide.
 * - Transporter: sees orders assigned to their agency + unclaimed queue.
 * Auto-refreshes every 10s AND subscribes to realtime order updates.
 */
export function OrdersLiveWidget() {
  const { user, roles } = useAuth();
  const qc = useQueryClient();
  const isAdmin = roles.includes("admin");
  const isTransporter = roles.includes("transporter");
  const active = !!user && (isAdmin || isTransporter);

  // Fetch agency for transporter
  const { data: agency } = useQuery({
    queryKey: ["profile-widget-agency", user?.id],
    enabled: active && isTransporter,
    queryFn: async () => {
      const { data } = await supabase.from("delivery_agencies")
        .select("id,name,is_active").eq("owner_id", user!.id).maybeSingle();
      return data;
    },
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["profile-widget-orders", user?.id, isAdmin, agency?.id],
    enabled: active,
    refetchInterval: 10000,
    queryFn: async () => {
      let q = supabase.from("orders")
        .select("id,created_at,status,total_cfa,delivery_fee_fcfa,total_weight_kg,payment_method,delivery_agency_id,delivery_address")
        .in("status", ["paid", "shipped", "delivered_by_agent"])
        .order("created_at", { ascending: false })
        .limit(6);
      if (!isAdmin && agency) {
        // Show assigned OR unclaimed — pickup orders never need a transporter.
        q = q.eq("fulfillment_mode", "delivery")
             .or(`delivery_agency_id.eq.${agency.id},delivery_agency_id.is.null`);
      }
      const { data } = await q;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!active) return;
    const ch = supabase.channel("profile-orders-live")
      .on("postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => qc.invalidateQueries({ queryKey: ["profile-widget-orders"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [active, qc]);

  if (!active) return null;

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <Radio className="h-5 w-5 animate-pulse text-emerald-600" />
            Commandes en direct
          </h2>
          <p className="text-xs text-muted-foreground">
            {isAdmin ? "Toutes les commandes actives de la plateforme."
              : agency ? `Assignées à ${agency.name} + file libre.`
              : "Créez votre agence pour recevoir des livraisons."}
          </p>
        </div>
        <Link to={isAdmin ? "/admin" : "/deliveries"} className="text-xs font-semibold text-primary hover:underline">
          Voir tout →
        </Link>
      </div>

      {orders.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Aucune commande active pour le moment.
        </p>
      ) : (
        <ul className="divide-y">
          {orders.map((o: any) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  <Link to="/orders/$id" params={{ id: o.id }} className="hover:underline">
                    #{o.id.slice(0, 8)}
                  </Link>
                  {" "}
                  <Badge variant="outline" className="ml-1 text-[10px]">{o.status}</Badge>
                  {!o.delivery_agency_id && (
                    <Badge className="ml-1 bg-amber-500/15 text-[10px] text-amber-700">Libre</Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {dateShort(o.created_at)} · {o.delivery_address || "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground flex items-center gap-1 justify-end">
                  <Package className="h-3 w-3" />
                  {Number(o.total_weight_kg ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg
                </p>
                <p className="font-display text-sm font-bold text-primary flex items-center gap-1 justify-end">
                  <Truck className="h-3 w-3" />
                  {fcfa(o.delivery_fee_fcfa || 0)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
