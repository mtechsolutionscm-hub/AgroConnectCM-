import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { generateNewsDraft, NEWS_SOURCES, type NewsSource } from "@/lib/news-ai.functions";
import { EVENT_TYPES, NEWS_CATEGORIES, slugify, type NewsCategory } from "@/lib/news";

const sel = "w-full rounded-md border bg-background px-3 h-10 text-sm";
const blank = { id: "", title: "", excerpt: "", body: "", category: "news" as NewsCategory, source_type: "", source_ref: "" };

export function AdminNewsCms() {
  const qc = useQueryClient();
  const gen = useServerFn(generateNewsDraft);
  const [src, setSrc] = useState<NewsSource>("climate_alerts");
  const [cat, setCat] = useState<NewsCategory>("news");
  const [instr, setInstr] = useState("");
  const [busy, setBusy] = useState(false);
  const [d, setD] = useState(blank);
  const { data: posts = [] } = useQuery({
    queryKey: ["admin-news"],
    queryFn: async () => (await supabase.from("news_posts").select("*").order("created_at", { ascending: false }).limit(100)).data ?? [],
  });

  async function generate() {
    setBusy(true);
    try {
      const r = await gen({ data: { source: src, category: cat, instructions: instr || undefined } });
      setD({ id: "", title: r.title, excerpt: r.excerpt, body: r.body, category: cat, source_type: src, source_ref: r.source_ref });
      toast.success(`Brouillon généré (${r.provider === "openrouter" ? "OpenRouter" : "secours Lovable"}) — relisez avant publication`);
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }

  async function save(publish: boolean) {
    if (!d.title.trim() || !d.body.trim()) return toast.error("Titre et texte requis");
    const { data: u } = await supabase.auth.getUser();
    const row = { title: d.title.trim(), excerpt: d.excerpt || null, body: d.body, category: d.category, source_type: d.source_type || null, source_ref: d.source_ref || null, status: publish ? "published" : "draft", published_at: publish ? new Date().toISOString() : null };
    const { error } = d.id
      ? await supabase.from("news_posts").update({ ...row, updated_at: new Date().toISOString() }).eq("id", d.id)
      : await supabase.from("news_posts").insert({ ...row, slug: slugify(d.title), author_id: u.user?.id ?? null });
    if (error) return toast.error(error.message);
    toast.success(publish ? "Publié" : "Brouillon enregistré");
    setD(blank); qc.invalidateQueries({ queryKey: ["admin-news"] }); qc.invalidateQueries({ queryKey: ["news"] });
  }

  async function remove(id: string) {
    if (!confirm("Supprimer cette publication ?")) return;
    await supabase.from("news_posts").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-news"] });
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <p className="font-display font-bold">✨ Rédiger avec l'IA à partir des données de la plateforme</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div><Label>Source</Label><select className={sel} value={src} onChange={(e) => setSrc(e.target.value as NewsSource)}>{Object.entries(NEWS_SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><Label>Format</Label><select className={sel} value={cat} onChange={(e) => setCat(e.target.value as NewsCategory)}>{Object.entries(NEWS_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        </div>
        <Input placeholder="Consignes facultatives (ton, angle, public…)" value={instr} onChange={(e) => setInstr(e.target.value)} maxLength={1000} />
        <Button onClick={generate} disabled={busy}>{busy ? "Rédaction en cours (jusqu'à 1 min)…" : "Générer un brouillon"}</Button>
      </Card>

      <Card className="p-4 space-y-2">
        <p className="font-display font-bold">{d.id ? "Modifier la publication" : "Nouvelle publication"}</p>
        <select className={sel} value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as NewsCategory })}>{Object.entries(NEWS_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <Input placeholder="Titre" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} maxLength={160} />
        <Textarea placeholder="Résumé" rows={2} value={d.excerpt} onChange={(e) => setD({ ...d, excerpt: e.target.value })} />
        <Textarea placeholder="Texte (Markdown : ## titre, - liste, **gras**)" rows={12} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => save(true)}>Publier</Button>
          <Button variant="outline" onClick={() => save(false)}>Enregistrer en brouillon</Button>
          {(d.id || d.title) && <Button variant="ghost" onClick={() => setD(blank)}>Annuler</Button>}
        </div>
      </Card>

      <Card className="p-4 space-y-2">
        <p className="font-display font-bold">Publications ({posts.length})</p>
        {posts.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
            <div className="min-w-0"><span className={`mr-2 rounded px-1.5 py-0.5 text-xs ${p.status === "published" ? "bg-primary/15 text-primary" : "bg-muted"}`}>{p.status === "published" ? "Publié" : "Brouillon"}</span>{NEWS_CATEGORIES[p.category as NewsCategory]} · <strong>{p.title}</strong></div>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => setD({ id: p.id, title: p.title, excerpt: p.excerpt ?? "", body: p.body, category: p.category as NewsCategory, source_type: p.source_type ?? "", source_ref: p.source_ref ?? "" })}>Modifier</Button>
              <Button size="sm" variant="ghost" onClick={() => remove(p.id)}>Supprimer</Button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

