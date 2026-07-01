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
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CATEGORIES, fcfa, dateShort } from "@/lib/format";
import { Package, TrendingUp, Users, ShieldCheck, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Tableau de bord — AgroConnect" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { user, roles, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);
  if (!user) return null;

  const tabs = [
    { key: "customer", label: "Client", visible: roles.includes("customer") || roles.length === 0 },
    { key: "seller", label: "Producteur", visible: roles.includes("farmer") || roles.includes("cooperative") },
    { key: "coop", label: "Coopérative", visible: roles.includes("cooperative") },
    { key: "admin", label: "Admin", visible: roles.includes("admin") },
  ].filter((t) => t.visible);

  const first = tabs[0]?.key ?? "customer";

  return (
    <div className="container-app py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Tableau de bord</h1>
          <p className="text-muted-foreground">Vue unifiée de votre activité sur AgroConnect.</p>
        </div>
        <div className="flex gap-2">
          {roles.map((r) => <Badge key={r} variant="outline">{r}</Badge>)}
        </div>
      </div>

      <Tabs defaultValue={first}>
        <TabsList>
          {tabs.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}
        </TabsList>

        {tabs.some(t => t.key === "customer") && (
          <TabsContent value="customer" className="mt-6"><CustomerPanel /></TabsContent>
        )}
        {tabs.some(t => t.key === "seller") && (
          <TabsContent value="seller" className="mt-6"><SellerPanel /></TabsContent>
        )}
        {tabs.some(t => t.key === "coop") && (
          <TabsContent value="coop" className="mt-6"><CoopPanel /></TabsContent>
        )}
        {tabs.some(t => t.key === "admin") && (
          <TabsContent value="admin" className="mt-6"><AdminPanel /></TabsContent>
        )}
      </Tabs>
    </div>
  );
}

