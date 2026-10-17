import { createFileRoute, Link } from "@tanstack/react-router";
import { EcoImage } from "@/components/eco-image";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CATEGORIES, fcfa } from "@/lib/format";
import { Search, ShoppingBasket, MapPin, Leaf } from "lucide-react";
import { toast } from "sonner";
import { pickPrimaryImage } from "@/components/product-carousel";
import { PlatformLiveStats } from "@/components/platform-live-stats";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({ meta: [{ title: "AgroConnect — Marché agricole équitable" }] }),
  component: Marketplace,
});

type Listing = {
  id: string; title: string; description: string | null;
  category: string; unit: string; price_cfa: number; stock: number;
  region: string | null; image_url: string | null; image_urls: string[] | null; seller_id: string;
  cooperative_id: string | null; is_active: boolean;
};

function Marketplace() {
  const { user, roles } = useAuth();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const isAdmin = roles.includes("admin");

  const { data: listings = [], isLoading } = useQuery({
    queryKey: ["listings", q, cat],
    queryFn: async () => {
      let query = supabase.from("listings").select("*")
        .eq("is_active", true).order("created_at", { ascending: false }).limit(60);
      if (cat) query = query.eq("category", cat);
      if (q.trim()) query = query.ilike("title", `%${q.trim()}%`);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Listing[];
    },
  });

  const addToCart = async (l: Listing) => {
    if (!user) { toast.info("Connectez-vous pour commander"); return; }
    const { data: existing } = await supabase.from("cart_items").select("id,quantity")
      .eq("user_id", user.id).eq("listing_id", l.id).maybeSingle();
    if (existing) {
      await supabase.from("cart_items").update({ quantity: existing.quantity + 1 }).eq("id", existing.id);
    } else {
      await supabase.from("cart_items").insert({ user_id: user.id, listing_id: l.id, quantity: 1 });
    }
    toast.success("Ajouté au panier");
  };

  return (
    <div>
      {/* Hero — condensé */}
      <section className="relative overflow-hidden bg-forest text-cream">
        <div className="absolute inset-0 opacity-20" style={{
          backgroundImage: "radial-gradient(circle at 20% 20%, oklch(0.72 0.12 155) 0%, transparent 50%), radial-gradient(circle at 80% 60%, oklch(0.72 0.13 80) 0%, transparent 45%)",
        }} />
        <div className="container-app relative py-8 md:py-12">
          <Badge className="bg-leaf/20 text-leaf hover:bg-leaf/25">🌱 Marché agricole</Badge>
          <h1 className="mt-3 max-w-2xl font-display text-2xl font-black leading-tight md:text-4xl">
            Producteurs & <span className="text-gold">acheteurs</span>, en direct.
          </h1>
          <p className="mt-2 max-w-xl text-sm text-cream/80 md:text-base">
            Prix justes, traçabilité, livraison sécurisée.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm" className="bg-cream text-forest hover:bg-cream/90">
              <Link to="/cooperatives">Coopératives</Link>
            </Button>
            <Button asChild size="sm" className="bg-gold text-gold-foreground hover:bg-gold/90">
              <Link to="/dashboard">Vendre</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Barre de recherche */}
      <section className="container-app -mt-4 relative z-10">
        <Card className="p-3 shadow-lift">
          <div className="flex items-center gap-2">
            <Search className="ml-1 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Rechercher (maïs, tomate, arachide…)"
              value={q} onChange={(e) => setQ(e.target.value)} className="border-0 shadow-none focus-visible:ring-0" />
          </div>
        </Card>
      </section>

      {/* Statistiques réelles temps réel */}
      <section className="container-app mt-4">
        <PlatformLiveStats showCommissions={isAdmin} />
      </section>

      {/* Catégories — scroll horizontal (mobile) / wrap (desktop) */}
      <section className="container-app mt-4">
        <div className="-mx-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
          <div className="flex gap-2 md:flex-wrap">
            <button onClick={() => setCat(null)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${!cat ? "bg-primary text-primary-foreground shadow" : "bg-muted text-muted-foreground hover:bg-accent"}`}>
              Tout
            </button>
            {CATEGORIES.map((c) => (
              <button key={c} onClick={() => setCat(c === cat ? null : c)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${cat === c ? "bg-primary text-primary-foreground shadow" : "bg-muted text-muted-foreground hover:bg-accent"}`}>
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Grille produits — 2 col mobile, 3-4 desktop, style marketplace */}
      <section className="container-app py-6">
        <h2 className="mb-3 font-display text-xl font-bold md:text-2xl">
          {cat ? `${cat}` : "Nouvellement ajoutés"}
        </h2>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="h-56 animate-pulse bg-muted/50" />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <Card className="grid place-items-center gap-3 p-10 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Leaf className="h-7 w-7" />
            </div>
            <div>
              <p className="font-display text-lg font-semibold">Aucune annonce pour l'instant</p>
              <p className="text-sm text-muted-foreground">Soyez le premier à publier vos produits.</p>
            </div>
            <Button asChild><Link to="/dashboard">Publier un produit</Link></Button>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {listings.map((l) => (
              <Card key={l.id} className="group overflow-hidden p-0 transition-all hover:-translate-y-0.5 hover:shadow-lift">
                <Link to="/listings/$id" params={{ id: l.id }} className="block">
                  <div className="aspect-square overflow-hidden bg-accent">
                    <EcoImage
                      src={pickPrimaryImage(l as any)}
                      alt={l.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                </Link>
                <div className="p-2.5 md:p-3">
                  <Link to="/listings/$id" params={{ id: l.id }}
                    className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold hover:text-primary md:text-base">
                    {l.title}
                  </Link>
                  {l.region && (
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground md:text-xs">
                      <MapPin className="h-3 w-3" /> {l.region}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-end justify-between gap-1">
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-bold text-primary md:text-lg">{fcfa(l.price_cfa)}</p>
                      <p className="text-[10px] text-muted-foreground md:text-xs">/ {l.unit}</p>
                    </div>
                    <Button size="icon" className="h-8 w-8 shrink-0" onClick={() => addToCart(l)} disabled={l.stock === 0}
                      aria-label="Ajouter au panier">
                      <ShoppingBasket className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
