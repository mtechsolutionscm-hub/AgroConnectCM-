import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { fcfa, dateShort } from "@/lib/format";
import { MapPin, Star, ShoppingBasket } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/listings/$id")({
  component: ListingDetail,
});

function ListingDetail() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const { data: l } = useQuery({
    queryKey: ["listing", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("listings").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews", id],
    queryFn: async () => {
      const { data } = await supabase.from("reviews").select("*").eq("listing_id", id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const avg = reviews.length ? reviews.reduce((s: number, r: { rating: number }) => s + r.rating, 0) / reviews.length : 0;

  const addToCart = async () => {
    if (!user) return toast.info("Connectez-vous pour commander");
    const { data: existing } = await supabase.from("cart_items").select("id,quantity")
      .eq("user_id", user.id).eq("listing_id", id).maybeSingle();
    if (existing) {
      await supabase.from("cart_items").update({ quantity: existing.quantity + 1 }).eq("id", existing.id);
    } else {
      await supabase.from("cart_items").insert({ user_id: user.id, listing_id: id, quantity: 1 });
    }
    toast.success("Ajouté au panier");
  };

  const submitReview = async () => {
    if (!user) return toast.info("Connectez-vous pour laisser un avis");
    const { error } = await supabase.from("reviews").upsert({ listing_id: id, user_id: user.id, rating, comment });
    if (error) return toast.error(error.message);
    toast.success("Merci pour votre avis !");
    setComment("");
    qc.invalidateQueries({ queryKey: ["reviews", id] });
  };

  if (!l) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  return (
    <div className="container-app py-10">
      <Link to="/" className="text-sm text-muted-foreground hover:text-primary">← Retour au marché</Link>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div className="aspect-square overflow-hidden rounded-2xl bg-accent">
          {l.image_url ? (
            <img src={l.image_url} alt={l.title} className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center bg-gradient-to-br from-leaf/20 to-primary/20 text-8xl">🌾</div>
          )}
        </div>
        <div>
          <Badge variant="outline" className="border-primary/30 text-primary">{l.category}</Badge>
          <h1 className="mt-2 font-display text-3xl font-black">{l.title}</h1>
          {l.region && (
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4" /> {l.region}
            </p>
          )}
          <div className="mt-4 flex items-center gap-1 text-gold">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} className={`h-4 w-4 ${i < Math.round(avg) ? "fill-current" : ""}`} />
            ))}
            <span className="ml-1 text-sm text-muted-foreground">({reviews.length})</span>
          </div>
          <p className="mt-4 font-display text-4xl font-black text-primary">{fcfa(l.price_cfa)} <span className="text-lg text-muted-foreground">/ {l.unit}</span></p>
          <p className="mt-2 text-sm text-muted-foreground">{l.stock} unités disponibles</p>
          <p className="mt-4 whitespace-pre-line text-foreground/80">{l.description ?? "Pas de description."}</p>
          <Button size="lg" className="mt-6" onClick={addToCart} disabled={l.stock === 0}>
            <ShoppingBasket className="mr-2 h-4 w-4" /> Ajouter au panier
          </Button>
        </div>
      </div>

      <Card className="mt-8 p-6">
        <h2 className="font-display text-2xl font-bold">Avis clients</h2>
        {user && (
          <div className="mt-4 rounded-lg border border-border p-4">
            <p className="mb-2 text-sm font-semibold">Laisser un avis</p>
            <div className="mb-2 flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setRating(n)}>
                  <Star className={`h-6 w-6 text-gold ${n <= rating ? "fill-current" : ""}`} />
                </button>
              ))}
            </div>
            <Textarea placeholder="Votre commentaire" value={comment} onChange={(e) => setComment(e.target.value)} />
            <Button className="mt-2" onClick={submitReview}>Publier</Button>
          </div>
        )}
        {reviews.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Aucun avis pour l'instant.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {(reviews as { id: string; rating: number; comment: string | null; created_at: string; user_id: string }[]).map((r) => (
              <li key={r.id} className="rounded-lg bg-muted/40 p-3">
                <div className="flex items-center gap-2">
                  <div className="flex text-gold">
                    {Array.from({ length: 5 }).map((_, i) => <Star key={i} className={`h-3 w-3 ${i < r.rating ? "fill-current" : ""}`} />)}
                  </div>
                  <span className="text-xs text-muted-foreground">{dateShort(r.created_at)}</span>
                </div>
                {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