/* ------------ Customer ------------ */
function CustomerPanel() {
  const { user } = useAuth();
  const { data: orders = [] } = useQuery({
    queryKey: ["my-orders", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*")
        .eq("buyer_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });
  const spent = orders.reduce((s: number, o: { total_cfa: number }) => s + o.total_cfa, 0);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Commandes" value={String(orders.length)} icon={Package} />
        <StatCard label="Total dépensé" value={fcfa(spent)} icon={TrendingUp} />
        <StatCard label="En cours"
          value={String(orders.filter((o: { status: string }) => !["delivered", "cancelled"].includes(o.status)).length)}
          icon={ShieldCheck} />
      </div>
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Historique de commandes</h2>
          <Button asChild variant="outline" size="sm"><Link to="/orders">Voir tout</Link></Button>
        </div>
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune commande. <Link to="/" className="text-primary hover:underline">Explorer le marché →</Link></p>
        ) : (
          <ul className="space-y-2">
            {orders.slice(0, 5).map((o: { id: string; status: string; total_cfa: number; created_at: string }) => (
              <li key={o.id} className="flex items-center justify-between rounded-lg bg-muted/40 p-3">
                <div>
                  <p className="font-medium">#{o.id.slice(0, 8)}</p>
                  <p className="text-xs text-muted-foreground">{dateShort(o.created_at)}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{fcfa(o.total_cfa)}</p>
                  <Badge variant="outline">{o.status}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ------------ Seller ------------ */
function SellerPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "", description: "", category: CATEGORIES[0] as string,
    unit: "kg", price_cfa: 1000, stock: 10, region: "", image_url: "",
    cooperative_id: "",
  });

  const { data: listings = [] } = useQuery({
    queryKey: ["my-listings", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("listings").select("*")
        .eq("seller_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: myCoops = [] } = useQuery({
    queryKey: ["my-coops", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("cooperatives").select("id,name").eq("owner_id", user!.id);
      return data ?? [];
    },
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["seller-sales", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("order_items")
        .select("id, quantity, unit_price_cfa, listing_id, listings!inner(seller_id)")
        .eq("listings.seller_id", user!.id);
      return data ?? [];
    },
  });
  const revenue = (sales as { quantity: number; unit_price_cfa: number }[])
    .reduce((s, i) => s + i.quantity * i.unit_price_cfa, 0);

  const create = async () => {
    if (!user) return;
    if (!form.title.trim()) return toast.error("Titre requis");
    const payload = { ...form, seller_id: user.id, cooperative_id: form.cooperative_id || null };
    const { error } = await supabase.from("listings").insert(payload);
    if (error) return toast.error(error.message);
    toast.success("Produit publié");
    setOpen(false);
    setForm({ ...form, title: "", description: "" });
    qc.invalidateQueries({ queryKey: ["my-listings"] });
    qc.invalidateQueries({ queryKey: ["listings"] });
  };

  const remove = async (id: string) => {
    await supabase.from("listings").delete().eq("id", id);
    toast.success("Supprimé");
    qc.invalidateQueries({ queryKey: ["my-listings"] });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Annonces actives" value={String(listings.filter((l: { is_active: boolean }) => l.is_active).length)} icon={Package} />
        <StatCard label="Revenu total" value={fcfa(revenue)} icon={TrendingUp} />
        <StatCard label="Articles vendus" value={String((sales as { quantity: number }[]).reduce((s, i) => s + i.quantity, 0))} icon={ShieldCheck} />
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Mes produits</h2>
          <Button size="sm" onClick={() => setOpen(!open)}><Plus className="mr-1 h-4 w-4" />Nouveau</Button>
        </div>

        {open && (
          <Card className="mb-4 border-primary/30 bg-primary/5 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><Label>Titre</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div>
                <Label>Catégorie</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Unité</Label><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
              <div><Label>Prix (FCFA)</Label><Input type="number" value={form.price_cfa} onChange={(e) => setForm({ ...form, price_cfa: +e.target.value })} /></div>
              <div><Label>Stock</Label><Input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: +e.target.value })} /></div>
              <div><Label>Région</Label><Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
              <div><Label>Image URL</Label><Input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} /></div>
              {myCoops.length > 0 && (
                <div className="sm:col-span-2">
                  <Label>Coopérative (optionnel)</Label>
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
            {(listings as { id: string; title: string; category: string; price_cfa: number; unit: string; stock: number }[]).map((l) => (
              <li key={l.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">{l.title}</p>
                  <p className="text-xs text-muted-foreground">{l.category} · {l.stock} en stock</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-display font-bold text-primary">{fcfa(l.price_cfa)}/{l.unit}</span>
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
  const qc = useQueryClient();
  const { data: items = [] } = useQuery({
    queryKey: ["seller-order-items", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("order_items")
        .select("id, quantity, unit_price_cfa, title_snapshot, order_id, listings!inner(seller_id), orders(id, status, created_at, buyer_id)")
        .eq("listings.seller_id", user!.id)
        .order("id", { ascending: false })
        .limit(20);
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
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune commande.</p>
      ) : (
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
                    {["pending", "confirmed", "preparing", "shipped", "delivered", "cancelled"].map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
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

/* ------------ Coop ------------ */
function CoopPanel() {
  const { user } = useAuth();
  const { data: coops = [] } = useQuery({
    queryKey: ["owned-coops", user?.id],
    enabled: !!user,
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
      {coops.length === 0 ? (
        <p className="text-sm text-muted-foreground">Vous n'avez pas encore de coopérative.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {(coops as { id: string; name: string; region: string | null }[]).map((c) => (
            <li key={c.id}>
              <Link to="/cooperatives/$id" params={{ id: c.id }} className="block rounded-xl border border-border p-4 hover:border-primary">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  <p className="font-display font-bold">{c.name}</p>
                </div>
                <p className="text-xs text-muted-foreground">{c.region ?? "—"}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ------------ Admin ------------ */
function AdminPanel() {
  const qc = useQueryClient();
  const [uid, setUid] = useState("");
  const [role, setRole] = useState<AppRole>("farmer");

  const { data: allRoles = [] } = useQuery({
    queryKey: ["all-roles"],
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const grant = async () => {
    if (!uid.trim()) return toast.error("User ID requis");
    const { error } = await supabase.from("user_roles").insert({ user_id: uid.trim(), role });
    if (error) return toast.error(error.message);
    toast.success("Rôle accordé");
    setUid("");
    qc.invalidateQueries({ queryKey: ["all-roles"] });
  };

  const revoke = async (id: string) => {
    await supabase.from("user_roles").delete().eq("id", id);
    toast.success("Rôle retiré");
    qc.invalidateQueries({ queryKey: ["all-roles"] });
  };

  return (
    <div className="grid gap-4">
      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Attribuer un rôle</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <Input placeholder="User ID (UUID)" value={uid} onChange={(e) => setUid(e.target.value)} />
          <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(["customer", "farmer", "cooperative", "admin"] as AppRole[]).map((r) => (
                <SelectItem key={r} value={r}>{r}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={grant}>Accorder</Button>
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Tous les rôles ({allRoles.length})</h2>
        <ul className="divide-y divide-border">
          {(allRoles as { id: string; user_id: string; role: string }[]).map((r) => (
            <li key={r.id} className="flex items-center justify-between py-2 text-sm">
              <div>
                <code className="text-xs text-muted-foreground">{r.user_id}</code>
                <Badge className="ml-2">{r.role}</Badge>
              </div>
              <Button size="icon" variant="ghost" onClick={() => revoke(r.id)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/* ------------ Shared ------------ */
function StatCard({ label, value, icon: Icon }: { label: string; value: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <p className="mt-2 font-display text-2xl font-bold">{value}</p>
    </Card>
  );
}
