import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATEGORIES, fcfa, dateShort, LIVESTOCK_CATEGORY, LIVESTOCK_SPECIES, LIVESTOCK_PURPOSES, type LivestockDetails } from "@/lib/format";
import { Pencil, Save, Trash2, Check, X, ShieldCheck, Truck, Factory, Users, ShoppingBasket, Sprout, LayoutDashboard, Wallet, Bell, ExternalLink, Download, Upload, Sparkles, FileText, Loader2, ChevronDown } from "lucide-react";
import { parseSheetFile, exportCsv, exportXlsx, downloadTemplate } from "@/lib/spreadsheet";
import { toast } from "sonner";
import { ListingImageUploader } from "@/components/listing-image-uploader";
import { BackofficeShell } from "@/components/backoffice-shell";
import { useServerFn } from "@tanstack/react-start";
import { analyzeClimateBulletin, type ParsedClimateAlert } from "@/lib/climate-ai.functions";
import { analyzeJobDocument, analyzeTrainingDocument, type ParsedJob, type ParsedTraining } from "@/lib/doc-ai.functions";


export const Route = createFileRoute("/cms")({
  head: () => ({ meta: [
    { title: "CMS — Gérer mon contenu | AgroConnect" },
    { name: "description", content: "Espace de gestion des alertes climat, formations, emplois et contenus AgroConnect." },
    { property: "og:title", content: "CMS AgroConnect" },
    { property: "og:description", content: "Gestion des alertes climat, formations, emplois et contenus AgroConnect." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CmsPage,
});

type TabDef = { key: string; label: string; icon: typeof Users };

function CmsPage() {
  const { user, roles, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);
  if (!user) return null;

  const isAdmin = roles.includes("admin");
  const tabs: TabDef[] = [];
  if (isAdmin) tabs.push({ key: "admin", label: "Admin", icon: ShieldCheck });
  tabs.push({ key: "farmer", label: "Mes produits", icon: Sprout });
  if (roles.includes("cooperative")) tabs.push({ key: "coop", label: "Coopérative", icon: Users });
  if (roles.includes("transformer")) tabs.push({ key: "transformer", label: "Transformateur", icon: Factory });
  if (roles.includes("transporter")) tabs.push({ key: "transporter", label: "Transporteur", icon: Truck });
  if (roles.includes("customer")) tabs.push({ key: "customer", label: "Acheteur", icon: ShoppingBasket });

  const roleDashboards: { role: AppRole; label: string; to: string; icon: typeof Users; color: string }[] = ([
    { role: "farmer" as AppRole, label: "Espace producteur", to: "/dashboard", icon: Sprout, color: "bg-emerald-500/15 text-emerald-700" },
    { role: "cooperative" as AppRole, label: "Espace coopérative", to: "/coop-dashboard", icon: Users, color: "bg-primary/15 text-primary" },
    { role: "transformer" as AppRole, label: "Espace transformateur", to: "/dashboard", icon: Factory, color: "bg-amber-500/15 text-amber-700" },
    { role: "transporter" as AppRole, label: "Espace livreur", to: "/deliveries", icon: Truck, color: "bg-sky-500/15 text-sky-700" },
    { role: "customer" as AppRole, label: "Mes commandes", to: "/orders", icon: ShoppingBasket, color: "bg-rose-500/15 text-rose-700" },
  ]).filter((c) => roles.includes(c.role));


  return (
    <BackofficeShell
      title="Gestion de contenu"
      subtitle="Créez et modifiez le contenu correspondant à vos rôles. Chaque publication est instantanément visible sur AgroConnect."
      crumbs={[{ label: "Accueil", to: "/" }, { label: "Contenu" }]}
      actions={
        <>
          {isAdmin && <Button asChild variant="secondary" size="sm"><Link to="/admin"><ShieldCheck className="mr-1 h-4 w-4" />Console admin</Link></Button>}
          <Button asChild size="sm" variant="outline" className="border-primary-foreground/40 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20">
            <Link to="/profil">Demander un rôle</Link>
          </Button>
        </>
      }
    >
      {roleDashboards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roleDashboards.map((c) => (
            <Link key={c.role} to={c.to}>
              <Card className="flex items-center justify-between gap-3 p-4 transition-shadow hover:shadow-md">
                <div className="flex items-center gap-3">
                  <span className={`grid h-10 w-10 place-items-center rounded-xl ${c.color}`}>
                    <c.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold">{c.label}</p>
                    <p className="text-xs text-muted-foreground">Voir mon tableau de bord</p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 text-muted-foreground" />
              </Card>
            </Link>
          ))}
        </div>
      )}

      {tabs.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          Aucun rôle assigné à votre compte. <Link to="/profil" className="text-primary hover:underline">Demander un rôle →</Link>
        </Card>
      ) : (
        <Tabs defaultValue={tabs[0].key}>
          <TabsList className="flex-wrap h-auto">
            {tabs.map((t) => (
              <TabsTrigger key={t.key} value={t.key} className="gap-2">
                <t.icon className="h-4 w-4" /> {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.some((t) => t.key === "admin") && <TabsContent value="admin" className="mt-6"><AdminCms /></TabsContent>}
          {tabs.some((t) => t.key === "farmer") && <TabsContent value="farmer" className="mt-6"><FarmerCms /></TabsContent>}
          {tabs.some((t) => t.key === "coop") && <TabsContent value="coop" className="mt-6"><CoopCms /></TabsContent>}
          {tabs.some((t) => t.key === "transformer") && <TabsContent value="transformer" className="mt-6"><TransformerCms /></TabsContent>}
          {tabs.some((t) => t.key === "transporter") && <TabsContent value="transporter" className="mt-6"><TransporterCms /></TabsContent>}
          {tabs.some((t) => t.key === "customer") && <TabsContent value="customer" className="mt-6"><CustomerCms /></TabsContent>}
        </Tabs>
      )}
    </BackofficeShell>
  );
}


/* ============ FARMER ============ */
type Listing = {
  id: string; title: string; description: string | null; category: string; unit: string;
  price_cfa: number; stock: number; region: string | null; image_url: string | null;
  image_urls: string[]; is_active: boolean; cooperative_id: string | null;
  weight_kg: number | null;
  livestock_details: LivestockDetails | null;
};

function FarmerCms() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Listing>>({});
  const [creating, setCreating] = useState(false);
  const emptyNew: Partial<Listing> = { title: "", description: "", category: CATEGORIES[0], unit: "kg", price_cfa: 1000, stock: 10, weight_kg: 1, region: "", image_urls: [], is_active: true, livestock_details: null };
  const [newRow, setNewRow] = useState<Partial<Listing>>(emptyNew);

  const { data: listings = [] } = useQuery({
    queryKey: ["cms-listings", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("listings").select("*").eq("seller_id", user!.id).order("created_at", { ascending: false });
      return (data ?? []) as Listing[];
    },
  });

  const startEdit = (l: Listing) => { setEditing(l.id); setDraft(l); };
  const cancel = () => { setEditing(null); setDraft({}); };

  const validatePhotos = (imgs: string[], isActive: boolean): string | null => {
    if (imgs.length > 10) return "Maximum 10 photos par annonce";
    if (isActive && imgs.length < 5) return `Ajoutez au moins 5 photos (${imgs.length}/5)`;
    if (isActive && imgs.length > 10) return "Une annonce active doit contenir entre 5 et 10 photos";
    return null;
  };

  const save = async () => {
    if (!editing) return;
    if (!draft.title?.trim()) return toast.error("Titre requis");
    const imgs = (draft.image_urls ?? []) as string[];
    const err = validatePhotos(imgs, !!draft.is_active);
    if (err) return toast.error(err);
    const { error } = await supabase.from("listings").update({
      title: draft.title!, description: draft.description ?? null, category: draft.category!, unit: draft.unit!,
      price_cfa: Number(draft.price_cfa) || 0, stock: Number(draft.stock) || 0, region: draft.region ?? null,
      weight_kg: Math.max(0.01, Number(draft.weight_kg) || 1),
      livestock_details: draft.category === LIVESTOCK_CATEGORY ? (draft.livestock_details ?? {}) : null,
      image_urls: imgs, image_url: imgs[0] ?? null, is_active: !!draft.is_active,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Produit mis à jour"); cancel();
    qc.invalidateQueries({ queryKey: ["cms-listings"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
  };

  const create = async () => {
    if (!user || !newRow.title?.trim()) return toast.error("Titre requis");
    const imgs = (newRow.image_urls ?? []) as string[];
    const isActive = newRow.is_active ?? true;
    const err = validatePhotos(imgs, isActive);
    if (err) return toast.error(err);
    const { error } = await supabase.from("listings").insert({
      seller_id: user.id, title: newRow.title!, description: newRow.description ?? null,
      category: newRow.category!, unit: newRow.unit!, price_cfa: Number(newRow.price_cfa) || 0,
      stock: Number(newRow.stock) || 0, region: newRow.region ?? null,
      weight_kg: Math.max(0.01, Number(newRow.weight_kg) || 1),
      livestock_details: newRow.category === LIVESTOCK_CATEGORY ? (newRow.livestock_details ?? {}) : null,
      image_urls: imgs, image_url: imgs[0] ?? null,
      is_active: isActive,
    });
    if (error) return toast.error(error.message);
    toast.success("Produit publié"); setCreating(false); setNewRow(emptyNew);
    qc.invalidateQueries({ queryKey: ["cms-listings"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
  };


  const remove = async (id: string) => {
    if (!confirm("Supprimer ce produit ?")) return;
    await supabase.from("listings").delete().eq("id", id);
    toast.success("Supprimé");
    qc.invalidateQueries({ queryKey: ["cms-listings"] });
  };

  const toggleActive = async (l: Listing) => {
    await supabase.from("listings").update({ is_active: !l.is_active }).eq("id", l.id);
    qc.invalidateQueries({ queryKey: ["cms-listings"] });
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Mes produits ({listings.length})</h2>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>{creating ? "Annuler" : "Nouveau produit"}</Button>
      </div>

      {creating && <ListingForm value={newRow} onChange={setNewRow} onSubmit={create} submitLabel="Publier" />}

      {listings.length === 0 ? <p className="text-sm text-muted-foreground">Aucun produit.</p> : (
        <ul className="mt-4 divide-y divide-border">
          {listings.map((l) => (
            <li key={l.id} className="py-4">
              {editing === l.id ? (
                <div>
                  <ListingForm value={draft} onChange={setDraft} onSubmit={save} submitLabel="Enregistrer" />
                  <Button variant="ghost" size="sm" onClick={cancel} className="mt-2">Annuler</Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{l.title} {!l.is_active && <Badge variant="secondary" className="ml-2">Inactif</Badge>}</p>
                    <p className="text-xs text-muted-foreground">{l.category} · {l.stock} {l.unit} · {l.region ?? "—"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-primary">{fcfa(l.price_cfa)}/{l.unit}</span>
                    <div className="flex items-center gap-1"><Switch checked={l.is_active} onCheckedChange={() => toggleActive(l)} /></div>
                    <Button variant="ghost" size="icon" onClick={() => startEdit(l)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(l.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ListingForm({ value, onChange, onSubmit, submitLabel }: { value: Partial<Listing>; onChange: (v: Partial<Listing>) => void; onSubmit: () => void; submitLabel: string }) {
  const imgs = (value.image_urls ?? []) as string[];
  const canSubmit = !value.is_active || (imgs.length >= 5 && imgs.length <= 10);
  const isLivestock = value.category === LIVESTOCK_CATEGORY;
  const ls: LivestockDetails = value.livestock_details ?? {};
  const setLs = (patch: Partial<LivestockDetails>) => onChange({ ...value, livestock_details: { ...ls, ...patch } });
  return (
    <Card className="border-primary/30 bg-primary/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>Titre</Label><Input value={value.title ?? ""} onChange={(e) => onChange({ ...value, title: e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>Description</Label><Textarea rows={3} value={value.description ?? ""} onChange={(e) => onChange({ ...value, description: e.target.value })} placeholder={isLivestock ? "Ex : Chèvre de race sahélienne élevée à Ngaoundéré. Femelle de 2 ans, ~35 kg, vaccinée et vermifugée…" : undefined} /></div>
        <div><Label>Catégorie</Label>
          <Select value={value.category ?? CATEGORIES[0]} onValueChange={(v) => onChange({ ...value, category: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div><Label>Unité</Label><Input value={value.unit ?? "kg"} onChange={(e) => onChange({ ...value, unit: e.target.value })} placeholder={isLivestock ? "tête" : "kg"} /></div>
        <div><Label>Prix (FCFA)</Label><Input type="number" value={value.price_cfa ?? 0} onChange={(e) => onChange({ ...value, price_cfa: +e.target.value })} /></div>
        <div><Label>Quantité disponible</Label><Input type="number" value={value.stock ?? 0} onChange={(e) => onChange({ ...value, stock: +e.target.value })} /></div>
        <div>
          <Label>Poids par unité (kg) *</Label>
          <Input type="number" step="0.1" min="0.01"
            value={value.weight_kg ?? 1}
            onChange={(e) => onChange({ ...value, weight_kg: +e.target.value })} />
          <p className="mt-1 text-[11px] text-muted-foreground">Sert au calcul automatique des frais de livraison.</p>
        </div>
        <div><Label>Région</Label><Input value={value.region ?? ""} onChange={(e) => onChange({ ...value, region: e.target.value })} /></div>

        {isLivestock && (
          <div className="rounded-lg border border-primary/40 bg-background p-3 sm:col-span-2">
            <p className="mb-3 font-display text-sm font-bold text-primary">🐄 Fiche animal</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Espèce</Label>
                <Select value={ls.species ?? ""} onValueChange={(v) => setLs({ species: v })}>
                  <SelectTrigger><SelectValue placeholder="Bovin, ovin…" /></SelectTrigger>
                  <SelectContent>{LIVESTOCK_SPECIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Race</Label><Input value={ls.race ?? ""} onChange={(e) => setLs({ race: e.target.value })} placeholder="Ex : Sahélienne, Peuhl…" /></div>
              <div>
                <Label>Sexe</Label>
                <Select value={ls.sex ?? ""} onValueChange={(v) => setLs({ sex: v as any })}>
                  <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="M">Mâle</SelectItem>
                    <SelectItem value="F">Femelle</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Âge</Label><Input value={ls.age ?? ""} onChange={(e) => setLs({ age: e.target.value })} placeholder="Ex : 2 ans, 6 mois" /></div>
              <div><Label>Taille (cm, optionnel)</Label><Input type="number" value={ls.height_cm ?? ""} onChange={(e) => setLs({ height_cm: +e.target.value })} /></div>
              <div>
                <Label>Destination</Label>
                <Select value={ls.purpose ?? ""} onValueChange={(v) => setLs({ purpose: v })}>
                  <SelectTrigger><SelectValue placeholder="Repro, viande, lait…" /></SelectTrigger>
                  <SelectContent>{LIVESTOCK_PURPOSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2"><Label>Rendement (si applicable)</Label>
                <Input value={ls.yield_note ?? ""} onChange={(e) => setLs({ yield_note: e.target.value })}
                  placeholder="Ex : 5 L de lait/jour · 12 œufs/semaine" /></div>
              <div className="sm:col-span-2"><Label>État sanitaire</Label>
                <Input value={ls.health_status ?? ""} onChange={(e) => setLs({ health_status: e.target.value })}
                  placeholder="Ex : Bonne santé, sous surveillance vétérinaire" /></div>
              <div className="flex items-center gap-2"><Switch checked={!!ls.vaccinated} onCheckedChange={(v) => setLs({ vaccinated: v })} /><span className="text-sm">Vacciné</span></div>
              <div className="flex items-center gap-2"><Switch checked={!!ls.vaccine_book} onCheckedChange={(v) => setLs({ vaccine_book: v })} /><span className="text-sm">Carnet de vaccination</span></div>
              <div className="flex items-center gap-2"><Switch checked={!!ls.dewormed} onCheckedChange={(v) => setLs({ dewormed: v })} /><span className="text-sm">Vermifugé</span></div>
              <div className="flex items-center gap-2"><Switch checked={!!ls.delivery_available} onCheckedChange={(v) => setLs({ delivery_available: v })} /><span className="text-sm">Livraison possible</span></div>
              <div><Label>Département</Label><Input value={ls.department ?? ""} onChange={(e) => setLs({ department: e.target.value })} /></div>
              <div><Label>Commune</Label><Input value={ls.commune ?? ""} onChange={(e) => setLs({ commune: e.target.value })} /></div>
            </div>
          </div>
        )}

        <div className="sm:col-span-2">
          <Label className="mb-2 block">Photos du produit (5 à 10, 5 Mo max chacune)</Label>
          <ListingImageUploader
            value={imgs}
            onChange={(urls) => onChange({ ...value, image_urls: urls })}
            listingId={value.id}
          />
        </div>
        <div className="flex items-center gap-2 sm:col-span-2"><Switch checked={!!value.is_active} onCheckedChange={(v) => onChange({ ...value, is_active: v })} /><span className="text-sm">Actif (visible sur le marché)</span></div>
      </div>
      <Button className="mt-3" onClick={onSubmit} disabled={!canSubmit}>
        <Save className="mr-1 h-4 w-4" /> {submitLabel}
      </Button>
      {!canSubmit && (
        <p className="mt-2 text-xs text-amber-600">
          Ajoutez entre 5 et 10 photos avant de publier une annonce active.
        </p>
      )}
    </Card>
  );
}

/* ============ COOPERATIVE ============ */
type Coop = { id: string; name: string; description: string | null; region: string | null; country: string | null; logo_url: string | null; owner_id: string };

function CoopCms() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Coop>>({});
  const [creating, setCreating] = useState(false);
  const empty: Partial<Coop> = { name: "", description: "", region: "", country: "", logo_url: "" };
  const [newRow, setNewRow] = useState<Partial<Coop>>(empty);

  const { data: coops = [] } = useQuery({
    queryKey: ["cms-coops", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("cooperatives").select("*").eq("owner_id", user!.id).order("created_at", { ascending: false });
      return (data ?? []) as Coop[];
    },
  });

  const { data: requests = [] } = useQuery({
    queryKey: ["cms-coop-requests", user?.id, coops.map((c) => c.id).join(",")], enabled: !!user && coops.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_join_requests")
        .select("id, status, message, created_at, user_id, cooperative_id")
        .in("cooperative_id", coops.map((c) => c.id)).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const save = async () => {
    if (!editing || !draft.name) return;
    const { error } = await supabase.from("cooperatives").update({
      name: draft.name, description: draft.description ?? null, region: draft.region ?? null,
      country: draft.country ?? null, logo_url: draft.logo_url ?? null,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Coopérative mise à jour"); setEditing(null); setDraft({});
    qc.invalidateQueries({ queryKey: ["cms-coops"] });
  };

  const create = async () => {
    if (!user || !newRow.name?.trim()) return toast.error("Nom requis");
    const { error } = await supabase.from("cooperatives").insert({
      owner_id: user.id, name: newRow.name!, description: newRow.description ?? null,
      region: newRow.region ?? null, country: newRow.country ?? null, logo_url: newRow.logo_url ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success("Coopérative créée"); setCreating(false); setNewRow(empty);
    qc.invalidateQueries({ queryKey: ["cms-coops"] });
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer cette coopérative ?")) return;
    const { error } = await supabase.from("cooperatives").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Supprimée");
    qc.invalidateQueries({ queryKey: ["cms-coops"] });
  };

  const decide = async (id: string, status: "approved" | "rejected") => {
    const { error } = await supabase.from("cooperative_join_requests").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(status === "approved" ? "Approuvée" : "Rejetée");
    qc.invalidateQueries({ queryKey: ["cms-coop-requests"] });
  };

  return (
    <div className="grid gap-4">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Mes coopératives ({coops.length})</h2>
          <Button size="sm" onClick={() => setCreating((v) => !v)}>{creating ? "Annuler" : "Nouvelle"}</Button>
        </div>
        {creating && <CoopForm value={newRow} onChange={setNewRow} onSubmit={create} submitLabel="Créer" />}
        {coops.length === 0 ? <p className="text-sm text-muted-foreground">Aucune coopérative.</p> : (
          <ul className="mt-4 divide-y divide-border">
            {coops.map((c) => (
              <li key={c.id} className="py-4">
                {editing === c.id ? (
                  <>
                    <CoopForm value={draft} onChange={setDraft} onSubmit={save} submitLabel="Enregistrer" />
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(null); setDraft({}); }} className="mt-2">Annuler</Button>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link to="/cooperatives/$id" params={{ id: c.id }} className="font-medium hover:underline">{c.name}</Link>
                      <p className="text-xs text-muted-foreground">{[c.region, c.country].filter(Boolean).join(" · ") || "—"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="icon" onClick={() => { setEditing(c.id); setDraft(c); }}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => remove(c.id)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Demandes d'adhésion</h2>
        {requests.length === 0 ? <p className="text-sm text-muted-foreground">Aucune demande.</p> : (
          <ul className="divide-y divide-border">
            {(requests as { id: string; status: string; message: string | null; created_at: string; user_id: string; cooperative_id: string }[]).map((r) => {
              const coop = coops.find((c) => c.id === r.cooperative_id);
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{coop?.name ?? "—"} · <span className="text-muted-foreground">{r.user_id.slice(0, 8)}</span></p>
                    {r.message && <p className="mt-1 text-xs">{r.message}</p>}
                    <p className="text-xs text-muted-foreground">{dateShort(r.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{r.status}</Badge>
                    {r.status === "pending" && (
                      <>
                        <Button size="sm" onClick={() => decide(r.id, "approved")}><Check className="mr-1 h-4 w-4" /> Approuver</Button>
                        <Button size="sm" variant="outline" onClick={() => decide(r.id, "rejected")}><X className="mr-1 h-4 w-4" /> Rejeter</Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function CoopForm({ value, onChange, onSubmit, submitLabel }: { value: Partial<Coop>; onChange: (v: Partial<Coop>) => void; onSubmit: () => void; submitLabel: string }) {
  return (
    <Card className="border-primary/30 bg-primary/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>Nom</Label><Input value={value.name ?? ""} onChange={(e) => onChange({ ...value, name: e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>Description</Label><Textarea value={value.description ?? ""} onChange={(e) => onChange({ ...value, description: e.target.value })} /></div>
        <div><Label>Région</Label><Input value={value.region ?? ""} onChange={(e) => onChange({ ...value, region: e.target.value })} /></div>
        <div><Label>Pays</Label><Input value={value.country ?? ""} onChange={(e) => onChange({ ...value, country: e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>Logo URL</Label><Input value={value.logo_url ?? ""} onChange={(e) => onChange({ ...value, logo_url: e.target.value })} /></div>
      </div>
      <Button className="mt-3" onClick={onSubmit}><Save className="mr-1 h-4 w-4" /> {submitLabel}</Button>
    </Card>
  );
}

/* ============ TRANSFORMER ============ */
type Batch = { id: string; process_type: string; input_quantity: number; output_quantity: number; notes: string | null; created_at: string };

function TransformerCms() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Batch>>({});
  const [creating, setCreating] = useState(false);
  const empty: Partial<Batch> = { process_type: "séchage", input_quantity: 0, output_quantity: 0, notes: "" };
  const [newRow, setNewRow] = useState<Partial<Batch>>(empty);

  const { data: batches = [] } = useQuery({
    queryKey: ["cms-batches", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("processing_batches").select("*").eq("transformer_id", user!.id).order("created_at", { ascending: false });
      return (data ?? []) as Batch[];
    },
  });

  const save = async () => {
    if (!editing) return;
    const { error } = await supabase.from("processing_batches").update({
      process_type: draft.process_type!, input_quantity: Number(draft.input_quantity) || 0,
      output_quantity: Number(draft.output_quantity) || 0, notes: draft.notes ?? null,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Lot mis à jour"); setEditing(null); setDraft({});
    qc.invalidateQueries({ queryKey: ["cms-batches"] });
  };

  const create = async () => {
    if (!user) return;
    const { error } = await supabase.from("processing_batches").insert({
      transformer_id: user.id, process_type: newRow.process_type ?? "séchage",
      input_quantity: Number(newRow.input_quantity) || 0, output_quantity: Number(newRow.output_quantity) || 0,
      notes: newRow.notes ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success("Lot enregistré"); setCreating(false); setNewRow(empty);
    qc.invalidateQueries({ queryKey: ["cms-batches"] });
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer ce lot ?")) return;
    await supabase.from("processing_batches").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cms-batches"] });
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Lots de transformation ({batches.length})</h2>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>{creating ? "Annuler" : "Nouveau lot"}</Button>
      </div>
      {creating && <BatchForm value={newRow} onChange={setNewRow} onSubmit={create} submitLabel="Enregistrer" />}
      {batches.length === 0 ? <p className="text-sm text-muted-foreground">Aucun lot.</p> : (
        <ul className="mt-4 divide-y divide-border">
          {batches.map((b) => (
            <li key={b.id} className="py-4">
              {editing === b.id ? (
                <>
                  <BatchForm value={draft} onChange={setDraft} onSubmit={save} submitLabel="Enregistrer" />
                  <Button variant="ghost" size="sm" onClick={() => { setEditing(null); setDraft({}); }} className="mt-2">Annuler</Button>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{b.process_type}</p>
                    <p className="text-xs text-muted-foreground">{Number(b.input_quantity)}kg → {Number(b.output_quantity)}kg · {dateShort(b.created_at)}</p>
                    {b.notes && <p className="mt-1 text-xs">{b.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" onClick={() => { setEditing(b.id); setDraft(b); }}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(b.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function BatchForm({ value, onChange, onSubmit, submitLabel }: { value: Partial<Batch>; onChange: (v: Partial<Batch>) => void; onSubmit: () => void; submitLabel: string }) {
  return (
    <Card className="border-primary/30 bg-primary/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Type</Label><Input value={value.process_type ?? ""} onChange={(e) => onChange({ ...value, process_type: e.target.value })} /></div>
        <div><Label>Entrée (kg)</Label><Input type="number" value={value.input_quantity ?? 0} onChange={(e) => onChange({ ...value, input_quantity: +e.target.value })} /></div>
        <div><Label>Sortie (kg)</Label><Input type="number" value={value.output_quantity ?? 0} onChange={(e) => onChange({ ...value, output_quantity: +e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>Notes</Label><Textarea value={value.notes ?? ""} onChange={(e) => onChange({ ...value, notes: e.target.value })} /></div>
      </div>
      <Button className="mt-3" onClick={onSubmit}><Save className="mr-1 h-4 w-4" /> {submitLabel}</Button>
    </Card>
  );
}

/* ============ TRANSPORTER ============ */
type Ship = { id: string; pickup_location: string; dropoff_location: string; weight_kg: number | null; price_cfa: number; notes: string | null; status: string; requester_id: string; transporter_id: string | null; created_at: string };

function TransporterCms() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Ship>>({});
  const [creating, setCreating] = useState(false);
  const empty: Partial<Ship> = { pickup_location: "", dropoff_location: "", weight_kg: 0, price_cfa: 0, notes: "" };
  const [newRow, setNewRow] = useState<Partial<Ship>>(empty);

  const { data: mine = [] } = useQuery({
    queryKey: ["cms-shipments", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("shipments").select("*")
        .or(`requester_id.eq.${user!.id},transporter_id.eq.${user!.id}`)
        .order("created_at", { ascending: false });
      return (data ?? []) as Ship[];
    },
  });

  const save = async () => {
    if (!editing) return;
    const { error } = await supabase.from("shipments").update({
      pickup_location: draft.pickup_location!, dropoff_location: draft.dropoff_location!,
      weight_kg: draft.weight_kg ? Number(draft.weight_kg) : null, price_cfa: Number(draft.price_cfa) || 0,
      notes: draft.notes ?? null,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Livraison mise à jour"); setEditing(null); setDraft({});
    qc.invalidateQueries({ queryKey: ["cms-shipments"] });
  };

  const create = async () => {
    if (!user || !newRow.pickup_location || !newRow.dropoff_location) return toast.error("Lieux requis");
    const { error } = await supabase.from("shipments").insert({
      requester_id: user.id, pickup_location: newRow.pickup_location!, dropoff_location: newRow.dropoff_location!,
      weight_kg: newRow.weight_kg ? Number(newRow.weight_kg) : null, price_cfa: Number(newRow.price_cfa) || 0,
      notes: newRow.notes ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success("Demande créée"); setCreating(false); setNewRow(empty);
    qc.invalidateQueries({ queryKey: ["cms-shipments"] });
  };

  const setStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("shipments").update({ status: status as "open" | "accepted" | "in_transit" | "delivered" | "cancelled" }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["cms-shipments"] });
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer cette livraison ?")) return;
    await supabase.from("shipments").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cms-shipments"] });
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Mes livraisons ({mine.length})</h2>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>{creating ? "Annuler" : "Nouvelle demande"}</Button>
      </div>
      {creating && <ShipForm value={newRow} onChange={setNewRow} onSubmit={create} submitLabel="Envoyer" />}
      {mine.length === 0 ? <p className="text-sm text-muted-foreground">Aucune livraison.</p> : (
        <ul className="mt-4 divide-y divide-border">
          {mine.map((s) => {
            const isRequester = s.requester_id === user?.id;
            return (
              <li key={s.id} className="py-4">
                {editing === s.id ? (
                  <>
                    <ShipForm value={draft} onChange={setDraft} onSubmit={save} submitLabel="Enregistrer" />
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(null); setDraft({}); }} className="mt-2">Annuler</Button>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{s.pickup_location} → {s.dropoff_location}</p>
                      <p className="text-xs text-muted-foreground">{s.weight_kg ? `${s.weight_kg} kg · ` : ""}{fcfa(s.price_cfa)} · {isRequester ? "Demandeur" : "Transporteur"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Select value={s.status} onValueChange={(v) => setStatus(s.id, v)}>
                        <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {["open", "accepted", "in_transit", "delivered", "cancelled"].map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      {isRequester && s.status === "open" && (
                        <Button variant="ghost" size="icon" onClick={() => { setEditing(s.id); setDraft(s); }}><Pencil className="h-4 w-4" /></Button>
                      )}
                      {isRequester && <Button variant="ghost" size="icon" onClick={() => remove(s.id)}><Trash2 className="h-4 w-4" /></Button>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function ShipForm({ value, onChange, onSubmit, submitLabel }: { value: Partial<Ship>; onChange: (v: Partial<Ship>) => void; onSubmit: () => void; submitLabel: string }) {
  return (
    <Card className="border-primary/30 bg-primary/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Départ</Label><Input value={value.pickup_location ?? ""} onChange={(e) => onChange({ ...value, pickup_location: e.target.value })} /></div>
        <div><Label>Arrivée</Label><Input value={value.dropoff_location ?? ""} onChange={(e) => onChange({ ...value, dropoff_location: e.target.value })} /></div>
        <div><Label>Poids (kg)</Label><Input type="number" value={value.weight_kg ?? 0} onChange={(e) => onChange({ ...value, weight_kg: +e.target.value })} /></div>
        <div><Label>Prix (FCFA)</Label><Input type="number" value={value.price_cfa ?? 0} onChange={(e) => onChange({ ...value, price_cfa: +e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>Notes</Label><Textarea value={value.notes ?? ""} onChange={(e) => onChange({ ...value, notes: e.target.value })} /></div>
      </div>
      <Button className="mt-3" onClick={onSubmit}><Save className="mr-1 h-4 w-4" /> {submitLabel}</Button>
    </Card>
  );
}

/* ============ CUSTOMER ============ */
function CustomerCms() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: orders = [] } = useQuery({
    queryKey: ["cms-orders", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").eq("buyer_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const cancel = async (id: string) => {
    if (!confirm("Annuler cette commande ?")) return;
    const { error } = await supabase.from("orders").update({ status: "cancelled" }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Commande annulée");
    qc.invalidateQueries({ queryKey: ["cms-orders"] });
  };

  return (
    <Card className="p-5">
      <h2 className="mb-3 font-display text-lg font-bold">Mes commandes ({orders.length})</h2>
      {orders.length === 0 ? <p className="text-sm text-muted-foreground">Aucune commande.</p> : (
        <ul className="divide-y divide-border">
          {(orders as { id: string; status: string; total_cfa: number; created_at: string }[]).map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">Commande #{o.id.slice(0, 8)}</p>
                <p className="text-xs text-muted-foreground">{dateShort(o.created_at)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold">{fcfa(o.total_cfa)}</span>
                <Badge variant="outline">{o.status}</Badge>
                {o.status === "pending" && <Button size="sm" variant="outline" onClick={() => cancel(o.id)}>Annuler</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ============ ADMIN ============ */
type MarketPrice = { id: string; product: string; category: string | null; unit: string; region: string; price_fcfa: number; trend: string; source: string | null };
type Training = { id: string; title: string; description: string | null; category: string; duration_min: number | null; is_published: boolean; content_url: string | null };
type CatalogItem = {
  id: string; slug: string; name_fr: string; name_en: string | null; name_local: string | null;
  category: string; unit_default: string; image_url: string | null; image_urls: string[];
  description: string | null; reference_price_cfa: number | null; default_unit_label: string | null;
};

function AdminCatalog() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<CatalogItem>>({});
  const [filter, setFilter] = useState("");

  const { data: items = [] } = useQuery({
    queryKey: ["cms-catalog"],
    queryFn: async () => {
      const { data } = await supabase.from("product_catalog").select("*").order("name_fr");
      return (data ?? []) as CatalogItem[];
    },
  });

  const { data: publishedMap = {} } = useQuery({
    queryKey: ["cms-catalog-published", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("listings").select("id, product_catalog_id").eq("seller_id", user!.id).not("product_catalog_id", "is", null);
      const map: Record<string, string> = {};
      for (const r of data ?? []) if (r.product_catalog_id) map[r.product_catalog_id] = r.id;
      return map;
    },
  });

  const save = async () => {
    if (!editing) return;
    if (!draft.name_fr?.trim()) return toast.error("Nom FR requis");
    const { error } = await supabase.from("product_catalog").update({
      name_fr: draft.name_fr!, name_en: draft.name_en ?? null, name_local: draft.name_local ?? null,
      category: draft.category!, unit_default: draft.unit_default || "kg",
      description: draft.description ?? null,
      reference_price_cfa: draft.reference_price_cfa != null ? Number(draft.reference_price_cfa) : null,
      default_unit_label: draft.default_unit_label ?? null,
      image_urls: draft.image_urls ?? [], image_url: (draft.image_urls ?? [])[0] ?? null,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Produit enregistré"); setEditing(null); setDraft({});
    qc.invalidateQueries({ queryKey: ["cms-catalog"] });
  };

  const publish = async (item: CatalogItem) => {
    if (!user) return;
    const imgs = item.image_urls ?? [];
    if (imgs.length < 5) return toast.error(`Ajoutez au moins 5 photos (${imgs.length}/5) avant de publier sur le marché.`);
    if (!item.reference_price_cfa || item.reference_price_cfa < 1) return toast.error("Renseignez un prix de référence.");
    const existingId = publishedMap[item.id];
    const payload = {
      title: item.name_fr, description: item.description ?? null, category: item.category,
      unit: item.unit_default || "kg", price_cfa: item.reference_price_cfa, stock: 100,
      region: null as string | null, image_urls: imgs, image_url: imgs[0] ?? null,
      is_active: true, product_catalog_id: item.id,
    };
    if (existingId) {
      const { error } = await supabase.from("listings").update(payload).eq("id", existingId);
      if (error) return toast.error(error.message);
      toast.success("Fiche marché mise à jour");
    } else {
      const { error } = await supabase.from("listings").insert({ seller_id: user.id, ...payload });
      if (error) return toast.error(error.message);
      toast.success("Publié sur le marché");
    }
    qc.invalidateQueries({ queryKey: ["cms-catalog-published"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
  };

  const unpublish = async (item: CatalogItem) => {
    const existingId = publishedMap[item.id];
    if (!existingId) return;
    if (!confirm("Retirer la fiche du marché ?")) return;
    const { error } = await supabase.from("listings").update({ is_active: false }).eq("id", existingId);
    if (error) return toast.error(error.message);
    toast.success("Retirée du marché");
    qc.invalidateQueries({ queryKey: ["cms-catalog-published"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
  };

  const filtered = items.filter((i) => !filter || i.name_fr.toLowerCase().includes(filter.toLowerCase()) || i.slug.includes(filter.toLowerCase()));

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold">Catalogue produits ({items.length})</h2>
        <Input placeholder="Rechercher…" value={filter} onChange={(e) => setFilter(e.target.value)} className="max-w-xs" />
      </div>
      <ul className="divide-y divide-border">
        {filtered.map((it) => {
          const published = !!publishedMap[it.id];
          return (
            <li key={it.id} className="py-4">
              {editing === it.id ? (
                <div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><Label>Nom FR</Label><Input value={draft.name_fr ?? ""} onChange={(e) => setDraft({ ...draft, name_fr: e.target.value })} /></div>
                    <div><Label>Nom EN</Label><Input value={draft.name_en ?? ""} onChange={(e) => setDraft({ ...draft, name_en: e.target.value })} /></div>
                    <div><Label>Nom local</Label><Input value={draft.name_local ?? ""} onChange={(e) => setDraft({ ...draft, name_local: e.target.value })} /></div>
                    <div><Label>Catégorie</Label>
                      <Select value={draft.category ?? it.category} onValueChange={(v) => setDraft({ ...draft, category: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Unité par défaut</Label><Input value={draft.unit_default ?? "kg"} onChange={(e) => setDraft({ ...draft, unit_default: e.target.value })} /></div>
                    <div><Label>Libellé unité (affichage)</Label><Input value={draft.default_unit_label ?? ""} onChange={(e) => setDraft({ ...draft, default_unit_label: e.target.value })} placeholder="ex : sac 100 kg" /></div>
                    <div><Label>Prix de référence (FCFA)</Label><Input type="number" value={draft.reference_price_cfa ?? 0} onChange={(e) => setDraft({ ...draft, reference_price_cfa: +e.target.value })} /></div>
                    <div className="sm:col-span-2"><Label>Description</Label><Textarea rows={4} value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
                    <div className="sm:col-span-2">
                      <Label className="mb-2 block">Photos (5 à 10 pour publier sur le marché)</Label>
                      <ListingImageUploader value={draft.image_urls ?? []} onChange={(urls) => setDraft({ ...draft, image_urls: urls })} />
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button onClick={save}><Save className="mr-1 h-4 w-4" /> Enregistrer</Button>
                    <Button variant="ghost" onClick={() => { setEditing(null); setDraft({}); }}>Annuler</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="h-14 w-14 flex-shrink-0 overflow-hidden rounded bg-muted">
                    {it.image_url ? <img src={it.image_url} alt={it.name_fr} className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium flex items-center gap-2">
                      {it.name_fr}
                      {published && <Badge variant="secondary" className="text-xs">Publié</Badge>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {it.category} · {it.image_urls?.length ?? 0} photo(s) · {it.reference_price_cfa ? fcfa(it.reference_price_cfa) + "/" + (it.default_unit_label || it.unit_default) : "prix non défini"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" onClick={() => { setEditing(it.id); setDraft(it); }}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" onClick={() => publish(it)}>{published ? "Mettre à jour marché" : "Publier sur marché"}</Button>
                    {published && <Button size="sm" variant="outline" onClick={() => unpublish(it)}>Retirer</Button>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}


const ADMIN_TABS: { key: string; label: string }[] = [
  { key: "listings", label: "Annonces" },
  { key: "catalog", label: "Catalogue produits" },
  { key: "prices", label: "Prix marché" },
  { key: "coops", label: "Coopératives" },
  { key: "jobs", label: "Emplois" },
  { key: "trainings", label: "Formations" },
  { key: "alerts", label: "Alertes climat" },
  { key: "roles", label: "Rôles & focaux" },
];

function AdminCms() {
  return (
    <div className="space-y-4">
      <Card className="border-primary/30 bg-primary/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display text-lg font-bold flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary" />Console d'administration</p>
            <p className="text-sm text-muted-foreground">Modération de tout le contenu de la plateforme.</p>
          </div>
          <Button asChild><Link to="/admin">Ouvrir la console</Link></Button>
        </div>
      </Card>
      <Tabs defaultValue="listings">
        <TabsList className="flex-wrap h-auto">{ADMIN_TABS.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}</TabsList>
        <TabsContent value="listings" className="mt-4"><AdminListingsModeration /></TabsContent>
        <TabsContent value="catalog" className="mt-4"><AdminCatalog /></TabsContent>
        <TabsContent value="prices" className="mt-4"><AdminPrices /></TabsContent>
        <TabsContent value="coops" className="mt-4"><AdminCoops /></TabsContent>
        <TabsContent value="jobs" className="mt-4"><AdminJobs /></TabsContent>
        <TabsContent value="trainings" className="mt-4"><AdminTrainings /></TabsContent>
        <TabsContent value="alerts" className="mt-4"><AdminAlerts /></TabsContent>
        <TabsContent value="roles" className="mt-4">
          <Card className="p-5">
            <p className="mb-4 text-sm text-muted-foreground">Gérez les rôles utilisateurs et points focaux depuis leurs pages dédiées.</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild><Link to="/dashboard">Rôles utilisateurs</Link></Button>
              <Button asChild variant="outline"><Link to="/admin/focal-points">Points focaux</Link></Button>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AdminListingsModeration() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const { data: rows = [] } = useQuery({
    queryKey: ["cms-admin-listings"],
    queryFn: async () => (await supabase.from("listings")
      .select("id,title,category,price_cfa,unit,stock,is_active,region,seller_id,created_at")
      .order("created_at", { ascending: false }).limit(500)).data ?? [],
  });
  const toggle = async (id: string, val: boolean) => {
    await supabase.from("listings").update({ is_active: val }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["cms-admin-listings"] });
  };
  const remove = async (id: string) => {
    if (!confirm("Supprimer cette annonce ?")) return;
    await supabase.from("listings").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cms-admin-listings"] });
  };
  const filtered = q.trim() ? rows.filter((r: any) => (r.title + " " + (r.region ?? "")).toLowerCase().includes(q.toLowerCase())) : rows;
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Modération annonces ({filtered.length})</h2>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…" className="max-w-xs" />
      </div>
      <ul className="divide-y divide-border">
        {filtered.map((l: any) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{l.title} {!l.is_active && <Badge variant="secondary" className="ml-1">Inactif</Badge>}</p>
              <p className="text-xs text-muted-foreground">{l.category} · {l.stock} {l.unit} · {l.region ?? "—"} · vendeur {l.seller_id.slice(0, 8)}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-primary">{fcfa(l.price_cfa)}/{l.unit}</span>
              <Switch checked={l.is_active} onCheckedChange={(v) => toggle(l.id, v)} />
              <Button asChild variant="ghost" size="icon"><Link to="/listings/$id" params={{ id: l.id }}><ExternalLink className="h-4 w-4" /></Link></Button>
              <Button variant="ghost" size="icon" onClick={() => remove(l.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AdminCoops() {
  const qc = useQueryClient();
  const { data: rows = [] } = useQuery({
    queryKey: ["cms-admin-coops"],
    queryFn: async () => (await supabase.from("cooperatives")
      .select("id,name,entity_type,region,country,commission_pct,owner_id,created_at")
      .order("created_at", { ascending: false })).data ?? [],
  });
  const remove = async (id: string) => {
    if (!confirm("Supprimer cette coopérative ?")) return;
    await supabase.from("cooperatives").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cms-admin-coops"] });
  };
  return (
    <Card className="p-5">
      <h2 className="mb-3 font-display text-lg font-bold">Coopératives / GIC ({rows.length})</h2>
      <ul className="divide-y divide-border">
        {rows.map((c: any) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{c.name} <Badge variant="secondary" className="ml-1">{c.entity_type ?? "coop"}</Badge></p>
              <p className="text-xs text-muted-foreground">{[c.region, c.country].filter(Boolean).join(", ") || "—"} · commission {c.commission_pct ?? 0}%</p>
            </div>
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="icon"><Link to="/cooperatives/$id" params={{ id: c.id }}><ExternalLink className="h-4 w-4" /></Link></Button>
              <Button variant="ghost" size="icon" onClick={() => remove(c.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type JobRow = {
  id: string; title: string; description: string | null; category: string;
  location: string | null; salary_cfa: number | null; status: string; poster_id: string; created_at: string;
};

function JobForm({ value, onChange, onSubmit, submitLabel }: { value: Partial<JobRow>; onChange: (v: Partial<JobRow>) => void; onSubmit: () => void; submitLabel: string }) {
  return (
    <Card className="border-primary/30 bg-primary/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>Titre</Label><Input value={value.title ?? ""} onChange={(e) => onChange({ ...value, title: e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>Description</Label><Textarea value={value.description ?? ""} onChange={(e) => onChange({ ...value, description: e.target.value })} /></div>
        <div><Label>Catégorie</Label><Input value={value.category ?? ""} onChange={(e) => onChange({ ...value, category: e.target.value })} /></div>
        <div><Label>Lieu</Label><Input value={value.location ?? ""} onChange={(e) => onChange({ ...value, location: e.target.value })} /></div>
        <div><Label>Salaire (FCFA)</Label><Input type="number" value={value.salary_cfa ?? 0} onChange={(e) => onChange({ ...value, salary_cfa: +e.target.value })} /></div>
        <div><Label>Statut</Label>
          <Select value={value.status ?? "open"} onValueChange={(v) => onChange({ ...value, status: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Ouvert</SelectItem>
              <SelectItem value="closed">Fermé</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <Button className="mt-3" onClick={onSubmit}><Save className="mr-1 h-4 w-4" /> {submitLabel}</Button>
    </Card>
  );
}

function AdminJobs() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const emptyJob: Partial<JobRow> = { title: "", description: "", category: "agriculture", location: "", salary_cfa: 0, status: "open" };
  const [creating, setCreating] = useState(false);
  const [newRow, setNewRow] = useState<Partial<JobRow>>(emptyJob);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<JobRow>>({});
  const [openApps, setOpenApps] = useState<string | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ["cms-admin-jobs"],
    queryFn: async () => ((await supabase.from("jobs")
      .select("id,title,description,category,location,salary_cfa,status,poster_id,created_at")
      .order("created_at", { ascending: false })).data ?? []) as JobRow[],
  });

  const { data: apps = [] } = useQuery({
    queryKey: ["cms-admin-job-apps"],
    queryFn: async () => ((await supabase.from("job_applications")
      .select("id,job_id,applicant_id,message,status,created_at")
      .order("created_at", { ascending: false })).data ?? []) as {
        id: string; job_id: string; applicant_id: string; message: string | null; status: string; created_at: string;
      }[],
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["cms-admin-jobs"] });
    qc.invalidateQueries({ queryKey: ["cms-admin-job-apps"] });
  };

  const create = async () => {
    if (!user) return;
    if (!newRow.title?.trim()) return toast.error("Titre requis");
    const { error } = await supabase.from("jobs").insert({
      poster_id: user.id, title: newRow.title!, description: newRow.description ?? null,
      category: newRow.category || "agriculture", location: newRow.location ?? null,
      salary_cfa: newRow.salary_cfa || null, status: (newRow.status ?? "open") as "open" | "closed",
    });
    if (error) return toast.error(error.message);
    toast.success("Offre créée"); setCreating(false); setNewRow(emptyJob); refresh();
  };

  const save = async () => {
    if (!editing) return;
    const { error } = await supabase.from("jobs").update({
      title: draft.title!, description: draft.description ?? null, category: draft.category!,
      location: draft.location ?? null, salary_cfa: draft.salary_cfa || null,
      status: (draft.status ?? "open") as "open" | "closed",
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Offre mise à jour"); setEditing(null); setDraft({}); refresh();
  };

  const setStatus = async (id: string, status: "open" | "closed") => {
    await supabase.from("jobs").update({ status }).eq("id", id);
    refresh();
  };

  const setAppStatus = async (id: string, status: "pending" | "accepted" | "rejected") => {
    const { error } = await supabase.from("job_applications").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer cette offre ?")) return;
    await supabase.from("jobs").delete().eq("id", id);
    refresh();
  };

  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Offres d'emploi ({rows.length})</h2>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>{creating ? "Annuler" : "Nouvelle offre"}</Button>
      </div>
      <JobDocImporter onPublished={refresh} />
      {creating && <JobForm value={newRow} onChange={setNewRow} onSubmit={create} submitLabel="Publier" />}
      <ul className="mt-2 divide-y divide-border">
        {rows.map((j) => {
          const jobApps = apps.filter((a) => a.job_id === j.id);
          return (
            <li key={j.id} className="py-3">
              {editing === j.id ? (
                <>
                  <JobForm value={draft} onChange={setDraft} onSubmit={save} submitLabel="Enregistrer" />
                  <Button variant="ghost" size="sm" className="mt-2" onClick={() => { setEditing(null); setDraft({}); }}>Annuler</Button>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{j.title} <Badge variant="secondary" className="ml-1">{j.status}</Badge></p>
                    <p className="text-xs text-muted-foreground">
                      {j.category} · {j.location ?? "—"} · {j.salary_cfa ? fcfa(j.salary_cfa) : "—"} · {dateShort(j.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setOpenApps(openApps === j.id ? null : j.id)}>
                      Candidatures ({jobApps.length})
                    </Button>
                    <Select value={j.status} onValueChange={(v) => setStatus(j.id, v as "open" | "closed")}>
                      <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Ouvert</SelectItem>
                        <SelectItem value="closed">Fermé</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button variant="ghost" size="icon" onClick={() => { setEditing(j.id); setDraft(j); }}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(j.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
              {openApps === j.id && (
                <ul className="mt-3 space-y-2 rounded-lg border border-border bg-muted/40 p-3">
                  {jobApps.length === 0 && <li className="text-xs text-muted-foreground">Aucune candidature.</li>}
                  {jobApps.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{a.applicant_id.slice(0, 8)} · <Badge variant="outline">{a.status}</Badge></p>
                        {a.message && <p className="text-muted-foreground">{a.message}</p>}
                        <p className="text-muted-foreground">{dateShort(a.created_at)}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="secondary" onClick={() => setAppStatus(a.id, "accepted")}><Check className="h-3 w-3" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => setAppStatus(a.id, "rejected")}><X className="h-3 w-3" /></Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

type ClimateAlert = {
  id: string; region: string; title: string; message: string;
  severity: "info" | "warning" | "critical";
  starts_at: string; ends_at: string | null;
};

const SEVERITIES: { value: ClimateAlert["severity"]; label: string }[] = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Attention" },
  { value: "critical", label: "Critique" },
];

const toLocalInput = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");

export function AdminAlerts() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sevFilter, setSevFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [importing, setImporting] = useState(false);
  const empty = { region: "", title: "", message: "", severity: "info", ends_at: "" };
  const [draft, setDraft] = useState<any>(empty);

  const { data: rows = [] } = useQuery({
    queryKey: ["cms-admin-alerts"],
    queryFn: async () => ((await supabase.from("climate_alerts")
      .select("*").order("starts_at", { ascending: false }).limit(300)).data ?? []) as ClimateAlert[],
  });

  const { data: regions = [] } = useQuery({
    queryKey: ["cms-geo-regions"],
    queryFn: async () => ((await supabase.from("geo_regions").select("name").order("name")).data ?? []) as { name: string }[],
  });

  const isActive = (a: ClimateAlert) => !a.ends_at || new Date(a.ends_at).getTime() > Date.now();

  const filtered = rows.filter((a) => {
    if (sevFilter !== "all" && a.severity !== sevFilter) return false;
    if (statusFilter === "active" && !isActive(a)) return false;
    if (statusFilter === "frozen" && isActive(a)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${a.title} ${a.region} ${a.message}`.toLowerCase().includes(q);
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["cms-admin-alerts"] });

  const create = async () => {
    if (!user || !draft.region?.trim() || !draft.title?.trim()) return toast.error("Région et titre requis");
    const { error } = await supabase.from("climate_alerts").insert({
      created_by: user.id, region: draft.region, title: draft.title, message: draft.message ?? "",
      severity: draft.severity ?? "info", ends_at: draft.ends_at ? new Date(draft.ends_at).toISOString() : null,
    });
    if (error) return toast.error(error.message);
    toast.success("Alerte publiée"); setCreating(false); setDraft(empty); refresh();
  };

  const startEdit = (a: ClimateAlert) => {
    setEditing(a.id);
    setDraft({ region: a.region, title: a.title, message: a.message ?? "", severity: a.severity, ends_at: toLocalInput(a.ends_at) });
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!draft.region?.trim() || !draft.title?.trim()) return toast.error("Région et titre requis");
    const { error } = await supabase.from("climate_alerts").update({
      region: draft.region, title: draft.title, message: draft.message ?? "",
      severity: draft.severity, ends_at: draft.ends_at ? new Date(draft.ends_at).toISOString() : null,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Alerte mise à jour"); setEditing(null); setDraft(empty); refresh();
  };

  const endNow = async (id: string) => {
    const { error } = await supabase.from("climate_alerts").update({ ends_at: new Date().toISOString() }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Alerte gelée (clôturée)"); refresh();
  };

  const reopen = async (id: string) => {
    const { error } = await supabase.from("climate_alerts").update({ ends_at: null, starts_at: new Date().toISOString() }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Alerte réactivée"); refresh();
  };

  const duplicate = async (a: ClimateAlert) => {
    if (!user) return;
    const { error } = await supabase.from("climate_alerts").insert({
      created_by: user.id, region: a.region, title: `${a.title} (copie)`,
      message: a.message ?? "", severity: a.severity, ends_at: null,
    });
    if (error) return toast.error(error.message);
    toast.success("Alerte dupliquée"); refresh();
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer cette alerte ?")) return;
    const { error } = await supabase.from("climate_alerts").delete().eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const exportRows = () => filtered.map((a) => ({
    region: a.region, titre: a.title, message: a.message ?? "", severite: a.severity,
    debut: a.starts_at, fin: a.ends_at ?? "", statut: isActive(a) ? "active" : "terminée",
  }));

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setImporting(true);
    try {
      const sheet = await parseSheetFile(file);
      const payload = sheet.map((r) => {
        const sev = (r["severite"] ?? r["sévérité"] ?? r["severity"] ?? "info").toLowerCase();
        const fin = r["fin"] ?? r["ends_at"] ?? "";
        return {
          created_by: user.id,
          region: r["region"] ?? r["région"] ?? "",
          title: r["titre"] ?? r["title"] ?? "",
          message: r["message"] ?? "",
          severity: (["info", "warning", "critical"].includes(sev) ? sev : "info") as ClimateAlert["severity"],
          ends_at: fin ? new Date(fin).toISOString() : null,
        };
      }).filter((r) => r.region && r.title);
      if (payload.length === 0) throw new Error("Aucune ligne valide (colonnes: region, titre, message, severite, fin)");
      const { error } = await supabase.from("climate_alerts").insert(payload);
      if (error) throw new Error(error.message);
      toast.success(`${payload.length} alerte(s) importée(s)`);
      refresh();
    } catch (err: any) {
      toast.error(err?.message ?? "Import impossible");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  const form = (
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Label>Région</Label>
        <Select value={draft.region} onValueChange={(v) => setDraft({ ...draft, region: v })}>
          <SelectTrigger><SelectValue placeholder="Choisir une région" /></SelectTrigger>
          <SelectContent>
            {regions.map((r) => <SelectItem key={r.name} value={r.name}>{r.name}</SelectItem>)}
            <SelectItem value="National">National</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div><Label>Sévérité</Label>
        <Select value={draft.severity} onValueChange={(v) => setDraft({ ...draft, severity: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{SEVERITIES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="sm:col-span-2"><Label>Titre</Label><Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
      <div className="sm:col-span-2"><Label>Message</Label><Textarea rows={3} value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} /></div>
      <div><Label>Fin (optionnel)</Label><Input type="datetime-local" value={draft.ends_at} onChange={(e) => setDraft({ ...draft, ends_at: e.target.value })} /></div>
    </div>
  );

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Alertes climat ({filtered.length}/{rows.length})</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => downloadTemplate(["region", "titre", "message", "severite", "fin"], "modele-alertes-climat.xlsx")}>
            <Download className="mr-1 h-4 w-4" />Modèle
          </Button>
          <Button size="sm" variant="outline" disabled={filtered.length === 0} onClick={() => exportCsv(exportRows(), "alertes-climat.csv")}>
            <Download className="mr-1 h-4 w-4" />CSV
          </Button>
          <Button size="sm" variant="outline" disabled={filtered.length === 0} onClick={() => exportXlsx(exportRows(), "alertes-climat.xlsx", "Alertes")}>
            <Download className="mr-1 h-4 w-4" />Excel
          </Button>
          <Button size="sm" variant="outline" asChild disabled={importing}>
            <label className="cursor-pointer">
              <Upload className="mr-1 h-4 w-4" />{importing ? "Import…" : "Importer"}
              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={onImport} />
            </label>
          </Button>
          <Button size="sm" onClick={() => { setEditing(null); setDraft(empty); setCreating((v) => !v); }}>
            {creating ? "Annuler" : "Nouvelle alerte"}
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Rechercher (titre, région…)" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={sevFilter} onValueChange={setSevFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes sévérités</SelectItem>
            {SEVERITIES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous statuts</SelectItem>
            <SelectItem value="active">Actives</SelectItem>
            <SelectItem value="frozen">Gelées</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {creating && (
        <Card className="mb-4 border-primary/30 bg-primary/5 p-4">
          {form}
          <Button className="mt-3" onClick={create}><Save className="mr-1 h-4 w-4" />Publier</Button>
        </Card>
      )}

      <ClimateBulletinImporter regions={regions.map((r) => r.name)} onPublished={refresh} />

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Aucune alerte.</p>
      ) : (
        <ul className="divide-y divide-border">
          {filtered.map((a) => (
            <li key={a.id} className="py-3">
              {editing === a.id ? (
                <Card className="border-primary/30 bg-primary/5 p-4">
                  {form}
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" onClick={saveEdit}><Save className="mr-1 h-4 w-4" />Enregistrer</Button>
                    <Button size="sm" variant="ghost" onClick={() => { setEditing(null); setDraft(empty); }}><X className="mr-1 h-4 w-4" />Annuler</Button>
                  </div>
                </Card>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {a.title}
                      <Badge variant={a.severity === "critical" ? "destructive" : "secondary"} className="ml-2">{a.severity}</Badge>
                      <Badge variant={isActive(a) ? "default" : "outline"} className="ml-1">{isActive(a) ? "active" : "gelée"}</Badge>
                    </p>
                    <p className="text-xs text-muted-foreground">{a.region} · {dateShort(a.starts_at)}{a.ends_at ? ` → ${dateShort(a.ends_at)}` : ""}</p>
                    {a.message && <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{a.message}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => { setCreating(false); startEdit(a); }}><Pencil className="mr-1 h-4 w-4" />Modifier</Button>
                    {isActive(a)
                      ? <Button variant="ghost" size="sm" onClick={() => endNow(a.id)}><Check className="mr-1 h-4 w-4" />Geler</Button>
                      : <Button variant="ghost" size="sm" onClick={() => reopen(a.id)}><Check className="mr-1 h-4 w-4" />Réactiver</Button>}
                    <Button variant="ghost" size="sm" onClick={() => duplicate(a)}>Dupliquer</Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(a.id)} aria-label="Supprimer"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AdminPrices() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<MarketPrice>>({});
  const [creating, setCreating] = useState(false);
  const empty: Partial<MarketPrice> = { product: "", category: CATEGORIES[0], unit: "kg", region: "", price_fcfa: 0, trend: "stable", source: "" };
  const [newRow, setNewRow] = useState<Partial<MarketPrice>>(empty);

  const { data: prices = [] } = useQuery({
    queryKey: ["cms-prices"],
    queryFn: async () => {
      const { data } = await supabase.from("market_prices").select("*").order("recorded_at", { ascending: false }).limit(200);
      return (data ?? []) as MarketPrice[];
    },
  });

  const save = async () => {
    if (!editing) return;
    const { error } = await supabase.from("market_prices").update({
      product: draft.product!, category: draft.category ?? null, unit: draft.unit!, region: draft.region!,
      price_fcfa: Number(draft.price_fcfa) || 0, trend: draft.trend!, source: draft.source ?? null,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Prix mis à jour"); setEditing(null); setDraft({});
    qc.invalidateQueries({ queryKey: ["cms-prices"] });
  };

  const create = async () => {
    if (!user || !newRow.product?.trim() || !newRow.region?.trim()) return toast.error("Produit et région requis");
    const { error } = await supabase.from("market_prices").insert({
      created_by: user.id, product: newRow.product!, category: newRow.category ?? null, unit: newRow.unit ?? "kg",
      region: newRow.region!, price_fcfa: Number(newRow.price_fcfa) || 0, trend: newRow.trend ?? "stable", source: newRow.source ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success("Prix ajouté"); setCreating(false); setNewRow(empty);
    qc.invalidateQueries({ queryKey: ["cms-prices"] });
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer ?")) return;
    await supabase.from("market_prices").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cms-prices"] });
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Prix marché ({prices.length})</h2>
        <Button size="sm" onClick={() => setCreating((v) => !v)}>{creating ? "Annuler" : "Nouveau prix"}</Button>
      </div>
      {creating && <PriceForm value={newRow} onChange={setNewRow} onSubmit={create} submitLabel="Ajouter" />}
      <ul className="mt-4 divide-y divide-border">
        {prices.map((p) => (
          <li key={p.id} className="py-3">
            {editing === p.id ? (
              <>
                <PriceForm value={draft} onChange={setDraft} onSubmit={save} submitLabel="Enregistrer" />
                <Button variant="ghost" size="sm" onClick={() => { setEditing(null); setDraft({}); }} className="mt-2">Annuler</Button>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{p.product} <span className="text-xs text-muted-foreground">({p.region})</span></p>
                  <p className="text-xs text-muted-foreground">{p.category ?? "—"} · {p.trend} · {p.source ?? "—"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold">{fcfa(p.price_fcfa)}/{p.unit}</span>
                  <Button variant="ghost" size="icon" onClick={() => { setEditing(p.id); setDraft(p); }}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(p.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PriceForm({ value, onChange, onSubmit, submitLabel }: { value: Partial<MarketPrice>; onChange: (v: Partial<MarketPrice>) => void; onSubmit: () => void; submitLabel: string }) {
  return (
    <Card className="border-primary/30 bg-primary/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Produit</Label><Input value={value.product ?? ""} onChange={(e) => onChange({ ...value, product: e.target.value })} /></div>
        <div><Label>Région</Label><Input value={value.region ?? ""} onChange={(e) => onChange({ ...value, region: e.target.value })} /></div>
        <div><Label>Catégorie</Label>
          <Select value={value.category ?? CATEGORIES[0]} onValueChange={(v) => onChange({ ...value, category: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div><Label>Unité</Label><Input value={value.unit ?? "kg"} onChange={(e) => onChange({ ...value, unit: e.target.value })} /></div>
        <div><Label>Prix (FCFA)</Label><Input type="number" value={value.price_fcfa ?? 0} onChange={(e) => onChange({ ...value, price_fcfa: +e.target.value })} /></div>
        <div><Label>Tendance</Label>
          <Select value={value.trend ?? "stable"} onValueChange={(v) => onChange({ ...value, trend: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{["up", "down", "stable"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2"><Label>Source</Label><Input value={value.source ?? ""} onChange={(e) => onChange({ ...value, source: e.target.value })} /></div>
      </div>
      <Button className="mt-3" onClick={onSubmit}><Save className="mr-1 h-4 w-4" /> {submitLabel}</Button>
    </Card>
  );
}

function AdminTrainings() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Training>>({});
  const [creating, setCreating] = useState(false);
  const empty: Partial<Training> = { title: "", description: "", category: CATEGORIES[0], duration_min: 30, is_published: true, content_url: "" };
  const [newRow, setNewRow] = useState<Partial<Training>>(empty);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [importing, setImporting] = useState(false);

  const { user } = useAuth();
  const { data: modules = [] } = useQuery({
    queryKey: ["cms-trainings"],
    queryFn: async () => {
      const { data } = await supabase.from("training_modules").select("id,title,description,category,duration_min,is_published,content_url").order("created_at", { ascending: false });
      return (data ?? []) as Training[];
    },
  });

  const { data: enrollments = [] } = useQuery({
    queryKey: ["cms-trainings-enroll"],
    queryFn: async () => ((await supabase.from("training_enrollments")
      .select("id,module_id,completed_at")).data ?? []) as { id: string; module_id: string; completed_at: string | null }[],
  });

  const save = async () => {
    if (!editing) return;
    const { error } = await supabase.from("training_modules").update({
      title: draft.title!, description: draft.description ?? null, category: draft.category!,
      duration_min: Number(draft.duration_min) || 0, is_published: !!draft.is_published,
      content_url: draft.content_url || null,
    }).eq("id", editing);
    if (error) return toast.error(error.message);
    toast.success("Formation mise à jour"); setEditing(null); setDraft({});
    qc.invalidateQueries({ queryKey: ["cms-trainings"] });
  };

  const create = async () => {
    if (!user) return;
    if (!newRow.title?.trim()) return toast.error("Titre requis");
    const { error } = await supabase.from("training_modules").insert({
      author_id: user.id, title: newRow.title!, description: newRow.description ?? null,
      category: newRow.category!, duration_min: Number(newRow.duration_min) || 0,
      is_published: newRow.is_published ?? true, content_url: newRow.content_url || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Formation créée"); setCreating(false); setNewRow(empty);
    qc.invalidateQueries({ queryKey: ["cms-trainings"] });
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer ?")) return;
    await supabase.from("training_modules").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["cms-trainings"] });
  };

  const duplicate = async (m: Training) => {
    if (!user) return;
    const { error } = await supabase.from("training_modules").insert({
      author_id: user.id, title: `${m.title} (copie)`, description: m.description ?? null,
      category: m.category, duration_min: m.duration_min ?? 0, is_published: false, content_url: m.content_url || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Formation dupliquée (gelée)");
    qc.invalidateQueries({ queryKey: ["cms-trainings"] });
  };

  const filtered = modules.filter((m) => {
    if (catFilter !== "all" && m.category !== catFilter) return false;
    if (stateFilter === "published" && !m.is_published) return false;
    if (stateFilter === "frozen" && m.is_published) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${m.title} ${m.category} ${m.description ?? ""}`.toLowerCase().includes(q);
  });

  const exportRows = () => filtered.map((m) => ({
    titre: m.title, description: m.description ?? "", categorie: m.category,
    duree_min: m.duration_min ?? 0, url: m.content_url ?? "",
    statut: m.is_published ? "publiée" : "gelée",
    inscrits: enrollments.filter((e) => e.module_id === m.id).length,
  }));

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setImporting(true);
    try {
      const sheet = await parseSheetFile(file);
      const payload = sheet.map((r) => ({
        author_id: user.id,
        title: r["titre"] ?? r["title"] ?? "",
        description: r["description"] ?? null,
        category: r["categorie"] ?? r["catégorie"] ?? r["category"] ?? CATEGORIES[0]!,
        duration_min: Number(r["duree_min"] ?? r["duree"] ?? r["duration_min"] ?? 0) || 0,
        content_url: r["url"] ?? r["content_url"] ?? null,
        is_published: false,
      })).filter((r) => r.title);
      if (payload.length === 0) throw new Error("Aucune ligne valide (colonnes: titre, description, categorie, duree_min, url)");
      const { error } = await supabase.from("training_modules").insert(payload);
      if (error) throw new Error(error.message);
      toast.success(`${payload.length} formation(s) importée(s) — gelées, à publier`);
      qc.invalidateQueries({ queryKey: ["cms-trainings"] });
    } catch (err: any) {
      toast.error(err?.message ?? "Import impossible");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Formations ({filtered.length}/{modules.length})</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => downloadTemplate(["titre", "description", "categorie", "duree_min", "url"], "modele-formations.xlsx")}>
            <Download className="mr-1 h-4 w-4" />Modèle
          </Button>
          <Button size="sm" variant="outline" disabled={filtered.length === 0} onClick={() => exportCsv(exportRows(), "formations.csv")}>
            <Download className="mr-1 h-4 w-4" />CSV
          </Button>
          <Button size="sm" variant="outline" disabled={filtered.length === 0} onClick={() => exportXlsx(exportRows(), "formations.xlsx", "Formations")}>
            <Download className="mr-1 h-4 w-4" />Excel
          </Button>
          <Button size="sm" variant="outline" asChild disabled={importing}>
            <label className="cursor-pointer">
              <Upload className="mr-1 h-4 w-4" />{importing ? "Import…" : "Importer"}
              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={onImport} />
            </label>
          </Button>
          <Button size="sm" onClick={() => setCreating((v) => !v)}>{creating ? "Annuler" : "Nouvelle formation"}</Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Rechercher (titre, catégorie…)" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes catégories</SelectItem>
            {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={stateFilter} onValueChange={setStateFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous statuts</SelectItem>
            <SelectItem value="published">Publiées</SelectItem>
            <SelectItem value="frozen">Gelées</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <TrainingDocImporter onPublished={() => qc.invalidateQueries({ queryKey: ["cms-trainings"] })} />
      {creating && <TrainingForm value={newRow} onChange={setNewRow} onSubmit={create} submitLabel="Publier" />}
      {filtered.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Aucune formation.</p>}
      <ul className="mt-4 divide-y divide-border">
        {filtered.map((m) => (
          <li key={m.id} className="py-3">
            {editing === m.id ? (
              <>
                <TrainingForm value={draft} onChange={setDraft} onSubmit={save} submitLabel="Enregistrer" />
                <Button variant="ghost" size="sm" onClick={() => { setEditing(null); setDraft({}); }} className="mt-2">Annuler</Button>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{m.title} <Badge variant={m.is_published ? "default" : "secondary"} className="ml-2">{m.is_published ? "publiée" : "gelée"}</Badge></p>
                  <p className="text-xs text-muted-foreground">
                    {m.category} · {m.duration_min ?? 0} min · {enrollments.filter((e) => e.module_id === m.id).length} inscrit(s)
                    {" · "}{enrollments.filter((e) => e.module_id === m.id && e.completed_at).length} terminé(s)
                  </p>
                  {m.content_url && <p className="truncate text-xs text-muted-foreground">{m.content_url}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Switch checked={m.is_published} onCheckedChange={async (v) => {
                      const { error } = await supabase.from("training_modules").update({ is_published: v }).eq("id", m.id);
                      if (error) return toast.error(error.message);
                      toast.success(v ? "Formation publiée" : "Formation gelée");
                      qc.invalidateQueries({ queryKey: ["cms-trainings"] });
                    }} />
                    {m.is_published ? "En ligne" : "Gelée"}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => { setCreating(false); setEditing(m.id); setDraft(m); }}><Pencil className="mr-1 h-4 w-4" />Modifier</Button>
                  <Button variant="ghost" size="sm" onClick={() => duplicate(m)}>Dupliquer</Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(m.id)} aria-label="Supprimer"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function TrainingForm({ value, onChange, onSubmit, submitLabel }: { value: Partial<Training>; onChange: (v: Partial<Training>) => void; onSubmit: () => void; submitLabel: string }) {
  return (
    <Card className="border-primary/30 bg-primary/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>Titre</Label><Input value={value.title ?? ""} onChange={(e) => onChange({ ...value, title: e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>Description</Label><Textarea value={value.description ?? ""} onChange={(e) => onChange({ ...value, description: e.target.value })} /></div>
        <div><Label>Catégorie</Label>
          <Select value={value.category ?? CATEGORIES[0]} onValueChange={(v) => onChange({ ...value, category: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div><Label>Durée (min)</Label><Input type="number" value={value.duration_min ?? 0} onChange={(e) => onChange({ ...value, duration_min: +e.target.value })} /></div>
        <div className="sm:col-span-2"><Label>URL contenu (YouTube, TikTok, PDF…)</Label><Input value={value.content_url ?? ""} onChange={(e) => onChange({ ...value, content_url: e.target.value })} placeholder="https://..." /></div>
        <div className="flex items-center gap-2 sm:col-span-2"><Switch checked={!!value.is_published} onCheckedChange={(v) => onChange({ ...value, is_published: v })} /><span className="text-sm">Publié</span></div>
      </div>
      <Button className="mt-3" onClick={onSubmit}><Save className="mr-1 h-4 w-4" /> {submitLabel}</Button>
    </Card>
  );
}

// eslint keeps unused ref happy
void ({} as AppRole);

/* ---------------- Bulletin climatique : téléversement PDF + analyse IA ---------------- */

type DraftAlert = ParsedClimateAlert & { include: boolean };

function ClimateBulletinImporter({ regions, onPublished }: { regions: string[]; onPublished: () => void }) {
  const { user } = useAuth();
  const analyze = useServerFn(analyzeClimateBulletin);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [period, setPeriod] = useState("");
  const [drafts, setDrafts] = useState<DraftAlert[]>([]);
  const [open, setOpen] = useState<number | null>(0);
  const [publishing, setPublishing] = useState(false);

  const regionOptions = [...regions, "National"];

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) return toast.error("Fichier trop lourd (max 12 Mo)");
    setBusy(true);
    setFileName(file.name);
    try {
      const dataUrl: string = await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error("Lecture impossible"));
        fr.readAsDataURL(file);
      });
      const res = await analyze({ data: { filename: file.name, data_url: dataUrl } });
      if (!res.alerts.length) throw new Error("Aucune alerte détectée dans ce document");
      setPeriod(res.period);
      setDrafts(res.alerts.map((a) => ({ ...a, include: true })));
      setOpen(0);
      toast.success(`${res.alerts.length} alerte(s) extraite(s)`);
    } catch (err: any) {
      toast.error(err?.message ?? "Analyse impossible");
    } finally {
      setBusy(false);
    }
  };

  const patch = (i: number, v: Partial<DraftAlert>) =>
    setDrafts((d) => d.map((row, idx) => (idx === i ? { ...row, ...v } : row)));

  const publish = async () => {
    if (!user) return;
    const selected = drafts.filter((d) => d.include && d.region && d.title);
    if (!selected.length) return toast.error("Sélectionnez au moins une alerte");
    setPublishing(true);
    const { error } = await supabase.from("climate_alerts").insert(
      selected.map((a) => ({
        created_by: user.id,
        region: a.region,
        title: a.title,
        message: a.advice ? `${a.message}\n\nConseils aux agriculteurs : ${a.advice}` : a.message,
        severity: a.severity,
        starts_at: a.starts_at ? new Date(a.starts_at).toISOString() : new Date().toISOString(),
        ends_at: a.ends_at ? new Date(a.ends_at).toISOString() : null,
      })),
    );
    setPublishing(false);
    if (error) return toast.error(error.message);
    toast.success(`${selected.length} alerte(s) publiée(s)`);
    setDrafts([]);
    setFileName("");
    setPeriod("");
    onPublished();
  };

  return (
    <Card className="mb-4 border-dashed p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-display text-sm font-bold">
            <Sparkles className="h-4 w-4 text-primary" />Bulletin PDF — analyse automatique
          </h3>
          <p className="text-xs text-muted-foreground">
            Téléversez un bulletin (ONACC, MINADER…) en PDF ou image : l'IA extrait les alertes par région et rédige les conseils aux agriculteurs.
          </p>
        </div>
        <Button size="sm" variant="outline" asChild disabled={busy}>
          <label className="cursor-pointer">
            {busy ? <Loader2 className="mr-1 h-4 w-4" /> : <Upload className="mr-1 h-4 w-4" />}
            {busy ? "Analyse en cours…" : "Téléverser un bulletin"}
            <input type="file" accept="application/pdf,image/*" className="hidden" onChange={onFile} />
          </label>
        </Button>
      </div>

      {fileName && (
        <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />{fileName}{period ? ` · ${period}` : ""}
        </p>
      )}

      {drafts.length > 0 && (
        <div className="mt-3 space-y-2">
          {drafts.map((a, i) => (
            <div key={i} className="rounded-lg border border-border">
              <div className="flex items-center gap-2 p-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-current"
                  checked={a.include}
                  onChange={(e) => patch(i, { include: e.target.checked })}
                  aria-label="Inclure cette alerte"
                />
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <Badge variant={a.severity === "critical" ? "destructive" : "secondary"}>{a.severity}</Badge>
                  <span className="truncate text-sm font-medium">{a.region} — {a.title}</span>
                  <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open === i ? "rotate-180" : ""}`} />
                </button>
              </div>
              {open === i && (
                <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                  <div>
                    <Label>Région</Label>
                    <Select value={a.region} onValueChange={(v) => patch(i, { region: v })}>
                      <SelectTrigger><SelectValue placeholder="Choisir" /></SelectTrigger>
                      <SelectContent>
                        {regionOptions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                        {!regionOptions.includes(a.region) && a.region && <SelectItem value={a.region}>{a.region}</SelectItem>}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Sévérité</Label>
                    <Select value={a.severity} onValueChange={(v) => patch(i, { severity: v as DraftAlert["severity"] })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{SEVERITIES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2"><Label>Titre</Label><Input value={a.title} onChange={(e) => patch(i, { title: e.target.value })} /></div>
                  <div className="sm:col-span-2"><Label>Résumé</Label><Textarea rows={3} value={a.message} onChange={(e) => patch(i, { message: e.target.value })} /></div>
                  <div className="sm:col-span-2">
                    <Label>Conseils aux agriculteurs</Label>
                    <Textarea rows={3} value={a.advice} onChange={(e) => patch(i, { advice: e.target.value })} />
                  </div>
                  <div>
                    <Label>Fin (optionnel)</Label>
                    <Input type="datetime-local" value={toLocalInput(a.ends_at ?? null)} onChange={(e) => patch(i, { ends_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />
                  </div>
                </div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" onClick={publish} disabled={publishing}>
              <Save className="mr-1 h-4 w-4" />{publishing ? "Publication…" : `Publier la sélection (${drafts.filter((d) => d.include).length})`}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setDrafts([]); setFileName(""); setPeriod(""); }}>
              <X className="mr-1 h-4 w-4" />Annuler
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

async function fileToDataUrl(file: File) {
  return await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error("Lecture impossible"));
    fr.readAsDataURL(file);
  });
}

function ImporterShell({
  title, hint, busy, onFile, fileName, summary, children, footer,
}: {
  title: string; hint: string; busy: boolean;
  onFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  fileName: string; summary: string;
  children?: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <Card className="mb-4 border-dashed p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-display text-sm font-bold">
            <Sparkles className="h-4 w-4 text-primary" />{title}
          </h3>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <Button size="sm" variant="outline" asChild disabled={busy}>
          <label className="cursor-pointer">
            {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Upload className="mr-1 h-4 w-4" />}
            {busy ? "Analyse en cours…" : "Téléverser un document"}
            <input type="file" accept="application/pdf,image/*" className="hidden" onChange={onFile} />
          </label>
        </Button>
      </div>
      {fileName && (
        <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />{fileName}{summary ? ` · ${summary}` : ""}
        </p>
      )}
      {children}
      {footer}
    </Card>
  );
}

type DraftJob = ParsedJob & { include: boolean };

function JobDocImporter({ onPublished }: { onPublished: () => void }) {
  const { user } = useAuth();
  const analyze = useServerFn(analyzeJobDocument);
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState("");
  const [drafts, setDrafts] = useState<DraftJob[]>([]);
  const [open, setOpen] = useState<number | null>(0);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) return toast.error("Fichier trop lourd (max 12 Mo)");
    setBusy(true); setFileName(file.name);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await analyze({ data: { filename: file.name, data_url: dataUrl } });
      if (!res.jobs.length) throw new Error("Aucune offre détectée dans ce document");
      setSummary(res.summary);
      setDrafts(res.jobs.map((j) => ({ ...j, include: true })));
      setOpen(0);
      toast.success(`${res.jobs.length} offre(s) extraite(s)`);
    } catch (err: any) {
      toast.error(err?.message ?? "Analyse impossible");
    } finally { setBusy(false); }
  };

  const patch = (i: number, v: Partial<DraftJob>) =>
    setDrafts((d) => d.map((row, idx) => (idx === i ? { ...row, ...v } : row)));

  const publish = async () => {
    if (!user) return;
    const selected = drafts.filter((d) => d.include && d.title.trim());
    if (!selected.length) return toast.error("Sélectionnez au moins une offre");
    setPublishing(true);
    const { error } = await supabase.from("jobs").insert(selected.map((j) => ({
      poster_id: user.id, title: j.title, description: j.description || null,
      category: j.category || "agriculture", location: j.location || null,
      salary_cfa: j.salary_cfa, status: "open" as const,
    })));
    setPublishing(false);
    if (error) return toast.error(error.message);
    toast.success(`${selected.length} offre(s) publiée(s)`);
    setDrafts([]); setFileName(""); setSummary(""); onPublished();
  };

  return (
    <ImporterShell
      title="Annonce PDF — analyse automatique"
      hint="Téléversez un appel à candidatures ou un catalogue d'offres (PDF ou image) : l'IA extrait les postes, lieux et salaires."
      busy={busy} onFile={onFile} fileName={fileName} summary={summary}
      footer={drafts.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-3">
          <Button size="sm" onClick={publish} disabled={publishing}>
            <Save className="mr-1 h-4 w-4" />{publishing ? "Publication…" : `Publier la sélection (${drafts.filter((d) => d.include).length})`}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setDrafts([]); setFileName(""); setSummary(""); }}>
            <X className="mr-1 h-4 w-4" />Annuler
          </Button>
        </div>
      ) : null}
    >
      {drafts.length > 0 && (
        <div className="mt-3 space-y-2">
          {drafts.map((j, i) => (
            <div key={i} className="rounded-lg border border-border">
              <div className="flex items-center gap-2 p-2">
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-current" checked={j.include}
                  onChange={(e) => patch(i, { include: e.target.checked })} aria-label="Inclure cette offre" />
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOpen(open === i ? null : i)}>
                  <Badge variant="secondary">{j.category}</Badge>
                  <span className="truncate text-sm font-medium">{j.title}</span>
                  <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open === i ? "rotate-180" : ""}`} />
                </button>
              </div>
              {open === i && (
                <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                  <div className="sm:col-span-2"><Label>Titre</Label><Input value={j.title} onChange={(e) => patch(i, { title: e.target.value })} /></div>
                  <div><Label>Catégorie</Label><Input value={j.category} onChange={(e) => patch(i, { category: e.target.value })} /></div>
                  <div><Label>Lieu</Label><Input value={j.location} onChange={(e) => patch(i, { location: e.target.value })} /></div>
                  <div><Label>Salaire (FCFA)</Label><Input type="number" value={j.salary_cfa ?? ""} onChange={(e) => patch(i, { salary_cfa: e.target.value ? Number(e.target.value) : null })} /></div>
                  <div className="sm:col-span-2"><Label>Description</Label><Textarea rows={4} value={j.description} onChange={(e) => patch(i, { description: e.target.value })} /></div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </ImporterShell>
  );
}

type DraftTraining = ParsedTraining & { include: boolean };

function TrainingDocImporter({ onPublished }: { onPublished: () => void }) {
  const { user } = useAuth();
  const analyze = useServerFn(analyzeTrainingDocument);
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState("");
  const [drafts, setDrafts] = useState<DraftTraining[]>([]);
  const [open, setOpen] = useState<number | null>(0);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) return toast.error("Fichier trop lourd (max 12 Mo)");
    setBusy(true); setFileName(file.name);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await analyze({ data: { filename: file.name, data_url: dataUrl } });
      if (!res.trainings.length) throw new Error("Aucun module détecté dans ce document");
      setSummary(res.summary);
      setDrafts(res.trainings.map((t) => ({ ...t, include: true })));
      setOpen(0);
      toast.success(`${res.trainings.length} module(s) extrait(s)`);
    } catch (err: any) {
      toast.error(err?.message ?? "Analyse impossible");
    } finally { setBusy(false); }
  };

  const patch = (i: number, v: Partial<DraftTraining>) =>
    setDrafts((d) => d.map((row, idx) => (idx === i ? { ...row, ...v } : row)));

  const publish = async () => {
    if (!user) return;
    const selected = drafts.filter((d) => d.include && d.title.trim());
    if (!selected.length) return toast.error("Sélectionnez au moins un module");
    setPublishing(true);
    const { error } = await supabase.from("training_modules").insert(selected.map((t) => ({
      author_id: user.id, title: t.title, description: t.description || null,
      category: t.category || CATEGORIES[0]!, duration_min: t.duration_min || 0,
      content_url: t.content_url || null, is_published: true,
    })));
    setPublishing(false);
    if (error) return toast.error(error.message);
    toast.success(`${selected.length} formation(s) publiée(s)`);
    setDrafts([]); setFileName(""); setSummary(""); onPublished();
  };

  return (
    <ImporterShell
      title="Programme PDF — analyse automatique"
      hint="Téléversez un programme ou catalogue de formations (PDF ou image) : l'IA extrait les modules, durées et objectifs."
      busy={busy} onFile={onFile} fileName={fileName} summary={summary}
      footer={drafts.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-3">
          <Button size="sm" onClick={publish} disabled={publishing}>
            <Save className="mr-1 h-4 w-4" />{publishing ? "Publication…" : `Publier la sélection (${drafts.filter((d) => d.include).length})`}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setDrafts([]); setFileName(""); setSummary(""); }}>
            <X className="mr-1 h-4 w-4" />Annuler
          </Button>
        </div>
      ) : null}
    >
      {drafts.length > 0 && (
        <div className="mt-3 space-y-2">
          {drafts.map((t, i) => (
            <div key={i} className="rounded-lg border border-border">
              <div className="flex items-center gap-2 p-2">
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-current" checked={t.include}
                  onChange={(e) => patch(i, { include: e.target.checked })} aria-label="Inclure ce module" />
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOpen(open === i ? null : i)}>
                  <Badge variant="secondary">{t.duration_min} min</Badge>
                  <span className="truncate text-sm font-medium">{t.title}</span>
                  <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open === i ? "rotate-180" : ""}`} />
                </button>
              </div>
              {open === i && (
                <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                  <div className="sm:col-span-2"><Label>Titre</Label><Input value={t.title} onChange={(e) => patch(i, { title: e.target.value })} /></div>
                  <div><Label>Catégorie</Label><Input value={t.category} onChange={(e) => patch(i, { category: e.target.value })} /></div>
                  <div><Label>Durée (min)</Label><Input type="number" value={t.duration_min} onChange={(e) => patch(i, { duration_min: Number(e.target.value) || 0 })} /></div>
                  <div className="sm:col-span-2"><Label>Lien contenu (vidéo/document)</Label><Input value={t.content_url} onChange={(e) => patch(i, { content_url: e.target.value })} /></div>
                  <div className="sm:col-span-2"><Label>Description</Label><Textarea rows={4} value={t.description} onChange={(e) => patch(i, { description: e.target.value })} /></div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </ImporterShell>
  );
}