const blankEv = { title: "", description: "", event_type: EVENT_TYPES[0], starts_at: "", ends_at: "", location: "", region: "", organizer: "", link: "" };

export function AdminAgendaCms() {
  const qc = useQueryClient();
  const [e, setE] = useState(blankEv);
  const { data: events = [] } = useQuery({
    queryKey: ["admin-b2b"],
    queryFn: async () => (await supabase.from("b2b_events").select("*").order("starts_at", { ascending: false }).limit(100)).data ?? [],
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin-b2b"] }); qc.invalidateQueries({ queryKey: ["b2b_events"] }); };
  async function add() {
    if (!e.title.trim() || !e.starts_at) return toast.error("Titre et date de début requis");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("b2b_events").insert({ ...e, title: e.title.trim(), starts_at: new Date(e.starts_at).toISOString(), ends_at: e.ends_at ? new Date(e.ends_at).toISOString() : null, created_by: u.user?.id ?? null });
    if (error) return toast.error(error.message);
    toast.success("Événement ajouté à l'agenda"); setE(blankEv); refresh();
  }
  async function setStatus(id: string, status: string) { await supabase.from("b2b_events").update({ status }).eq("id", id); refresh(); }
  async function remove(id: string) { if (confirm("Supprimer cet événement ?")) { await supabase.from("b2b_events").delete().eq("id", id); refresh(); } }
  const f = (k: keyof typeof blankEv) => ({ value: e[k], onChange: (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setE({ ...e, [k]: ev.target.value }) });
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-2">
        <p className="font-display font-bold">📅 Nouvel événement B2B</p>
        <Input placeholder="Titre *" {...f("title")} />
        <div className="grid gap-2 sm:grid-cols-2">
          <select className={sel} value={e.event_type} onChange={(ev) => setE({ ...e, event_type: ev.target.value })}>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          <Input placeholder="Organisateur" {...f("organizer")} />
          <div><Label>Début *</Label><Input type="datetime-local" {...f("starts_at")} /></div>
          <div><Label>Fin</Label><Input type="datetime-local" {...f("ends_at")} /></div>
          <Input placeholder="Lieu" {...f("location")} />
          <Input placeholder="Région" {...f("region")} />
        </div>
        <Input placeholder="Lien d'inscription (https://…)" {...f("link")} />
        <Textarea placeholder="Description" rows={3} {...f("description")} />
        <Button onClick={add}>Ajouter à l'agenda</Button>
      </Card>
      <Card className="p-4 space-y-2">
        <p className="font-display font-bold">Événements ({events.length})</p>
        {events.map((x) => (
          <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
            <div>{new Date(x.starts_at).toLocaleDateString("fr-FR")} · <strong>{x.title}</strong> {x.status === "cancelled" && <span className="text-destructive">(annulé)</span>}</div>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => setStatus(x.id, x.status === "cancelled" ? "published" : "cancelled")}>{x.status === "cancelled" ? "Rétablir" : "Annuler"}</Button>
              <Button size="sm" variant="ghost" onClick={() => remove(x.id)}>Supprimer</Button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
