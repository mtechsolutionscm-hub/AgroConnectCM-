import { Link } from "@tanstack/react-router";
import { Eye, MapPin, ShoppingBasket } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EcoImage } from "@/components/eco-image";
import { pickPrimaryImage } from "@/components/product-carousel";
import { fcfa } from "@/lib/format";
import { lowestPrice, parseTiers } from "@/lib/pricing";

export const CATEGORY_ICONS: Record<string, string> = {
  Fruits: "🍌", "Céréales": "🌽", "Légumineuses": "🫘", Tubercules: "🍠", "Maraîchage": "🥬",
  "Cultures de rente": "☕", "Élevage": "🐄", "Pêche": "🐟", Apiculture: "🍯", "Transformés": "🫙",
  "Épices": "🌶️", Semences: "🌱", "Engrais biologiques": "♻️", "Engrais minéraux": "🧪", Biopesticides: "🛡️",
};

export type MarketListing = {
  id: string; title: string; category: string; unit: string; price_cfa: number; stock: number;
  region: string | null; image_url: string | null; image_urls: string[] | null; seller_id: string;
  min_order_qty?: number; price_tiers?: unknown; view_count?: number | null;
};

export function MarketCard({ l, onAdd, priority = false }: { l: MarketListing; onAdd?: (l: MarketListing) => void; priority?: boolean }) {
  const tiers = parseTiers(l.price_tiers);
  const from = lowestPrice(l);
  return (
    <Card className="group flex flex-col overflow-hidden p-0 transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <Link to="/listings/$id" params={{ id: l.id }} className="block">
        <div className="relative aspect-square overflow-hidden bg-accent">
          <EcoImage icon={CATEGORY_ICONS[l.category] ?? "🌾"} src={pickPrimaryImage(l)} alt={l.title} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
            sizes="(max-width: 767px) calc((100vw - 44px) / 2), (max-width: 1279px) 30vw, 240px"
            className="h-full w-full object-cover transition-transform group-hover:scale-105" />
          {tiers.length > 0 && (
            <span className="absolute left-1.5 top-1.5 rounded bg-gold px-1.5 py-0.5 text-[10px] font-bold text-gold-foreground">Prix de gros</span>
          )}
          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-semibold text-foreground shadow-sm">
            <Eye className="h-3 w-3" />{(l.view_count ?? 0).toLocaleString("fr-FR")} vues
          </span>
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-2.5">
        <Link to="/listings/$id" params={{ id: l.id }} className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold hover:text-primary">
          {l.title}
        </Link>
        <p className="mt-1 font-display text-base font-bold text-primary md:text-lg">
          {tiers.length > 0 && <span className="mr-1 text-[10px] font-medium text-muted-foreground">dès</span>}
          {fcfa(from)}<span className="text-[10px] font-medium text-muted-foreground"> / {l.unit}</span>
        </p>
        <p className="text-[11px] text-muted-foreground">Min. {l.min_order_qty ?? 1} {l.unit}</p>
        <div className="mt-auto flex items-center justify-between gap-1 pt-1.5">
          <span className="flex min-w-0 items-center gap-1 truncate text-[10px] text-muted-foreground">
            {l.region && <><MapPin className="h-3 w-3 shrink-0" />{l.region}</>}
          </span>
          {onAdd && (
            <Button size="icon" className="h-8 w-8 shrink-0" onClick={() => onAdd(l)} disabled={l.stock === 0} aria-label="Ajouter au panier">
              <ShoppingBasket className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
