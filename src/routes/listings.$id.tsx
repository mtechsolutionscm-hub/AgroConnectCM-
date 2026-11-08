import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { fcfa, dateShort } from "@/lib/format";
import { MapPin, Star, ShoppingBasket, Zap, Minus, Plus, Truck, ShieldCheck, QrCode } from "lucide-react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";

import { RedirectRoles } from "@/components/redirect-roles";
import { canShop, type Role } from "@/components/app-nav";
import { ProductCarousel, productImages } from "@/components/product-carousel";
import { parseTiers, unitPriceFor } from "@/lib/pricing";
import { useEffect } from "react";
import { ViewCounter } from "@/components/view-counter";

export const Route = createFileRoute("/listings/$id")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Produit agricole — AgroConnect" }, { name: "description", content: "Prix, photos et commande minimum des produits agricoles AgroConnect." }, { property: "og:title", content: "Produit agricole — AgroConnect" }, { property: "og:description", content: "Consultez les photos, prix et conditions de commande." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <RedirectRoles roles={["admin", "transporter"]} to="/"><ListingDetail /></RedirectRoles>,
});

function ListingDetail() {
  const { id } = Route.useParams();
  const { user, roles } = useAuth();
  const buyer = !user || canShop(roles as Role[]);
  const nav = useNavigate();
  const qc = useQueryClient();
  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: l } = useQuery({
    queryKey: ["listing", id],
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase.from("listings").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: seller } = useQuery({
    queryKey: ["listing-seller", l?.seller_id],
    enabled: !!l?.seller_id,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("full_name, region")
        .eq("id", l!.seller_id).maybeSingle();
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
  const max = l?.stock ?? 0;
  const inc = () => setQty((q) => Math.min(max || 999, q + 1));
  const moq = (l as any)?.min_order_qty ?? 1;
  useEffect(() => { setQty((q) => Math.max(q, moq)); }, [moq]);
  const dec = () => setQty((q) => Math.max(moq, q - 1));

  const addToCart = async (): Promise<boolean> => {
    if (!user) { toast.info("Connectez-vous pour commander"); nav({ to: "/auth" }); return false; }
    if (!l || l.stock === 0) return false;
    const { data: existing } = await supabase.from("cart_items").select("id,quantity")
      .eq("user_id", user.id).eq("listing_id", id).maybeSingle();
    const { error } = existing
      ? await supabase.from("cart_items").update({ quantity: Math.max(moq, existing.quantity + qty) }).eq("id", existing.id)
      : await supabase.from("cart_items").insert({ user_id: user.id, listing_id: id, quantity: Math.max(moq, qty) });
    if (error) { toast.error("Impossible d’ajouter le produit. Réessayez."); return false; }
    qc.invalidateQueries({ queryKey: ["cart"] });
    qc.invalidateQueries({ queryKey: ["cart-checkout"] });
    return true;
  };

  const handleAdd = async () => {
    setBusy(true);
    const ok = await addToCart();
    setBusy(false);
    if (ok) toast.success(`${qty} × ${l?.title} ajouté au panier`);
  };
  const handleBuyNow = async () => {
    setBusy(true);
    const ok = await addToCart();
    setBusy(false);
    if (ok) nav({ to: "/checkout" });
  };

  const submitReview = async () => {
    if (!user) return toast.info("Connectez-vous pour laisser un avis");
    const { error } = await supabase.from("reviews").upsert({ listing_id: id, user_id: user.id, rating, comment });
    if (error) return toast.error(error.message);
    toast.success("Merci pour votre avis !");
    setComment("");
    qc.invalidateQueries({ queryKey: ["reviews", id] });
  };

  const productUrl = useMemo(() => {
    if (typeof window === "undefined") return `https://agroconnectcm.com/listings/${id}`;
    return `${window.location.origin}/listings/${id}`;
  }, [id]);
  const shortId = id.slice(0, 8).toUpperCase();

  if (!l) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  const tiers = parseTiers((l as any).price_tiers);
  const unitPrice = unitPriceFor(l as any, qty);
  const total = qty * unitPrice;
  const outOfStock = l.stock === 0;

  return (
    <div className="container-app py-10">
      <Link to="/" className="text-sm text-muted-foreground hover:text-primary">← Retour au marché</Link>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <ProductCarousel images={productImages(l as any)} alt={l.title} />

        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-primary/30 text-primary">{l.category}</Badge>
            {outOfStock && <Badge variant="destructive">Rupture</Badge>}
          </div>
          <h1 className="mt-2 font-display text-3xl font-black leading-tight">{l.title}</h1>
          <div className="mt-1"><ViewCounter kind="listing" id={l.id} initial={l.view_count} /></div>
          {l.region && (
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4" /> {l.region}
              {seller?.full_name && <span className="ml-2">· Vendeur : <Link to="/boutique/$sellerId" params={{ sellerId: l.seller_id }} className="text-primary underline">{seller.full_name}</Link></span>}
            </p>
          )}

          <div className="mt-3 flex items-center gap-1 text-gold">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} className={`h-4 w-4 ${i < Math.round(avg) ? "fill-current" : ""}`} />
            ))}
            <span className="ml-1 text-sm text-muted-foreground">({reviews.length} avis)</span>
          </div>

          <p className="mt-5 font-display text-4xl font-black text-primary">
            {fcfa(l.price_cfa)} <span className="text-lg text-muted-foreground">/ {l.unit}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{l.stock} {l.unit} disponibles · Commande minimum : <b>{moq} {l.unit}</b></p>
          {tiers.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[{ min_qty: moq, price_cfa: l.price_cfa }, ...tiers].map((t, k, arr) => (
                <div key={k} className={`rounded-lg border p-2 text-center ${unitPrice === t.price_cfa && qty >= t.min_qty ? "border-primary bg-primary/5" : "border-border"}`}>
                  <p className="font-display text-lg font-bold text-primary">{fcfa(t.price_cfa)}</p>
                  <p className="text-[11px] text-muted-foreground">{arr[k + 1] ? `${t.min_qty}–${arr[k + 1].min_qty - 1}` : `≥ ${t.min_qty}`} {l.unit}</p>
                </div>
              ))}
            </div>
          )}
          <Link to="/boutique/$sellerId" params={{ sellerId: l.seller_id }} className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline">🏪 Voir tous les produits de ce vendeur →</Link>
          <p className="mt-4 whitespace-pre-line text-foreground/80">{l.description ?? "Pas de description."}</p>

          {/* Quantity + actions */}
          {buyer && (
            <Card className="mt-6 space-y-4 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Quantité</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" onClick={dec} disabled={qty <= moq || outOfStock}>
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="w-10 text-center font-semibold">{qty}</span>
                  <Button variant="outline" size="icon" onClick={inc} disabled={qty >= max || outOfStock}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="flex items-center justify-between border-t pt-3">
                <span className="text-sm text-muted-foreground">Total articles</span>
                <span className="font-display text-2xl font-bold">{fcfa(total)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Livraison calculée à l'étape suivante selon l'agence choisie.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button size="lg" variant="outline" onClick={handleAdd} disabled={busy || outOfStock}>
                  <ShoppingBasket className="mr-2 h-4 w-4" />Ajouter au panier
                </Button>
                <Button size="lg" onClick={handleBuyNow} disabled={busy || outOfStock}>
                  <Zap className="mr-2 h-4 w-4" />Acheter maintenant
                </Button>
              </div>
            </Card>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2"><Truck className="h-4 w-4 text-primary" />Livraison via agences partenaires</div>
            <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" />Paiement sécurisé (escrow)</div>
          </div>

          {/* Product QR — stable, cache-friendly (deterministic URL) */}
          <Card className="mt-4 flex items-center gap-3 p-3">
            <div className="shrink-0 rounded bg-white p-1.5">
              <QRCodeSVG value={productUrl} size={72} level="M" />
            </div>
            <div className="min-w-0 flex-1 text-xs">
              <p className="flex items-center gap-1 font-bold text-primary">
                <QrCode className="h-3.5 w-3.5" />QR produit
              </p>
              <p className="text-muted-foreground">Réf. <span className="font-mono font-semibold">#{shortId}</span></p>
              <p className="mt-0.5 text-muted-foreground">Scannez pour partager la fiche produit ou vérifier la référence.</p>
            </div>
          </Card>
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
