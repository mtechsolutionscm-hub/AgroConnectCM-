import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MapPin, Store, Star } from "lucide-react";
import { MarketCard, type MarketListing } from "@/components/market-card";

export const Route = createFileRoute("/boutique/$sellerId")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Boutique vendeur — AgroConnect" },
      { name: "description", content: "Tous les produits d'un producteur ou d'une coopérative sur AgroConnect." },
      { property: "og:title", content: "Boutique vendeur — AgroConnect" },
      { property: "og:description", content: "Tous les produits d'un producteur ou d'une coopérative sur AgroConnect." },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Boutique,
});

function Boutique() {
  const { sellerId } = Route.useParams();
  const { data: seller } = useQuery({
    queryKey: ["shop-seller", sellerId],
    queryFn: async () => (await supabase.from("profiles").select("full_name, region, avatar_url, created_at").eq("id", sellerId).maybeSingle()).data,
  });
  const { data: items = [] } = useQuery({
    queryKey: ["shop-items", sellerId],
    queryFn: async () => ((await supabase.from("listings").select("*").eq("seller_id", sellerId).eq("is_active", true)
      .order("created_at", { ascending: false })).data ?? []) as MarketListing[],
  });
  const { data: rating } = useQuery({
    queryKey: ["shop-rating", sellerId, items.length],
    enabled: items.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("reviews").select("rating").in("listing_id", items.map((i) => i.id));
      const r = data ?? [];
      return { n: r.length, avg: r.length ? r.reduce((s, x) => s + x.rating, 0) / r.length : 0 };
    },
  });
  const cats = [...new Set(items.map((i) => i.category))];
  const name = seller?.full_name || "Vendeur AgroConnect";

  return (
    <div>
      <section className="bg-forest text-cream">
        <div className="container-app flex items-center gap-4 py-6">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-cream text-forest">
            {seller?.avatar_url ? <img src={seller.avatar_url} alt="" className="h-full w-full object-cover" /> : <Store className="h-8 w-8" />}
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-black">{name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-cream/80">
              {seller?.region && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{seller.region}</span>}
              {seller?.created_at && <span>Membre depuis {new Date(seller.created_at).getFullYear()}</span>}
              {rating && rating.n > 0 && <span className="flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-current text-gold" />{rating.avg.toFixed(1)} ({rating.n} avis)</span>}
              <span>{items.length} produit(s)</span>
            </div>
          </div>
        </div>
      </section>
      <div className="container-app py-5">
        {cats.length > 0 && <div className="mb-4 flex flex-wrap gap-1.5">{cats.map((c) => <Badge key={c} variant="outline">{c}</Badge>)}</div>}
        {items.length === 0 ? (
          <Card className="p-10 text-center text-muted-foreground">Aucun produit en vente pour le moment. <Link to="/" className="text-primary underline">Retour au marché</Link></Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {items.map((l) => <MarketCard key={l.id} l={l} />)}
          </div>
        )}
      </div>
    </div>
  );
}
