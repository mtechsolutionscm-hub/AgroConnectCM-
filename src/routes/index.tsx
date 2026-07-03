import { createFileRoute, Link } from "@tanstack/react-router";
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
import { RedirectRoles } from "@/components/redirect-roles";
import { pickPrimaryImage } from "@/components/product-carousel";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "AgroConnect — Marché agricole équitable" }] }),
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><Marketplace /></RedirectRoles>,
});

type Listing = {
  id: string; title: string; description: string | null;
  category: string; unit: string; price_cfa: number; stock: number;
  region: string | null; image_url: string | null; image_urls: string[] | null; seller_id: string;
  cooperative_id: string | null; is_active: boolean;
};

function Marketplace() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);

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
      {/* Hero */}
      <section className="relative overflow-hidden bg-forest text-cream">
        <div className="absolute inset-0 opacity-20" style={{
          backgroundImage: "radial-gradient(circle at 20% 20%, oklch(0.72 0.12 155) 0%, transparent 50%), radial-gradient(circle at 80% 60%, oklch(0.72 0.13 80) 0%, transparent 45%)",
        }} />
        <div className="container-app relative py-14 md:py-20">
          <Badge className="bg-leaf/20 text-leaf hover:bg-leaf/25">🌱 Souveraineté alimentaire</Badge>
          <h1 className="mt-4 max-w-3xl font-display text-4xl font-black leading-[1.05] md:text-6xl">
            Le marché qui relie <span className="text-gold">producteurs</span> et <span className="text-leaf">acheteurs</span>.
          </h1>
          <p className="mt-4 max-w-2xl text-cream/80">
            Céréales, légumes, élevage, transformés — achetez direct auprès de coopératives et producteurs certifiés,
            avec des prix justes et une traçabilité complète.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild variant="secondary" size="lg" className="bg-cream text-forest hover:bg-cream/90">
              <Link to="/cooperatives">Explorer les coopératives</Link>
            </Button>
            <Button asChild size="lg" className="bg-gold text-gold-foreground hover:bg-gold/90">
              <Link to="/dashboard">Vendre mes produits</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Search + categories */}
      <section className="container-app -mt-6 relative z-10">
        <Card className="p-4 shadow-lift">
          <div className="flex items-center gap-2">
            <Search className="ml-2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Rechercher un produit (maïs, tomate, arachide…)"
              value={q} onChange={(e) => setQ(e.target.value)} className="border-0 shadow-none focus-visible:ring-0" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => setCat(null)}
              className={`rounded-full px-3 py-1 text-sm font-medium ${!cat ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent"}`}>
              Tous
            </button>
            {CATEGORIES.map((c) => (
              <button key={c} onClick={() => setCat(c === cat ? null : c)}
                className={`rounded-full px-3 py-1 text-sm font-medium ${cat === c ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent"}`}>
                {c}
              </button>
            ))}
          </div>
        </Card>
      </section>

      {/* Listings grid */}
      <section className="container-app py-10">
        <h2 className="mb-4 font-display text-2xl font-bold">Produits frais</h2>
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="h-64 animate-pulse bg-muted/50" />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <Card className="grid place-items-center gap-3 p-16 text-center">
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
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {listings.map((l) => (
              <Card key={l.id} className="group overflow-hidden p-0 transition-all hover:-translate-y-0.5 hover:shadow-lift">
                <Link to="/listings/$id" params={{ id: l.id }} className="block">
                  <div className="aspect-[4/3] overflow-hidden bg-accent">
                    <img
                      src={pickPrimaryImage(l as any)}
                      alt={l.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                </Link>
                <div className="p-4">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <Link to="/listings/$id" params={{ id: l.id }} className="font-semibold hover:text-primary">
                      {l.title}
                    </Link>
                    <Badge variant="outline" className="shrink-0 border-primary/30 text-primary">{l.category}</Badge>
                  </div>
                  {l.region && (
                    <p className="mb-2 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" /> {l.region}
                    </p>
                  )}
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="font-display text-xl font-bold text-primary">{fcfa(l.price_cfa)}</p>
                      <p className="text-xs text-muted-foreground">par {l.unit} • {l.stock} dispo</p>
                    </div>
                    <Button size="sm" onClick={() => addToCart(l)} disabled={l.stock === 0}>
                      <ShoppingBasket className="mr-1 h-4 w-4" /> Ajouter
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
