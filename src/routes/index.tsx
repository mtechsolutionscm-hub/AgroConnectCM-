import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CATEGORIES } from "@/lib/format";
import { parseTiers } from "@/lib/pricing";
import { Search, Leaf, FileText, Tractor, Users, ShieldCheck, Truck, CloudSun } from "lucide-react";
import { toast } from "sonner";
import { MarketCard, CATEGORY_ICONS, type MarketListing } from "@/components/market-card";

const TITLE = "AgroConnect — Marché agricole du Cameroun et de la CEMAC";
const DESC = "Achetez et vendez des produits agricoles au Cameroun et en zone CEMAC : producteurs, coopératives, prix de gros, devis, paiement Mobile Money MTN et Orange, emplois agricoles.";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: TITLE }, { name: "description", content: DESC },
      { property: "og:title", content: TITLE }, { property: "og:description", content: DESC },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "https://agroconnectcm.com/" },
      { property: "og:locale", content: "fr_CM" },
      { name: "geo.region", content: "CM" },
    ],
    links: [{ rel: "canonical", href: "https://agroconnectcm.com/" }],
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "AgroConnect",
        url: "https://agroconnectcm.com",
        description: DESC,
        areaServed: ["Cameroun", "Gabon", "Congo", "Tchad", "République centrafricaine", "Guinée équatoriale"].map((n) => ({ "@type": "Country", name: n })),
        address: { "@type": "PostalAddress", addressCountry: "CM" },
      }),
    }],
  }),
  component: Marketplace,
});

