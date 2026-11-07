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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATEGORIES, fcfa, dateShort } from "@/lib/format";
import { Package, TrendingUp, Users, ShieldCheck, Plus, Trash2, Truck, Factory, Search, Check, X } from "lucide-react";
import { toast } from "sonner";

import { RedirectRoles } from "@/components/redirect-roles";
import { ListingImageUploader } from "@/components/listing-image-uploader";


export const Route = createFileRoute("/dashboard")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Tableau de bord — AgroConnect" }] }),
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><Dashboard /></RedirectRoles>,
});

const ALL_ROLES: AppRole[] = ["customer", "farmer", "cooperative", "transformer", "transporter", "admin"];

function Dashboard() {
  const { user, roles, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);
  const [tab, setTab] = useState<string>("");
  if (!user) return null;

  // Admin sees only the admin dashboard. Other users see strictly the tabs matching their roles.
  const isAdmin = roles.includes("admin");
  const tabs = (isAdmin
    ? [{ key: "admin", label: "Super Admin", visible: true }]
    : [
        { key: "customer", label: "Acheteur", visible: roles.includes("customer") },
        { key: "farmer", label: "Vendre", visible: true },
        { key: "transformer", label: "Transformateur", visible: roles.includes("transformer") },
        { key: "transporter", label: "Transporteur", visible: roles.includes("transporter") },
        { key: "coop", label: "Coopérative", visible: roles.includes("cooperative") },
      ]
  ).filter((t) => t.visible);


  const first = tabs[0]?.key ?? "customer";
  const current = tabs.some((t) => t.key === tab) ? tab : first;


  return (
    <div className="container-app relative py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Tableau de bord</h1>
          <p className="text-muted-foreground">Vue unifiée de votre activité sur AgroConnect.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {roles.map((r) => <Badge key={r} variant="outline">{r}</Badge>)}
          {!isAdmin && (
            <Button asChild size="sm">
              <Link to="/sell"><Plus className="mr-1 h-4 w-4" /> Vendre un produit</Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm"><Link to="/cms">Gérer mon contenu →</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/agribot">AgriBot — conseiller IA →</Link></Button>
        </div>
      </div>


      {tabs.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          Aucun rôle assigné à votre compte. Contactez un administrateur.
        </Card>
      ) : (
        <Tabs value={current} onValueChange={setTab}>
          <TabsList className="flex-wrap h-auto">
            {tabs.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}
          </TabsList>

          {tabs.some(t => t.key === "customer") && <TabsContent value="customer" className="mt-6"><CustomerPanel /></TabsContent>}
          {tabs.some(t => t.key === "farmer") && <TabsContent value="farmer" className="mt-6"><SellerPanel /></TabsContent>}
          {tabs.some(t => t.key === "transformer") && <TabsContent value="transformer" className="mt-6"><TransformerPanel /></TabsContent>}
          {tabs.some(t => t.key === "transporter") && <TabsContent value="transporter" className="mt-6"><TransporterPanel /></TabsContent>}
          {tabs.some(t => t.key === "coop") && <TabsContent value="coop" className="mt-6"><CoopPanel /></TabsContent>}
          {tabs.some(t => t.key === "admin") && <TabsContent value="admin" className="mt-6"><AdminPanel /></TabsContent>}
        </Tabs>
      )}

    </div>
  );
}

/* ============= CUSTOMER ============= */
function CustomerPanel() {
  const { user, roles } = useAuth();
  const allowed = !!user && roles.includes("customer");
  const { data: orders = [] } = useQuery({
    queryKey: ["my-orders", user?.id],
    enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*").eq("buyer_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });
  const spent = (orders as { total_cfa: number }[]).reduce((s, o) => s + o.total_cfa, 0);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Commandes" value={String(orders.length)} icon={Package} />
        <StatCard label="Total dépensé" value={fcfa(spent)} icon={TrendingUp} />
        <StatCard label="En cours" value={String((orders as { status: string }[]).filter((o) => !["delivered", "cancelled"].includes(o.status)).length)} icon={ShieldCheck} />
      </div>
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Historique de commandes</h2>
          <Button asChild variant="outline" size="sm"><Link to="/orders">Voir tout</Link></Button>
        </div>
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune commande. <Link to="/" className="text-primary hover:underline">Explorer →</Link></p>
        ) : (
          <ul className="space-y-2">
            {(orders as { id: string; status: string; total_cfa: number; created_at: string }[]).slice(0, 5).map((o) => (
              <li key={o.id} className="flex items-center justify-between rounded-lg bg-muted/40 p-3">
                <div><p className="font-medium">#{o.id.slice(0, 8)}</p><p className="text-xs text-muted-foreground">{dateShort(o.created_at)}</p></div>
                <div className="text-right"><p className="font-bold">{fcfa(o.total_cfa)}</p><Badge variant="outline">{o.status}</Badge></div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ============= FARMER / SELLER ============= */
function SellerPanel() {
  const { user } = useAuth();
  // Tout utilisateur connecté peut publier des produits.
  const allowed = !!user;
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "", description: "", category: CATEGORIES[0] as string,
    unit: "kg", price_cfa: 1000, stock: 10, region: "", cooperative_id: "",
    image_urls: [] as string[],
  });


  const { data: listings = [] } = useQuery({
    queryKey: ["my-listings", user?.id], enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("listings").select("*").eq("seller_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: myCoops = [] } = useQuery({
    queryKey: ["my-coops", user?.id], enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("cooperatives").select("id,name").eq("owner_id", user!.id);
      return data ?? [];
    },
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["seller-sales", user?.id], enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("order_items")
        .select("id, quantity, unit_price_cfa, listing_id, listings!inner(seller_id)")
        .eq("listings.seller_id", user!.id);
      return data ?? [];
    },
  });
  const revenue = (sales as { quantity: number; unit_price_cfa: number }[]).reduce((s, i) => s + i.quantity * i.unit_price_cfa, 0);

  const create = async () => {
    if (!user) return;
    if (!form.title.trim()) return toast.error("Titre requis");
    if (form.image_urls.length < 5) return toast.error("Ajoutez au moins 5 photos");
    const payload = {
      ...form,
      seller_id: user.id,
      cooperative_id: form.cooperative_id || null,
      image_urls: form.image_urls,
      image_url: form.image_urls[0] ?? null,
    };
    const { error } = await supabase.from("listings").insert(payload);
    if (error) return toast.error(error.message);
    toast.success("Produit publié");
    setOpen(false);
    setForm({ ...form, title: "", description: "", image_urls: [] });

    qc.invalidateQueries({ queryKey: ["my-listings"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
  };

  const saveMoq = async (id: string, v: number) => {
    const moq = Math.max(1, Math.floor(v) || 1);
    const { error } = await supabase.from("listings").update({ min_order_qty: moq }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Commande minimum : ${moq}`);
    qc.invalidateQueries({ queryKey: ["my-listings"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
    qc.invalidateQueries({ queryKey: ["listing"] });
    qc.invalidateQueries({ queryKey: ["cart"] });
    qc.invalidateQueries({ queryKey: ["cart-checkout"] });
  };

  const remove = async (id: string) => {
    await supabase.from("listings").delete().eq("id", id);
    toast.success("Supprimé");
    qc.invalidateQueries({ queryKey: ["my-listings"] });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Annonces actives" value={String((listings as { is_active: boolean }[]).filter((l) => l.is_active).length)} icon={Package} />
        <StatCard label="Revenu total" value={fcfa(revenue)} icon={TrendingUp} />
        <StatCard label="Articles vendus" value={String((sales as { quantity: number }[]).reduce((s, i) => s + i.quantity, 0))} icon={ShieldCheck} />
      </div>

      <Card className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Mes produits</h2>
          <Button size="sm" onClick={() => setOpen(!open)}><Plus className="mr-1 h-4 w-4" />Nouveau</Button>
        </div>
        <p className="mb-3 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
          Tout le monde peut publier un produit. Par défaut, la vente se fait en <strong>retrait sur place</strong> :
          l'acheteur vient récupérer la marchandise, sans frais. La <strong>livraison à domicile est optionnelle</strong> —
          l'acheteur peut la choisir au paiement et les frais (selon le poids et l'agence) sont ajoutés à sa commande.
        </p>
        {open && (
          <Card className="mb-4 border-primary/30 bg-primary/5 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><Label>Titre</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div><Label>Catégorie</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Unité</Label><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
              <div><Label>Prix (FCFA)</Label><Input type="number" value={form.price_cfa} onChange={(e) => setForm({ ...form, price_cfa: +e.target.value })} /></div>
              <div><Label>Stock</Label><Input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: +e.target.value })} /></div>
              <div><Label>Région</Label><Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
              <div className="sm:col-span-2">
                <Label>Photos du produit</Label>
                <ListingImageUploader
                  value={form.image_urls}
                  onChange={(urls) => setForm({ ...form, image_urls: urls })}
                />
              </div>

              {myCoops.length > 0 && (
                <div className="sm:col-span-2"><Label>Coopérative</Label>
                  <Select value={form.cooperative_id || "none"} onValueChange={(v) => setForm({ ...form, cooperative_id: v === "none" ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucune</SelectItem>
                      {(myCoops as { id: string; name: string }[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <Button className="mt-3" onClick={create}>Publier</Button>
          </Card>
        )}
        {listings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun produit publié.</p>
        ) : (
          <ul className="divide-y divide-border">
            {(listings as { id: string; title: string; category: string; price_cfa: number; unit: string; stock: number; min_order_qty?: number }[]).map((l) => (
              <li key={l.id} className="flex items-center justify-between py-3">
                <div><p className="font-medium">{l.title}</p><p className="text-xs text-muted-foreground">{l.category} · {l.stock} en stock</p></div>
                <div className="flex items-center gap-3">
                  <span className="font-display font-bold text-primary">{fcfa(l.price_cfa)}/{l.unit}</span>
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">Min.
                    <input type="number" min={1} defaultValue={l.min_order_qty ?? 1} aria-label="Commande minimum"
                      className="w-16 rounded border border-input bg-background px-1 py-0.5 text-foreground"
                      onBlur={(e) => { const v = Number(e.target.value); if (v !== (l.min_order_qty ?? 1)) saveMoq(l.id, v); }} />
                  </label>
                  <Button variant="ghost" size="icon" onClick={() => remove(l.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <SellerOrdersPanel />
    </div>
  );
}

function SellerOrdersPanel() {
  const { user } = useAuth();
  const allowed = !!user;
  const qc = useQueryClient();
  const { data: items = [] } = useQuery({
    queryKey: ["seller-order-items", user?.id], enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("order_items")
        .select("id, quantity, unit_price_cfa, title_snapshot, order_id, listings!inner(seller_id), orders(id, status, created_at, buyer_id)")
        .eq("listings.seller_id", user!.id).order("id", { ascending: false }).limit(20);
      return data ?? [];
    },
  });

  const updateStatus = async (orderId: string, status: string) => {
    const { error } = await supabase.from("orders").update({ status: status as "pending"|"confirmed"|"preparing"|"shipped"|"delivered"|"cancelled" }).eq("id", orderId);
    if (error) return toast.error(error.message);
    toast.success("Statut mis à jour");
    qc.invalidateQueries({ queryKey: ["seller-order-items"] });
  };

  return (
    <Card className="p-5">
      <h2 className="mb-3 font-display text-lg font-bold">Commandes reçues</h2>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">Aucune commande.</p> : (
        <ul className="space-y-2">
          {(items as { id: string; quantity: number; unit_price_cfa: number; title_snapshot: string; order_id: string; orders: { status: string; created_at: string } | null }[]).map((it) => (
            <li key={it.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/30 p-3">
              <div>
                <p className="font-medium">{it.title_snapshot} × {it.quantity}</p>
                <p className="text-xs text-muted-foreground">#{it.order_id.slice(0, 8)} · {it.orders ? dateShort(it.orders.created_at) : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold">{fcfa(it.quantity * it.unit_price_cfa)}</span>
                <Select value={it.orders?.status ?? "pending"} onValueChange={(v) => updateStatus(it.order_id, v)}>
                  <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["pending", "confirmed", "preparing", "shipped", "delivered", "cancelled"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ============= TRANSFORMER ============= */
function TransformerPanel() {
  const { user, roles } = useAuth();
  const allowed = !!user && roles.includes("transformer");
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ input_quantity: 0, output_quantity: 0, process_type: "séchage", notes: "" });

  const { data: batches = [] } = useQuery({
    queryKey: ["batches", user?.id], enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("processing_batches").select("*").eq("transformer_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const create = async () => {
    if (!user) return;
    const { error } = await supabase.from("processing_batches").insert({ ...form, transformer_id: user.id });
    if (error) return toast.error(error.message);
    toast.success("Lot enregistré");
    setOpen(false);
    setForm({ input_quantity: 0, output_quantity: 0, process_type: "séchage", notes: "" });
    qc.invalidateQueries({ queryKey: ["batches"] });
  };

  const remove = async (id: string) => {
    await supabase.from("processing_batches").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["batches"] });
  };

  const totalOut = (batches as { output_quantity: number }[]).reduce((s, b) => s + Number(b.output_quantity ?? 0), 0);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Lots transformés" value={String(batches.length)} icon={Factory} />
        <StatCard label="Production totale (kg)" value={totalOut.toFixed(1)} icon={TrendingUp} />
      </div>
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Mes lots de transformation</h2>
          <Button size="sm" onClick={() => setOpen(!open)}><Plus className="mr-1 h-4 w-4" />Nouveau lot</Button>
        </div>
        {open && (
          <Card className="mb-4 border-primary/30 bg-primary/5 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Type de traitement</Label><Input value={form.process_type} onChange={(e) => setForm({ ...form, process_type: e.target.value })} /></div>
              <div><Label>Entrée (kg)</Label><Input type="number" value={form.input_quantity} onChange={(e) => setForm({ ...form, input_quantity: +e.target.value })} /></div>
              <div><Label>Sortie (kg)</Label><Input type="number" value={form.output_quantity} onChange={(e) => setForm({ ...form, output_quantity: +e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            </div>
            <Button className="mt-3" onClick={create}>Enregistrer</Button>
          </Card>
        )}
        {batches.length === 0 ? <p className="text-sm text-muted-foreground">Aucun lot enregistré.</p> : (
          <ul className="divide-y divide-border">
            {(batches as { id: string; process_type: string; input_quantity: number; output_quantity: number; notes: string | null; created_at: string }[]).map((b) => (
              <li key={b.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">{b.process_type}</p>
                  <p className="text-xs text-muted-foreground">{Number(b.input_quantity)}kg → {Number(b.output_quantity)}kg · {dateShort(b.created_at)}</p>
                  {b.notes && <p className="mt-1 text-xs">{b.notes}</p>}
                </div>
                <Button variant="ghost" size="icon" onClick={() => remove(b.id)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ============= TRANSPORTER ============= */
function TransporterPanel() {
  const { user, roles } = useAuth();
  const allowed = !!user && roles.includes("transporter");
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ pickup_location: "", dropoff_location: "", weight_kg: 0, price_cfa: 0, notes: "" });

  const { data: shipments = [] } = useQuery({
    queryKey: ["shipments-tr", user?.id], enabled: allowed,
    queryFn: async () => {
      // Only shipments relevant to this transporter: open jobs or assigned/requested by them.
      const { data } = await supabase.from("shipments")
        .select("*")
        .or(`status.eq.open,transporter_id.eq.${user!.id},requester_id.eq.${user!.id}`)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const open_ = (shipments as { status: string }[]).filter((s) => s.status === "open");
  const mine = (shipments as { transporter_id: string | null }[]).filter((s) => s.transporter_id === user?.id);

  const request = async () => {
    if (!user) return;
    if (!form.pickup_location || !form.dropoff_location) return toast.error("Lieux requis");
    const { error } = await supabase.from("shipments").insert({ ...form, requester_id: user.id, weight_kg: form.weight_kg || null });
    if (error) return toast.error(error.message);
    toast.success("Demande créée");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["shipments-tr"] });
  };

  const accept = async (id: string) => {
    const { error } = await supabase.from("shipments").update({ transporter_id: user!.id, status: "accepted" }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Livraison acceptée");
    qc.invalidateQueries({ queryKey: ["shipments-tr"] });
  };

  const setStatus = async (id: string, status: "in_transit" | "delivered" | "cancelled") => {
    await supabase.from("shipments").update({ status }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["shipments-tr"] });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Livraisons ouvertes" value={String(open_.length)} icon={Truck} />
        <StatCard label="Mes livraisons" value={String(mine.length)} icon={Package} />
        <StatCard label="Revenus" value={fcfa(mine.reduce((s, sh) => s + ((sh as unknown as { price_cfa: number }).price_cfa ?? 0), 0))} icon={TrendingUp} />
      </div>

      <MyAgencyCard />


      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Demander une livraison</h2>
          <Button size="sm" onClick={() => setOpen(!open)}><Plus className="mr-1 h-4 w-4" />Nouvelle</Button>
        </div>
        {open && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Départ</Label><Input value={form.pickup_location} onChange={(e) => setForm({ ...form, pickup_location: e.target.value })} /></div>
            <div><Label>Arrivée</Label><Input value={form.dropoff_location} onChange={(e) => setForm({ ...form, dropoff_location: e.target.value })} /></div>
            <div><Label>Poids (kg)</Label><Input type="number" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: +e.target.value })} /></div>
            <div><Label>Prix (FCFA)</Label><Input type="number" value={form.price_cfa} onChange={(e) => setForm({ ...form, price_cfa: +e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <Button className="sm:col-span-2" onClick={request}>Envoyer</Button>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Livraisons disponibles</h2>
        {open_.length === 0 ? <p className="text-sm text-muted-foreground">Aucune livraison ouverte.</p> : (
          <ul className="divide-y divide-border">
            {(open_ as unknown as { id: string; pickup_location: string; dropoff_location: string; price_cfa: number; weight_kg: number | null }[]).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div><p className="font-medium">{s.pickup_location} → {s.dropoff_location}</p><p className="text-xs text-muted-foreground">{s.weight_kg ? `${s.weight_kg} kg · ` : ""}{fcfa(s.price_cfa)}</p></div>
                <Button size="sm" onClick={() => accept(s.id)}>Accepter</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Mes livraisons en cours</h2>
        {mine.length === 0 ? <p className="text-sm text-muted-foreground">Aucune livraison assignée.</p> : (
          <ul className="divide-y divide-border">
            {(mine as unknown as { id: string; pickup_location: string; dropoff_location: string; status: string; price_cfa: number }[]).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">{s.pickup_location} → {s.dropoff_location}</p>
                  <p className="text-xs text-muted-foreground">{fcfa(s.price_cfa)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{s.status}</Badge>
                  <Select value={s.status} onValueChange={(v) => setStatus(s.id, v as "in_transit" | "delivered" | "cancelled")}>
                    <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_transit">En transit</SelectItem>
                      <SelectItem value="delivered">Livrée</SelectItem>
                      <SelectItem value="cancelled">Annulée</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ============= TRANSPORTER — Mon agence de livraison ============= */
function MyAgencyCard() {
  const { user, roles } = useAuth();
  const allowed = !!user && roles.includes("transporter");
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", phone: "", region: "", zone: "", base_fee_fcfa: "1000" });

  const { data: agencies = [] } = useQuery({
    queryKey: ["my-agencies", user?.id],
    enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("delivery_agencies")
        .select("*").eq("owner_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const create = async () => {
    if (!user) return;
    if (!form.name.trim()) return toast.error("Nom requis");
    const { error } = await supabase.from("delivery_agencies").insert({
      owner_id: user.id,
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      region: form.region.trim() || null,
      zone: form.zone.trim() || null,
      base_fee_fcfa: Number(form.base_fee_fcfa) || 0,
      is_active: false,
    });
    if (error) return toast.error(error.message);
    toast.success("Agence enregistrée — en attente d'activation par un administrateur");
    setForm({ name: "", phone: "", region: "", zone: "", base_fee_fcfa: "1000" });
    qc.invalidateQueries({ queryKey: ["my-agencies"] });
  };

  const updateFee = async (id: string, base_fee_fcfa: number) => {
    const { error } = await supabase.from("delivery_agencies")
      .update({ base_fee_fcfa }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Tarif mis à jour");
    qc.invalidateQueries({ queryKey: ["my-agencies"] });
  };

  return (
    <Card className="p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
        <Truck className="h-4 w-4 text-primary" />Mon agence de livraison
      </h2>

      {agencies.length === 0 ? (
        <p className="mb-3 text-sm text-muted-foreground">
          Enregistrez votre agence pour recevoir des commandes des acheteurs. L'activation est validée par un administrateur.
        </p>
      ) : (
        <ul className="mb-4 divide-y divide-border">
          {(agencies as { id: string; name: string; region: string | null; zone: string | null; base_fee_fcfa: number; is_active: boolean; phone: string | null; approval_status: "pending"|"approved"|"rejected"|null; admin_note: string | null }[]).map((a) => {
            const status = a.approval_status ?? (a.is_active ? "approved" : "pending");
            const statusLabel = status === "approved" ? "Approuvée" : status === "rejected" ? "Refusée" : "En attente";
            return (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{a.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[a.region, a.zone].filter(Boolean).join(" · ") || "—"}
                    {a.phone && ` · ${a.phone}`}
                  </p>
                  {a.admin_note && (
                    <p className="mt-1 text-xs italic text-muted-foreground">Note admin : {a.admin_note}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={status === "approved" ? "default" : status === "rejected" ? "destructive" : "outline"}>
                    {statusLabel}
                  </Badge>
                  <div className="flex items-center gap-1">
                    <Input type="number" min="0" defaultValue={a.base_fee_fcfa} className="w-28"
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v !== a.base_fee_fcfa) updateFee(a.id, v);
                      }} />
                    <span className="text-xs text-muted-foreground">FCFA</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <div><Label>Nom *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div><Label>Téléphone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><Label>Région</Label><Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
        <div><Label>Zone</Label><Input value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} /></div>
        <div><Label>Frais de base (FCFA)</Label><Input type="number" min="0" value={form.base_fee_fcfa} onChange={(e) => setForm({ ...form, base_fee_fcfa: e.target.value })} /></div>
      </div>
      <Button size="sm" className="mt-3" onClick={create}><Plus className="mr-1 h-4 w-4" />Enregistrer une agence</Button>
    </Card>
  );
}

/* ============= COOP ============= */
function CoopPanel() {
  const { user, roles } = useAuth();
  const allowed = !!user && roles.includes("cooperative");
  const { data: coops = [] } = useQuery({
    queryKey: ["owned-coops", user?.id], enabled: allowed,
    queryFn: async () => {
      const { data } = await supabase.from("cooperatives").select("*").eq("owner_id", user!.id);
      return data ?? [];
    },
  });

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Mes coopératives</h2>
        <Button asChild size="sm"><Link to="/cooperatives">Gérer / créer</Link></Button>
      </div>
      {coops.length === 0 ? <p className="text-sm text-muted-foreground">Aucune coopérative.</p> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {(coops as { id: string; name: string; region: string | null }[]).map((c) => (
            <li key={c.id}>
              <Link to="/cooperatives/$id" params={{ id: c.id }} className="block rounded-xl border border-border p-4 hover:border-primary">
                <div className="flex items-center gap-2"><Users className="h-4 w-4 text-primary" /><p className="font-display font-bold">{c.name}</p></div>
                <p className="text-xs text-muted-foreground">{c.region ?? "—"}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ============= ADMIN — user search + role toggle ============= */
function AdminPanel() {
  const { roles } = useAuth();
  const isAdmin = roles.includes("admin");
  const qc = useQueryClient();
  const [q, setQ] = useState("");

  const { data: profiles = [] } = useQuery({
    queryKey: ["admin-profiles", q],
    enabled: isAdmin,
    queryFn: async () => {
      let query = supabase.from("profiles").select("id, full_name, email").order("full_name", { ascending: true }).limit(50);
      if (q.trim()) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`);
      const { data } = await query;
      return data ?? [];
    },
  });

  const { data: allRoles = [] } = useQuery({
    queryKey: ["all-roles"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("*");
      return data ?? [];
    },
  });

  const rolesFor = (uid: string) =>
    new Set((allRoles as { user_id: string; role: AppRole }[]).filter((r) => r.user_id === uid).map((r) => r.role));

  const toggle = async (uid: string, role: AppRole, has: boolean) => {
    if (has) {
      const { error } = await supabase.from("user_roles").delete().eq("user_id", uid).eq("role", role);
      if (error) return toast.error(error.message);
      toast.success(`Rôle ${role} retiré`);
    } else {
      const { error } = await supabase.from("user_roles").insert({ user_id: uid, role });
      if (error) return toast.error(error.message);
      toast.success(`Rôle ${role} accordé`);
    }
    qc.invalidateQueries({ queryKey: ["all-roles"] });
  };

  const counts = ALL_ROLES.reduce((acc, r) => {
    acc[r] = (allRoles as { role: AppRole }[]).filter((x) => x.role === r).length;
    return acc;
  }, {} as Record<AppRole, number>);

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {ALL_ROLES.map((r) => <StatCard key={r} label={r} value={String(counts[r] ?? 0)} icon={Users} />)}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-display text-base font-bold">Points focaux</p>
          <p className="text-sm text-muted-foreground">CRUD, filtres région/pays et journal d'audit.</p>
        </div>
        <Button asChild variant="outline"><Link to="/admin/focal-points">Ouvrir</Link></Button>
      </Card>


      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Gérer les rôles des utilisateurs</h2>
        <div className="mb-4 flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input placeholder="Rechercher par nom ou email..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {profiles.length === 0 ? <p className="text-sm text-muted-foreground">Aucun utilisateur trouvé.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Utilisateur</th>
                  {ALL_ROLES.map((r) => <th key={r} className="py-2 px-2 text-center">{r}</th>)}
                </tr>
              </thead>
              <tbody>
                {(profiles as { id: string; full_name: string | null; email: string | null }[]).map((p) => {
                  const has = rolesFor(p.id);
                  return (
                    <tr key={p.id} className="border-b">
                      <td className="py-2">
                        <p className="font-medium">{p.full_name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{p.email ?? p.id.slice(0, 8)}</p>
                      </td>
                      {ALL_ROLES.map((r) => {
                        const on = has.has(r);
                        return (
                          <td key={r} className="py-2 px-2 text-center">
                            <Button
                              size="icon" variant={on ? "default" : "ghost"}
                              className="h-8 w-8"
                              onClick={() => toggle(p.id, r, on)}
                              aria-label={`${on ? "Retirer" : "Accorder"} ${r}`}
                            >
                              {on ? <Check className="h-4 w-4" /> : <X className="h-4 w-4 opacity-30" />}
                            </Button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ============= SHARED ============= */
function StatCard({ label, value, icon: Icon }: { label: string; value: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground capitalize">{label}</p>
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <p className="mt-2 font-display text-2xl font-bold">{value}</p>
    </Card>
  );
}
