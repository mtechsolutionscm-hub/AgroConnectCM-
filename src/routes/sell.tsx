import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CATEGORIES, fcfa, LIVESTOCK_CATEGORY, LIVESTOCK_SPECIES, LIVESTOCK_PURPOSES, type LivestockDetails,
} from "@/lib/format";
import { ListingImageUploader } from "@/components/listing-image-uploader";
import { ArrowLeft, Check, Plus, Sprout, Store } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/sell")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Vendre un produit — AgroConnect" },
      { name: "description", content: "Publiez rapidement votre produit sur le marché AgroConnect depuis votre téléphone." },
      { property: "og:title", content: "Vendre un produit — AgroConnect" },
      { property: "og:description", content: "Publiez rapidement votre produit sur le marché AgroConnect." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SellPage,
});

type ListingForm = {
  title: string;
  description: string;
  category: string;
  unit: string;
  price_cfa: number;
  stock: number;
  weight_kg: number;
  region: string;
  image_urls: string[];
  is_active: boolean;
  cooperative_id: string;
  livestock_details: LivestockDetails | null;
  min_order_qty: number;
  price_tiers: { min_qty: number; price_cfa: number }[];
};

const emptyForm: ListingForm = {
  title: "",
  description: "",
  category: CATEGORIES[0],
  unit: "kg",
  price_cfa: 1000,
  min_order_qty: 1,
  price_tiers: [],
  stock: 10,
  weight_kg: 1,
  region: "",
  image_urls: [],
  is_active: true,
  cooperative_id: "",
  livestock_details: null,
};

function SellPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();

  useEffect(() => { if (!loading && !user) nav({ to: "/auth", search: { next: "/sell" } }); }, [loading, user, nav]);

  const [form, setForm] = useState<ListingForm>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [acceptPolicy, setAcceptPolicy] = useState(false);
  const [created, setCreated] = useState<{ id: string; title: string; price_cfa: number } | null>(null);

  const { data: myCoops = [] } = useQuery({
    queryKey: ["sell-my-coops", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("cooperatives").select("id,name").eq("owner_id", user!.id);
      return data ?? [];
    },
  });

  // Taux de commission plateforme (7 % par défaut) — appliqué au moment de la commande.
  const { data: commissionPct = 7 } = useQuery({
    queryKey: ["platform-commission-pct"],
    queryFn: async () => {
      const { data } = await supabase
        .from("platform_settings")
        .select("platform_commission_pct")
        .eq("id", true)
        .single();
      return Number(data?.platform_commission_pct ?? 7);
    },
  });

  const price = Number(form.price_cfa) || 0;
  const platformFee = Math.round((price * commissionPct) / 100);
  const sellerNet = Math.max(0, price - platformFee);

  const isLivestock = form.category === LIVESTOCK_CATEGORY;
  const ls = useMemo(() => form.livestock_details ?? {}, [form.livestock_details]);
  const setLs = (patch: Partial<LivestockDetails>) => setForm((f) => ({ ...f, livestock_details: { ...ls, ...patch } }));

  const validate = (): string | null => {
    if (!form.title.trim()) return "Le titre du produit est requis";
    if (form.price_cfa <= 0) return "Le prix doit être supérieur à 0";
    if (form.stock <= 0) return "La quantité disponible doit être supérieure à 0";
    if (form.weight_kg <= 0) return "Le poids par unité doit être supérieur à 0";
    if (form.is_active && form.image_urls.length < 5) return "Ajoutez au moins 5 photos pour publier l'annonce";
    if (form.image_urls.length > 10) return "Maximum 10 photos par annonce";
    if (!acceptPolicy) return `Vous devez accepter la politique de vente (commission plateforme de ${commissionPct} %)`;
    return null;
  };


  const submit = async () => {
    if (!user) return;
    const err = validate();
    if (err) return toast.error(err);

    setSubmitting(true);
    const payload = {
      seller_id: user.id,
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category,
      unit: form.unit.trim(),
      price_cfa: Number(form.price_cfa) || 0,
      stock: Number(form.stock) || 0,
      weight_kg: Math.max(0.01, Number(form.weight_kg) || 1),
      region: form.region.trim() || null,
      image_urls: form.image_urls,
      image_url: form.image_urls[0] ?? null,
      is_active: form.is_active,
      cooperative_id: form.cooperative_id || null,
      livestock_details: isLivestock ? ls : null,
      min_order_qty: Math.max(1, Number(form.min_order_qty) || 1),
      price_tiers: form.price_tiers.filter((t) => t.min_qty > 1 && t.price_cfa > 0),
    };
    const { data, error } = await supabase.from("listings").insert(payload).select("id,title,price_cfa").single();
    setSubmitting(false);
    if (error) return toast.error(error.message);
    toast.success("Produit publié avec succès");
    qc.invalidateQueries({ queryKey: ["my-listings"] });
    qc.invalidateQueries({ queryKey: ["cms-listings"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
    setCreated({ id: data.id, title: data.title, price_cfa: data.price_cfa });
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background md:container-app md:py-8">
      {/* Mobile header */}
      <header className="sticky top-0 z-30 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:mb-6 md:rounded-xl md:border md:px-6 md:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="shrink-0">
            <Link to="/dashboard">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold md:text-2xl">Nouvelle annonce</h1>
            <p className="truncate text-xs text-muted-foreground md:text-sm">Publiez votre produit en quelques secondes</p>
          </div>
        </div>
        <div className="shrink-0">
          <Button size="sm" onClick={submit} disabled={submitting || !acceptPolicy} className="md:hidden">
            {submitting ? "…" : <><Check className="mr-1 h-4 w-4" /> Publier</>}
          </Button>
          <Button onClick={submit} disabled={submitting || !acceptPolicy} className="hidden md:flex">
            {submitting ? "Publication…" : <><Check className="mr-1 h-4 w-4" /> Publier l'annonce</>}
          </Button>
        </div>
      </header>

      <main className="px-4 pb-28 pt-4 md:px-0 md:pb-10">
        {created ? (
          <SuccessCard product={created} onReset={() => { setCreated(null); setForm(emptyForm); }} />
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            <InfoBanner />

            <Card className="p-4 md:p-6">
              <h2 className="mb-4 font-display text-base font-bold md:text-lg">Photos du produit</h2>
              <ListingImageUploader
                value={form.image_urls}
                onChange={(urls) => setForm((f) => ({ ...f, image_urls: urls }))}
                listingId="sell-draft"
              />
            </Card>

            <Card className="p-4 md:p-6">
              <h2 className="mb-4 font-display text-base font-bold md:text-lg">Description</h2>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="title">Titre de l'annonce *</Label>
                  <Input
                    id="title"
                    placeholder="Ex : Maïs jaune local - sac de 50 kg"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    rows={4}
                    placeholder={isLivestock
                      ? "Ex : Chèvre de race sahélienne élevée à Ngaoundéré. Femelle de 2 ans, vaccinée et vermifugée…"
                      : "Ex : Produit bio, récolte de cette semaine, stock disponible à Douala…"}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="category">Catégorie *</Label>
                    <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
                      <SelectTrigger id="category"><SelectValue /></SelectTrigger>
                      <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="unit">Unité *</Label>
                    <Input
                      id="unit"
                      placeholder={isLivestock ? "tête" : "kg, sac, litre, botte…"}
                      value={form.unit}
                      onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-4 md:p-6">
              <h2 className="mb-4 font-display text-base font-bold md:text-lg">Prix & stock</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="price">Prix unitaire (FCFA) *</Label>
                  <Input
                    id="price" type="number" min={1}
                    value={form.price_cfa}
                    onChange={(e) => setForm((f) => ({ ...f, price_cfa: +e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="moq">Commande minimum</Label>
                  <Input
                    id="moq" type="number" min={1}
                    value={form.min_order_qty}
                    onChange={(e) => setForm((f) => ({ ...f, min_order_qty: +e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <Label>Prix dégressifs (gros volumes)</Label>
                  {form.price_tiers.map((t, k) => (
                    <div key={k} className="flex items-center gap-2 text-sm">
                      <span className="shrink-0">Dès</span>
                      <Input type="number" min={2} value={t.min_qty} aria-label="Quantité minimum du palier"
                        onChange={(e) => setForm((f) => ({ ...f, price_tiers: f.price_tiers.map((x, j) => j === k ? { ...x, min_qty: +e.target.value } : x) }))} />
                      <span className="shrink-0">unités :</span>
                      <Input type="number" min={1} value={t.price_cfa} aria-label="Prix du palier"
                        onChange={(e) => setForm((f) => ({ ...f, price_tiers: f.price_tiers.map((x, j) => j === k ? { ...x, price_cfa: +e.target.value } : x) }))} />
                      <span className="shrink-0">FCFA</span>
                      <Button type="button" variant="ghost" size="sm"
                        onClick={() => setForm((f) => ({ ...f, price_tiers: f.price_tiers.filter((_, j) => j !== k) }))}>✕</Button>
                    </div>
                  ))}
                  {form.price_tiers.length < 3 && (
                    <Button type="button" variant="outline" size="sm"
                      onClick={() => setForm((f) => ({ ...f, price_tiers: [...f.price_tiers, { min_qty: 10, price_cfa: Math.round(f.price_cfa * 0.95) }] }))}>
                      + Ajouter un palier
                    </Button>
                  )}
                </div>
                <div>
                  <Label htmlFor="stock">Quantité disponible *</Label>
                  <Input
                    id="stock" type="number" min={1}
                    value={form.stock}
                    onChange={(e) => setForm((f) => ({ ...f, stock: +e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="weight">Poids par unité (kg) *</Label>
                  <Input
                    id="weight" type="number" step="0.1" min="0.01"
                    value={form.weight_kg}
                    onChange={(e) => setForm((f) => ({ ...f, weight_kg: +e.target.value }))}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">Sert au calcul automatique des frais de livraison.</p>
                </div>
                <div>
                  <Label htmlFor="region">Région / localisation</Label>
                  <Input
                    id="region"
                    placeholder="Ex : Ouest, Bafoussam"
                    value={form.region}
                    onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                  />
                </div>
              </div>

              {/* Répartition du prix — commission plateforme */}
              <div className="mt-4 rounded-xl border border-dashed bg-muted/40 p-3">
                <p className="text-sm font-semibold">Répartition par unité vendue</p>
                <dl className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Prix affiché à l'acheteur</dt><dd className="font-medium">{fcfa(price)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">Commission plateforme ({commissionPct} %)</dt><dd className="font-medium text-destructive">− {fcfa(platformFee)}</dd></div>
                  <div className="flex justify-between border-t pt-1"><dt className="font-semibold">Vous recevez</dt><dd className="font-bold text-primary">{fcfa(sellerNet)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-muted-foreground">
                  La commission est prélevée automatiquement au moment de la commande, avant reversement.
                  Une éventuelle commission coopérative peut s'ajouter si l'annonce est rattachée à une coopérative.
                </p>
              </div>
            </Card>


            {isLivestock && (
              <Card className="p-4 md:p-6">
                <h2 className="mb-4 font-display text-base font-bold md:text-lg">🐄 Fiche animal</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Espèce</Label>
                    <Select value={ls.species ?? ""} onValueChange={(v) => setLs({ species: v })}>
                      <SelectTrigger><SelectValue placeholder="Bovin, ovin…" /></SelectTrigger>
                      <SelectContent>{LIVESTOCK_SPECIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Race</Label>
                    <Input value={ls.race ?? ""} onChange={(e) => setLs({ race: e.target.value })} placeholder="Ex : Sahélienne, Peuhl…" />
                  </div>
                  <div>
                    <Label>Sexe</Label>
                    <Select value={ls.sex ?? ""} onValueChange={(v) => setLs({ sex: v as "M" | "F" | "" })}>
                      <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="M">Mâle</SelectItem>
                        <SelectItem value="F">Femelle</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Âge</Label>
                    <Input value={ls.age ?? ""} onChange={(e) => setLs({ age: e.target.value })} placeholder="Ex : 2 ans, 6 mois" />
                  </div>
                  <div>
                    <Label>Taille (cm)</Label>
                    <Input type="number" value={ls.height_cm ?? ""} onChange={(e) => setLs({ height_cm: +e.target.value })} />
                  </div>
                  <div>
                    <Label>Destination</Label>
                    <Select value={ls.purpose ?? ""} onValueChange={(v) => setLs({ purpose: v })}>
                      <SelectTrigger><SelectValue placeholder="Repro, viande, lait…" /></SelectTrigger>
                      <SelectContent>{LIVESTOCK_PURPOSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label>Rendement</Label>
                    <Input value={ls.yield_note ?? ""} onChange={(e) => setLs({ yield_note: e.target.value })} placeholder="Ex : 5 L de lait/jour · 12 œufs/semaine" />
                  </div>
                  <div className="sm:col-span-2">
                    <Label>État sanitaire</Label>
                    <Input value={ls.health_status ?? ""} onChange={(e) => setLs({ health_status: e.target.value })} placeholder="Ex : Bonne santé, sous surveillance vétérinaire" />
                  </div>
                  <div className="flex items-center gap-2"><Switch checked={!!ls.vaccinated} onCheckedChange={(v) => setLs({ vaccinated: v })} /><span className="text-sm">Vacciné</span></div>
                  <div className="flex items-center gap-2"><Switch checked={!!ls.vaccine_book} onCheckedChange={(v) => setLs({ vaccine_book: v })} /><span className="text-sm">Carnet de vaccination</span></div>
                  <div className="flex items-center gap-2"><Switch checked={!!ls.dewormed} onCheckedChange={(v) => setLs({ dewormed: v })} /><span className="text-sm">Vermifugé</span></div>
                  <div className="flex items-center gap-2"><Switch checked={!!ls.delivery_available} onCheckedChange={(v) => setLs({ delivery_available: v })} /><span className="text-sm">Livraison possible</span></div>
                  <div>
                    <Label>Département</Label>
                    <Input value={ls.department ?? ""} onChange={(e) => setLs({ department: e.target.value })} />
                  </div>
                  <div>
                    <Label>Commune</Label>
                    <Input value={ls.commune ?? ""} onChange={(e) => setLs({ commune: e.target.value })} />
                  </div>
              </div>
              </Card>
            )}

            {/* Acceptation de la politique de vente */}
            <Card className={`p-4 md:p-6 ${acceptPolicy ? "" : "border-primary/50"}`}>
              <h2 className="mb-3 font-display text-base font-bold md:text-lg">Politique de vente</h2>
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
                  checked={acceptPolicy}
                  onChange={(e) => setAcceptPolicy(e.target.checked)}
                />
                <span>
                  J'accepte que la plateforme prélève une commission de <strong>{commissionPct} %</strong> sur
                  le prix de chaque article vendu, déduite automatiquement lors de la commande, et je confirme
                  avoir lu les{" "}
                  <Link to="/terms" className="text-primary underline" target="_blank">conditions d'utilisation</Link>{" "}
                  et la{" "}
                  <Link to="/privacy" className="text-primary underline" target="_blank">politique de confidentialité</Link>.
                </span>
              </label>
            </Card>


            <Card className="p-4 md:p-6">
              <h2 className="mb-4 font-display text-base font-bold md:text-lg">Options</h2>
              <div className="space-y-4">
                {myCoops.length > 0 && (
                  <div>
                    <Label htmlFor="coop">Coopérative (optionnel)</Label>
                    <Select value={form.cooperative_id || "none"} onValueChange={(v) => setForm((f) => ({ ...f, cooperative_id: v === "none" ? "" : v }))}>
                      <SelectTrigger id="coop"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Aucune</SelectItem>
                        {myCoops.map((c: { id: string; name: string }) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">Visible sur le marché</p>
                    <p className="text-xs text-muted-foreground">Activez pour que les acheteurs puissent commander.</p>
                  </div>
                  <Switch checked={form.is_active} onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))} />
                </div>
                {!form.is_active && (
                  <p className="text-xs text-muted-foreground">L'annonce sera enregistrée en brouillon. Vous pourrez l'activer depuis votre tableau de bord.</p>
                )}
              </div>
            </Card>
          </div>
        )}
      </main>

      {/* Mobile bottom action bar */}
      {!created && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-4 backdrop-blur md:hidden">
          <Button className="w-full" size="lg" onClick={submit} disabled={submitting || !acceptPolicy}>
            {submitting ? "Publication en cours…" : <><Store className="mr-2 h-4 w-4" /> Publier sur le marché</>}
          </Button>
        </div>
      )}
    </div>
  );
}

function InfoBanner() {
  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
      <div className="flex items-start gap-3">
        <Sprout className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div>
          <p className="font-medium">Vente par défaut : retrait sur place</p>
          <p className="text-muted-foreground">L'acheteur vient récupérer la marchandise. La livraison à domicile reste optionnelle et payante, choisie par l'acheteur au moment du paiement.</p>
        </div>
      </div>
    </div>
  );
}

function SuccessCard({ product, onReset }: { product: { id: string; title: string; price_cfa: number }; onReset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-8 text-center md:py-16">
      <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full bg-emerald-100 text-emerald-700">
        <Check className="h-10 w-10" />
      </div>
      <h2 className="font-display text-xl font-bold">Annonce publiée !</h2>
      <p className="mt-2 text-sm text-muted-foreground">Votre produit est maintenant visible sur le marché.</p>
      <Card className="mx-auto mt-6 max-w-sm p-4 text-left">
        <p className="font-medium">{product.title}</p>
        <p className="text-lg font-bold text-primary">{fcfa(product.price_cfa)}</p>
        <Badge variant="outline" className="mt-2">En ligne</Badge>
      </Card>
      <div className="mt-8 grid gap-3 px-4">
        <Button asChild className="w-full">
          <Link to="/listings/$id" params={{ id: product.id }}>Voir l'annonce</Link>
        </Button>
        <Button variant="outline" className="w-full" onClick={onReset}>
          <Plus className="mr-2 h-4 w-4" /> Ajouter un autre produit
        </Button>
        <Button asChild variant="ghost" className="w-full">
          <Link to="/dashboard">Retour au tableau de bord</Link>
        </Button>
      </div>
    </div>
  );
}
