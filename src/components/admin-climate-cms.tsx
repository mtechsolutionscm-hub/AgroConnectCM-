import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pencil, Save, Trash2, Check, X, Download, Upload, Sparkles, FileText, Loader2, ChevronDown } from "lucide-react";
import { dateShort } from "@/lib/format";
import { parseSheetFile, exportCsv, exportXlsx, downloadTemplate } from "@/lib/spreadsheet";
import { toast } from "sonner";
import { analyzeClimateBulletin, type ParsedClimateAlert } from "@/lib/climate-ai.functions";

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
            <input type="file" accept="application/pdf,image/*,.txt,.csv,.md" className="hidden" onChange={onFile} />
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
