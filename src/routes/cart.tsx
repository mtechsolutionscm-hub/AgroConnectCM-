import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { unitPriceFor } from "@/lib/pricing";
import { minimumOrderError, minimumQuantity } from "@/lib/order-minimum";
import { EcoImage } from "@/components/eco-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fcfa, fmtWeight, pickTierFee } from "@/lib/format";
import { Trash2, ShoppingBasket, Scale, Truck } from "lucide-react";
import { toast } from "sonner";

import { RoleGuard } from "@/components/role-guard";

export const Route = createFileRoute("/cart")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Panier — AgroConnect" }, { name: "description", content: "Vos produits, quantités et minimums de commande AgroConnect." }, { property: "og:title", content: "Panier — AgroConnect" }, { property: "og:description", content: "Vérifiez vos produits avant le paiement." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <RoleGuard allow="buyers"><CartPage /></RoleGuard>,
});

type CartRow = {
  id: string; quantity: number; listing_id: string;
  listings: { id: string; title: string; price_cfa: number; price_tiers?: unknown; min_order_qty?: number; unit: string; image_url: string | null; stock: number; weight_kg: number | null } | null;
};

function CartPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: items = [] } = useQuery({
    queryKey: ["cart", user?.id],
    enabled: !!user,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 15_000,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase.from("cart_items")
        .select("id, quantity, listing_id, listings(id, title, price_cfa, price_tiers, min_order_qty, unit, image_url, stock, weight_kg)")
        .eq("user_id", user.id);
      if (error) throw error;
      return (data ?? []) as unknown as CartRow[];
    },
  });

  const { data: agencies = [] } = useQuery({
    queryKey: ["active-agencies-quote"],
    queryFn: async () => {
      const { data } = await supabase.from("delivery_agencies")
        .select("id, base_fee_fcfa, fee_tiers").eq("is_active", true);
      return (data ?? []) as any[];
    },
  });

  const total = items.reduce((s, i) => s + i.quantity * unitPriceFor(i.listings, i.quantity), 0);
  const totalWeight = items.reduce((s, i) => s + i.quantity * Number(i.listings?.weight_kg ?? 1), 0);
  const deliveryQuote = agencies.length
    ? Math.min(...agencies.map((a) => pickTierFee(a.fee_tiers, totalWeight) ?? Number(a.base_fee_fcfa ?? 0)))
    : 0;
  const MIN_ORDER = 1_000;
  const belowMin = total < MIN_ORDER;
  const quantityError = minimumOrderError(items);
  const missing = Math.max(0, MIN_ORDER - total);

  const setQty = async (id: string, q: number) => {
    if (q <= 0) return remove(id);
    const { error } = await supabase.from("cart_items").update({ quantity: q }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["cart"] });
    qc.invalidateQueries({ queryKey: ["cart-checkout"] });
  };
  const remove = async (id: string) => {
    await supabase.from("cart_items").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cart"] });
  };

  const goCheckout = () => {
    if (!user || items.length === 0) return;
    if (quantityError) { toast.error(quantityError); return; }
    if (belowMin) {
      toast.error(`Montant minimum de commande : ${fcfa(MIN_ORDER)}. Il manque ${fcfa(missing)}.`);
      return;
    }
    nav({ to: "/checkout" });
  };

  if (!user) return null;

  return (
    <div className="container-app py-10">
      <h1 className="mb-6 font-display text-3xl font-bold">Mon panier</h1>
      {items.length === 0 ? (
        <Card className="grid place-items-center gap-3 p-16 text-center">
          <ShoppingBasket className="h-10 w-10 text-muted-foreground" />
          <p className="text-muted-foreground">Votre panier est vide.</p>
          <Button asChild><Link to="/">Découvrir le marché</Link></Button>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_360px]">
          <Card className="p-5">
            <ul className="divide-y divide-border">
              {items.map((i) => {
                const w = Number(i.listings?.weight_kg ?? 1);
                return (
                  <li key={i.id} className="flex gap-3 py-4">
                    <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-accent">
                      {i.listings?.image_url ? <EcoImage src={i.listings.image_url} className="h-full w-full object-cover" alt="" /> : "🌾"}
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">{i.listings?.title ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">
                        {fcfa(unitPriceFor(i.listings, i.quantity))}/{i.listings?.unit} · {fmtWeight(w)}/unité
                      </p>
                      <p className={`text-xs ${i.quantity < minimumQuantity(i.listings?.min_order_qty) ? "text-destructive" : "text-muted-foreground"}`}>Commande minimum : {minimumQuantity(i.listings?.min_order_qty)} {i.listings?.unit}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setQty(i.id, i.quantity - 1)}>−</Button>
                        <span className="w-8 text-center font-semibold">{i.quantity}</span>
                        <Button variant="outline" size="sm" onClick={() => setQty(i.id, i.quantity + 1)}>+</Button>
                        <Button variant="ghost" size="icon" onClick={() => remove(i.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                    <p className="font-display text-lg font-bold">{fcfa(i.quantity * unitPriceFor(i.listings, i.quantity))}</p>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card className="h-fit p-5">
            <h2 className="font-display text-lg font-bold">Récapitulatif</h2>
            <div className="mt-3 flex justify-between border-b pb-3">
              <span>Sous-total</span><span className="font-bold">{fcfa(total)}</span>
            </div>
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="flex items-center gap-1 text-muted-foreground"><Scale className="h-3.5 w-3.5" />Poids total</span>
              <span className="font-semibold">{fmtWeight(totalWeight)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-sm">
              <span className="flex items-center gap-1 text-muted-foreground"><Truck className="h-3.5 w-3.5" />Livraison estimée</span>
              <span className="font-semibold">{deliveryQuote ? fcfa(deliveryQuote) : "—"}</span>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Montant min. de commande</span>
              <span className="font-semibold">{fcfa(MIN_ORDER)}</span>
            </div>
            {belowMin ? (
              <p className="mt-2 rounded-md bg-amber-500/10 p-2 text-xs text-amber-800">
                Il manque {fcfa(missing)} pour atteindre le minimum de commande.
              </p>
            ) : (
              <p className="mt-2 rounded-md bg-emerald-500/10 p-2 text-xs text-emerald-800">
                Montant minimum atteint. Vous pouvez passer au paiement.
              </p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              L'adresse et le mode de paiement se règlent à l'étape suivante.
              Le premier transporteur disponible prendra en charge votre livraison.
            </p>
            {quantityError && <p role="alert" className="mt-3 text-sm text-destructive">{quantityError}</p>}
            <Button className="mt-4 w-full" size="lg" onClick={goCheckout} disabled={belowMin || !!quantityError}>
              Passer au paiement
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}