function Marketplace() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);

  const { data: listings = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["listings", q, cat],
    queryFn: async () => {
      let query = supabase.from("listings").select("*")
        .eq("is_active", true).order("created_at", { ascending: false }).limit(60);
      if (cat) query = query.eq("category", cat);
      if (q.trim()) query = query.ilike("title", `%${q.trim()}%`);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as MarketListing[];
    },
  });

  const { data: rfqCount = 0 } = useQuery({
    queryKey: ["rfq-open-count"],
    queryFn: async () => (await supabase.from("rfqs").select("id", { count: "exact", head: true }).eq("status", "open")).count ?? 0,
  });

  const addToCart = async (l: MarketListing) => {
    if (!user) { toast.info("Connectez-vous pour commander"); return; }
    const moq = l.min_order_qty ?? 1;
    const { data: existing } = await supabase.from("cart_items").select("id,quantity")
      .eq("user_id", user.id).eq("listing_id", l.id).maybeSingle();
    const { error } = existing
      ? await supabase.from("cart_items").update({ quantity: Math.max(moq, existing.quantity + 1) }).eq("id", existing.id)
      : await supabase.from("cart_items").insert({ user_id: user.id, listing_id: l.id, quantity: moq });
    if (error) { toast.error("Impossible d’ajouter le produit. Réessayez."); return; }
    qc.invalidateQueries({ queryKey: ["cart"] });
    qc.invalidateQueries({ queryKey: ["cart-checkout"] });
    toast.success(moq > 1 && !existing ? `Ajouté au panier (minimum ${moq} ${l.unit})` : "Ajouté au panier");
  };

  const wholesale = listings.filter((l) => parseTiers(l.price_tiers).length > 0);
  const filtering = !!q.trim() || !!cat;

  return (
    <div>
      {/* Bandeau recherche façon place de marché B2B */}
      <section className="bg-forest text-cream">
        <div className="container-app py-6 md:py-10">
          <h1 className="font-display text-2xl font-black leading-tight md:text-4xl">
            Le marché agricole <span className="text-gold">en gros</span> du Cameroun
          </h1>
          <p className="mt-1 text-sm text-cream/80 md:text-base">Producteurs et coopératives vérifiés · prix dégressifs · paiement sécurisé</p>
          <form onSubmit={(e) => e.preventDefault()} className="mt-4 flex overflow-hidden rounded-xl border-2 border-gold bg-background">
            <select value={cat ?? ""} onChange={(e) => setCat(e.target.value || null)} aria-label="Catégorie"
              className="hidden max-w-44 border-r border-border bg-muted px-3 text-sm text-foreground sm:block">
              <option value="">Toutes catégories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Maïs, cacao, tomate, engrais…"
              className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm text-foreground outline-none" aria-label="Rechercher un produit" />
            <button type="submit" className="flex items-center gap-1.5 bg-gold px-4 text-sm font-bold text-gold-foreground">
              <Search className="h-4 w-4" /><span className="hidden sm:inline">Rechercher</span>
            </button>
          </form>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-cream/80">
            <span className="flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />Paiement sous séquestre</span>
            <span className="flex items-center gap-1"><Truck className="h-3.5 w-3.5" />Livraison suivie</span>
            <span className="flex items-center gap-1"><CloudSun className="h-3.5 w-3.5" />Alertes climat ONACC</span>
          </div>
        </div>
      </section>

      <div className="container-app mt-4 grid gap-4 lg:grid-cols-[220px_1fr]">
        {/* Catégories : colonne (bureau) */}
        <aside className="hidden lg:block">
          <Card className="sticky top-20 p-2">
            <p className="px-2 py-1.5 text-xs font-bold uppercase text-muted-foreground">Catégories</p>
            <button onClick={() => setCat(null)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${!cat ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted"}`}>🛒 Tout</button>
            {CATEGORIES.map((c) => (
              <button key={c} onClick={() => setCat(c === cat ? null : c)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${cat === c ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted"}`}>
                <span aria-hidden="true">{CATEGORY_ICONS[c]}</span>{c}
              </button>
            ))}
          </Card>
        </aside>

        <div className="min-w-0 space-y-5">
          {/* Catégories : grille d'icônes (mobile/tablette) */}
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:hidden">
            {CATEGORIES.slice(0, 10).map((c) => (
              <button key={c} onClick={() => setCat(c === cat ? null : c)}
                className={`flex flex-col items-center gap-1 rounded-xl p-1.5 text-center ${cat === c ? "bg-primary/10 text-primary" : ""}`}>
                <span className="grid h-11 w-11 place-items-center rounded-full bg-card text-xl shadow-sm" aria-hidden="true">{CATEGORY_ICONS[c]}</span>
                <span className="line-clamp-2 text-[10px] font-medium leading-tight">{c}</span>
              </button>
            ))}
          </div>

          {/* Bannières d'action */}
          {!filtering && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Link to="/rfq" className="rounded-2xl bg-gold p-4 text-gold-foreground shadow-sm transition hover:shadow-lift sm:col-span-1">
                <FileText className="h-6 w-6" />
                <p className="mt-2 font-display text-lg font-black leading-tight">Demande de devis</p>
                <p className="text-xs opacity-90">Décrivez votre besoin, les vendeurs vous font une offre. {rfqCount > 0 && `${rfqCount} demande(s) ouverte(s).`}</p>
              </Link>
              <Link to="/equipements" className="rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm transition hover:shadow-lift">
                <Tractor className="h-6 w-6" />
                <p className="mt-2 font-display text-lg font-black leading-tight">Équipements</p>
                <p className="text-xs opacity-90">Machines agricoles pour coopératives.</p>
              </Link>
              <Link to="/cooperatives" className="rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:shadow-lift">
                <Users className="h-6 w-6 text-primary" />
                <p className="mt-2 font-display text-lg font-black leading-tight">Coopératives</p>
                <p className="text-xs text-muted-foreground">Achetez directement aux groupements.</p>
              </Link>
            </div>
          )}

          {!filtering && wholesale.length > 0 && (
            <section>
              <h2 className="mb-2 font-display text-lg font-bold md:text-xl">🏷️ Prix de gros</h2>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
                {wholesale.slice(0, 10).map((l) => (
                  <div key={l.id} className="w-40 shrink-0 md:w-48"><MarketCard l={l} onAdd={addToCart} /></div>
                ))}
              </div>
            </section>
          )}

          <section className="pb-6">
            <h2 className="mb-2 font-display text-lg font-bold md:text-xl">
              {cat ?? (q.trim() ? `Résultats pour « ${q.trim()} »` : "Nouveautés")}
            </h2>
            {isLoading ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => <Card key={i} className="h-60 animate-pulse bg-muted/50" />)}
              </div>
            ) : isError ? (
              <div role="alert" className="py-8 text-center">
                <p className="mb-3 text-sm text-muted-foreground">Le catalogue ne peut pas être chargé pour le moment.</p>
                <Button variant="outline" onClick={() => refetch()}>Réessayer</Button>
              </div>
            ) : listings.length === 0 ? (
              <Card className="grid place-items-center gap-3 p-10 text-center">
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Leaf className="h-7 w-7" /></div>
                <p className="font-display text-lg font-semibold">Aucun produit trouvé</p>
                <p className="text-sm text-muted-foreground">Publiez une demande de devis : les vendeurs vous répondront.</p>
                <Button asChild><Link to="/rfq">Publier une demande</Link></Button>
              </Card>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {listings.map((l, index) => <MarketCard key={l.id} l={l} onAdd={addToCart} priority={index < 2} />)}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
