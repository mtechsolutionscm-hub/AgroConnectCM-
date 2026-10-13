import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fcfa, dateShort } from "@/lib/format";
import { Search, TrendingUp, TrendingDown, Minus, Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/prix")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Prix du marché — AgroConnect" },
      { name: "description", content: "Prix agricoles en temps réel par produit et région : maïs, mil, cacao, café, tomate, oignon, arachide." },
      { property: "og:title", content: "Prix du marché agricole — AgroConnect" },
    ],
  }),
  component: PrixMarche,
});

const REGIONS = ["Toutes","Adamaoua","Nord","Extrême-Nord","Centre","Littoral","Ouest","Sud-Ouest","Nord-Ouest","Est","Sud"];

type Price = {
  id: string; product: string; category: string | null; region: string;
  unit: string; price_fcfa: number; trend: "up"|"down"|"stable";
  delta_pct: number | null; source: string | null; recorded_at: string;
};

function PrixMarche() {
  const { user, roles } = useAuth();
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("Toutes");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ product: "", category: "Céréales", region: "Adamaoua", unit: "kg", price_fcfa: 0, trend: "stable", delta_pct: 0, source: "" });

  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ["prices", region],
    queryFn: async () => {
      let query = supabase.from("market_prices").select("*").order("recorded_at", { ascending: false });
      if (region !== "Toutes") query = query.eq("region", region);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Price[];
    },
  });

  const filtered = data.filter((p) => !q.trim() || p.product.toLowerCase().includes(q.toLowerCase()));

  const addPrice = async () => {
    if (!user) return toast.error("Connectez-vous");
    if (!form.product.trim()) return toast.error("Produit requis");
    const { error } = await supabase.from("market_prices").insert({ ...form, trend: form.trend as "up"|"down"|"stable", created_by: user.id });
    if (error) return toast.error(error.message);
    toast.success("Prix ajouté");
    setOpen(false);
    setForm({ ...form, product: "", price_fcfa: 0 });
    refetch();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-black lg:text-4xl">Prix du marché</h1>
          <p className="mt-1 text-muted-foreground">Cotations agricoles par région, mises à jour par les acteurs de terrain.</p>
        </div>
        {roles.includes("admin") && (
          <Button onClick={() => setOpen(!open)} className="bg-primary"><Plus className="mr-1 h-4 w-4" />Nouveau prix</Button>
        )}
      </div>

      {open && roles.includes("admin") && (
        <Card className="mb-6 border-primary/30 bg-primary/5 p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="text-sm font-medium">Produit</label><Input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} /></div>
            <div><label className="text-sm font-medium">Catégorie</label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div><label className="text-sm font-medium">Région</label>
              <Select value={form.region} onValueChange={(v) => setForm({ ...form, region: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{REGIONS.filter(r => r !== "Toutes").map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><label className="text-sm font-medium">Unité</label><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
            <div><label className="text-sm font-medium">Prix (FCFA)</label><Input type="number" value={form.price_fcfa} onChange={(e) => setForm({ ...form, price_fcfa: +e.target.value })} /></div>
            <div><label className="text-sm font-medium">Tendance</label>
              <Select value={form.trend} onValueChange={(v) => setForm({ ...form, trend: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="up">Hausse</SelectItem><SelectItem value="stable">Stable</SelectItem><SelectItem value="down">Baisse</SelectItem></SelectContent>
              </Select>
            </div>
            <div><label className="text-sm font-medium">Variation %</label><Input type="number" step="0.1" value={form.delta_pct} onChange={(e) => setForm({ ...form, delta_pct: +e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="text-sm font-medium">Source</label><Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></div>
          </div>
          <Button className="mt-4" onClick={addPrice}>Enregistrer</Button>
        </Card>
      )}

      <Card className="mb-6 p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <div className="flex items-center gap-2">
            <Search className="ml-2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Rechercher un produit…" value={q} onChange={(e) => setQ(e.target.value)} className="border-0 shadow-none focus-visible:ring-0" />
          </div>
          <Select value={region} onValueChange={setRegion}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{REGIONS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </Card>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Card key={i} className="h-32 animate-pulse bg-muted/40" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">Aucun prix pour ces critères.</Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => {
            const TrendIcon = p.trend === "up" ? TrendingUp : p.trend === "down" ? TrendingDown : Minus;
            const trendColor = p.trend === "up" ? "text-emerald-600 bg-emerald-50" : p.trend === "down" ? "text-red-600 bg-red-50" : "text-muted-foreground bg-muted";
            return (
              <Card key={p.id} className="p-4 transition-all hover:-translate-y-0.5 hover:shadow-lift">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-bold">{p.product}</p>
                    <p className="text-xs text-muted-foreground">{p.category} · {p.region}</p>
                  </div>
                  <Badge variant="outline" className={trendColor}>
                    <TrendIcon className="mr-1 h-3 w-3" />
                    {p.delta_pct != null ? `${p.delta_pct > 0 ? "+" : ""}${p.delta_pct}%` : p.trend}
                  </Badge>
                </div>
                <p className="font-display text-2xl font-black text-primary">{fcfa(p.price_fcfa)}<span className="text-sm font-medium text-muted-foreground"> /{p.unit}</span></p>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{p.source ?? "—"}</span>
                  <span>{dateShort(p.recorded_at)}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
