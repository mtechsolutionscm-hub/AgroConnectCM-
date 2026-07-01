import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fcfa } from "@/lib/format";
import { Trash2, ShoppingBasket } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/cart")({
  head: () => ({ meta: [{ title: "Panier — AgroConnect" }] }),
  component: CartPage,
});

type CartRow = {
  id: string; quantity: number; listing_id: string;
  listings: { id: string; title: string; price_cfa: number; unit: string; image_url: string | null; stock: number } | null;
};

function CartPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: items = [] } = useQuery({
    queryKey: ["cart", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("cart_items")
        .select("id, quantity, listing_id, listings(id, title, price_cfa, unit, image_url, stock)")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []) as unknown as CartRow[];
    },
  });

  const total = items.reduce((s, i) => s + i.quantity * (i.listings?.price_cfa ?? 0), 0);

  const setQty = async (id: string, q: number) => {
    if (q <= 0) return remove(id);
    await supabase.from("cart_items").update({ quantity: q }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["cart"] });
  };
  const remove = async (id: string) => {
    await supabase.from("cart_items").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cart"] });
  };

  const checkout = async () => {
    if (!user || items.length === 0) return;
    const { data: order, error } = await supabase.from("orders")
      .insert({ buyer_id: user.id, total_cfa: total, delivery_address: address, notes, status: "pending" })
      .select("id").single();
    if (error || !order) return toast.error(error?.message ?? "Erreur");
    const rows = items.filter((i) => i.listings).map((i) => ({
      order_id: order.id, listing_id: i.listing_id, quantity: i.quantity,
      unit_price_cfa: i.listings!.price_cfa, title_snapshot: i.listings!.title,
    }));
    const { error: e2 } = await supabase.from("order_items").insert(rows);
    if (e2) return toast.error(e2.message);
    await supabase.from("cart_items").delete().eq("user_id", user.id);
    toast.success("Commande confirmée !");
    nav({ to: "/orders" });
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
              {items.map((i) => (
                <li key={i.id} className="flex gap-3 py-4">
                  <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-accent">
                    {i.listings?.image_url ? <img src={i.listings.image_url} className="h-full w-full object-cover" alt="" /> : "🌾"}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">{i.listings?.title ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">{fcfa(i.listings?.price_cfa ?? 0)}/{i.listings?.unit}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setQty(i.id, i.quantity - 1)}>−</Button>
                      <span className="w-8 text-center font-semibold">{i.quantity}</span>
                      <Button variant="outline" size="sm" onClick={() => setQty(i.id, i.quantity + 1)}>+</Button>
                      <Button variant="ghost" size="icon" onClick={() => remove(i.id)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  <p className="font-display text-lg font-bold">{fcfa(i.quantity * (i.listings?.price_cfa ?? 0))}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="h-fit p-5">
            <h2 className="font-display text-lg font-bold">Récapitulatif</h2>
            <div className="mt-3 flex justify-between border-b pb-3">
              <span>Sous-total</span><span className="font-bold">{fcfa(total)}</span>
            </div>
            <div className="mt-3 space-y-3">
              <Input placeholder="Adresse de livraison" value={address} onChange={(e) => setAddress(e.target.value)} />
              <Textarea placeholder="Notes (optionnel)" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <Button className="mt-4 w-full" size="lg" onClick={checkout}>Passer la commande</Button>
          </Card>
        </div>
      )}
    </div>
  );
}
