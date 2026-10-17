import { createFileRoute, Link } from "@tanstack/react-router";
import { EcoImage } from "@/components/eco-image";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fcfa } from "@/lib/format";
import { EQUIP_CATEGORIES, NEED_TYPES, NEED_JOURNEYS, AVAILABILITY, catLabel, equipImg } from "@/lib/equipment";

export const Route = createFileRoute("/equipements/")({
  staticData: { sitemap: true }, component: Catalogue });

export type Equip = {
  id: string; name: string; category: string; need_type: string | null; description: string | null;
  price_cfa: number | null; images: string[]; featured: boolean; created_at: string; status: string;
  origin: string | null; availability: string | null; supplier_id: string | null; products: string[];
};

const sel = "h-10 rounded-md border border-input bg-background px-3 text-sm";

function Catalogue() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [need, setNeed] = useState("");
  const [origin, setOrigin] = useState("");
  const [minP, setMinP] = useState("");
  const [maxP, setMaxP] = useState("");
  const [sort, setSort] = useState("pertinence");

  const { data: items = [] } = useQuery({
    queryKey: ["equipment", "public"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("equipment").select("*")
        .in("status", ["publie", "indisponible"]).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Equip[];
    },
  });

  const origins = useMemo(() => [...new Set(items.map((i) => i.origin).filter(Boolean))] as string[], [items]);
  const filtering = !!(q || cat || need || origin || minP || maxP);

  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    let r = items.filter((i) =>
      (!k || [i.name, i.description, ...(i.products ?? [])].join(" ").toLowerCase().includes(k)) &&
      (!cat || i.category === cat) && (!need || i.need_type === need) && (!origin || i.origin === origin) &&
      (!minP || (i.price_cfa ?? 0) >= +minP) && (!maxP || (i.price_cfa != null && i.price_cfa <= +maxP)));
    if (sort === "nouveau") r = [...r].sort((a, b) => b.created_at.localeCompare(a.created_at));
    else if (sort === "prix_asc") r = [...r].sort((a, b) => (a.price_cfa ?? 1e12) - (b.price_cfa ?? 1e12));
    else if (sort === "prix_desc") r = [...r].sort((a, b) => (b.price_cfa ?? -1) - (a.price_cfa ?? -1));
    else r = [...r].sort((a, b) => Number(b.featured) - Number(a.featured) || Number(!!b.images?.length) - Number(!!a.images?.length));
    return r;
  }, [items, q, cat, need, origin, minP, maxP, sort]);

  const reset = () => { setQ(""); setCat(""); setNeed(""); setOrigin(""); setMinP(""); setMaxP(""); setSort("pertinence"); };
  const featured = items.filter((i) => i.featured).slice(0, 8);
  const recent = items.slice(0, 4);

  return (
    <div className="space-y-8">
      <Card className="p-5">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Quel équipement recherchez-vous ?" className="h-12 text-base" />
        <div className="mt-3 flex flex-wrap gap-2">
          {NEED_JOURNEYS.map((j) => (
            <button key={j.q} onClick={() => { reset(); if (j.category) setCat(j.category); if (j.search) setQ(j.search); }}
              className="rounded-full border border-primary/30 px-3 py-1 text-xs text-primary hover:bg-primary/10">« {j.q} »</button>
          ))}
        </div>
      </Card>

      {!filtering && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">Filières et catégories</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {EQUIP_CATEGORIES.map((c) => (
              <button key={c.id} onClick={() => setCat(c.id)} className="rounded-lg border border-border bg-card p-4 text-left transition hover:border-primary">
                <div className="text-2xl">{c.icon}</div>
                <div className="mt-1 text-sm font-semibold">{c.letter}. {c.label}</div>
                <div className="text-xs text-muted-foreground">{items.filter((i) => i.category === c.id).length} équipements</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {!filtering && featured.length > 0 && <Row title="Équipements populaires / recommandés" items={featured} />}
      {!filtering && recent.length > 0 && <Row title="Nouveaux équipements" items={recent} />}

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-display text-xl font-bold">{filtering ? `${list.length} résultat(s)` : "Tous les équipements"}</h2>
          <select className={sel} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Toutes filières</option>
            {EQUIP_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select className={sel} value={need} onChange={(e) => setNeed(e.target.value)}>
            <option value="">Tous besoins</option>
            {NEED_TYPES.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
          <select className={sel} value={origin} onChange={(e) => setOrigin(e.target.value)}>
            <option value="">Toutes origines</option>
            {origins.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <Input className="w-28" type="number" placeholder="Prix min" value={minP} onChange={(e) => setMinP(e.target.value)} />
          <Input className="w-28" type="number" placeholder="Prix max" value={maxP} onChange={(e) => setMaxP(e.target.value)} />
          <select className={sel} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="pertinence">Pertinence</option><option value="nouveau">Nouveauté</option>
            <option value="prix_asc">Prix croissant</option><option value="prix_desc">Prix décroissant</option>
          </select>
          {filtering && <Button variant="outline" onClick={reset}>Liste complète</Button>}
        </div>
        {list.length === 0 ? <p className="py-10 text-center text-muted-foreground">Aucun équipement ne correspond. Vous pouvez quand même demander un devis depuis une fiche proche.</p>
          : <Grid items={list} />}
      </section>
    </div>
  );
}

function Row({ title, items }: { title: string; items: Equip[] }) {
  return <section><h2 className="mb-3 font-display text-xl font-bold">{title}</h2><Grid items={items} /></section>;
}

export function Grid({ items }: { items: Equip[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {items.map((e) => (
        <Link key={e.id} to="/equipements/$id" params={{ id: e.id }}>
          <Card className="h-full overflow-hidden transition hover:shadow-md">
            <div className="flex aspect-[4/3] items-center justify-center bg-muted">
              {equipImg(e) ? <EcoImage icon="⚙️" src={equipImg(e)} alt={e.name} loading="lazy" className="h-full w-full object-contain p-2" />
                : <div className="text-center text-muted-foreground"><div className="text-4xl opacity-50">{EQUIP_CATEGORIES.find((c) => c.id === e.category)?.icon ?? "⚙️"}</div><div className="mt-1 text-[10px]">Photo à venir</div></div>}
            </div>
            <div className="p-3">
              <Badge variant="outline" className="mb-1 text-[10px]">{catLabel(e.category)}</Badge>
              <h3 className="line-clamp-2 text-sm font-semibold">{e.name}</h3>
              {e.description && <p className="line-clamp-2 text-xs text-muted-foreground">{e.description}</p>}
              <p className="mt-1 text-sm font-bold text-primary">
                {e.price_cfa ? `${fcfa(e.price_cfa)} (indicatif)` : "Prix sur devis"}
              </p>
              {e.status === "indisponible" ? <p className="text-xs text-destructive">Indisponible</p>
                : e.availability && <p className="text-xs text-muted-foreground">{AVAILABILITY[e.availability] ?? e.availability}</p>}
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
