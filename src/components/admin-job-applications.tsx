import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Check, X, Eye, Link2, Download, FileText, User } from "lucide-react";
import { toast } from "sonner";
import { STAGES, stageLabel, applicationNumber } from "@/lib/agrojobs";

type App = {
  id: string; job_id: string; applicant_id: string; full_name: string | null; email: string | null; phone: string | null;
  message: string | null; cv_path: string | null; cover_letter_path: string | null; pipeline_stage: string;
  recruiter_note: string | null; total_score: number | null; created_at: string; answers: unknown;
};
type JobRow = { id: string; title: string; custom_questions: { id: string; label: string }[] | null };

const BUCKET = "job-documents";
const fileName = (p: string) => p.split("/").pop() ?? p;
const isPdf = (p: string) => /\.pdf$/i.test(p);
const isImg = (p: string) => /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(p);
const isText = (p: string) => /\.(txt|csv|md)$/i.test(p);
const isOffice = (p: string) => /\.(docx?|xlsx?|pptx?|odt|ods|odp|rtf)$/i.test(p);

async function signed(path: string, seconds: number, download = false) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, seconds, download ? { download: fileName(path) } : undefined);
  if (error || !data) throw new Error(error?.message ?? "Document introuvable");
  return data.signedUrl;
}

export function AdminJobApplications() {
  const qc = useQueryClient();
  const [job, setJob] = useState("all");
  const [stage, setStage] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<App | null>(null);
  const [candidate, setCandidate] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; path: string } | null>(null);
  const [note, setNote] = useState("");

  const { data } = useQuery({
    queryKey: ["cms-job-apps"],
    queryFn: async () => {
      const [{ data: apps }, { data: jobs }] = await Promise.all([
        supabase.from("job_applications").select("id,job_id,applicant_id,full_name,email,phone,message,cv_path,cover_letter_path,pipeline_stage,recruiter_note,total_score,created_at,answers").order("created_at", { ascending: false }),
        supabase.from("jobs").select("id,title,custom_questions"),
      ]);
      return { apps: (apps ?? []) as App[], jobs: (jobs ?? []) as unknown as JobRow[] };
    },
  });
  const apps = data?.apps ?? [];
  const jobs = new Map((data?.jobs ?? []).map((j) => [j.id, j]));

  const filtered = apps.filter((a) => {
    if (job !== "all" && a.job_id !== job) return false;
    if (stage !== "all" && a.pipeline_stage !== stage) return false;
    if (q && !`${a.full_name ?? ""} ${a.email ?? ""} ${a.phone ?? ""} ${applicationNumber(a.id, a.created_at)}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const count = (s: string) => apps.filter((a) => a.pipeline_stage === s).length;

  const setStageFor = async (a: App, next: string) => {
    const { error } = await supabase.from("job_applications").update({ pipeline_stage: next, recruiter_note: note || a.recruiter_note }).eq("id", a.id);
    if (error) return toast.error(error.message);
    toast.success(`Statut : ${stageLabel(next)}`);
    setOpen({ ...a, pipeline_stage: next, recruiter_note: note || a.recruiter_note });
    qc.invalidateQueries({ queryKey: ["cms-job-apps"] });
  };

  const view = async (path: string) => {
    try { setPreview({ url: await signed(path, 3600), path }); } catch (e) { toast.error((e as Error).message); }
  };
  const copyLink = async (path: string) => {
    try {
      const url = await signed(path, 7 * 24 * 3600);
      await navigator.clipboard.writeText(url);
      toast.success("Lien copié (valable 7 jours)");
    } catch (e) { toast.error((e as Error).message); }
  };
  const download = async (path: string) => {
    try { window.location.href = await signed(path, 600, true); } catch (e) { toast.error((e as Error).message); }
  };

  const DocRow = ({ label, path }: { label: string; path: string | null }) => (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2">
      <span className="flex min-w-0 items-center gap-2 text-sm"><FileText className="h-4 w-4 shrink-0 text-primary" />
        <b>{label}</b> <span className="truncate text-muted-foreground">{path ? fileName(path) : "non fourni"}</span></span>
      {path && <div className="flex gap-1">
        <Button size="sm" variant="outline" onClick={() => view(path)}><Eye className="mr-1 h-4 w-4" />Voir</Button>
        <Button size="sm" variant="ghost" onClick={() => copyLink(path)} aria-label="Copier le lien"><Link2 className="h-4 w-4" /></Button>
        <Button size="sm" variant="ghost" onClick={() => download(path)} aria-label="Télécharger"><Download className="h-4 w-4" /></Button>
      </div>}
    </div>
  );

  const answersOf = (a: App) => {
    const qs = jobs.get(a.job_id)?.custom_questions ?? [];
    const ans = (a.answers ?? {}) as Record<string, string>;
    return Object.entries(ans).map(([k, v]) => ({ q: qs.find((x) => x.id === k)?.label ?? k, v }));
  };

  const candApps = candidate ? apps.filter((a) => a.applicant_id === candidate) : [];

  return (
    <Card className="mt-4 p-4">
      <h3 className="font-display text-lg font-bold">Candidatures aux emplois</h3>
      <p className="mb-3 text-xs text-muted-foreground">
        {apps.length} au total · {count("nouveau")} reçue(s) · {count("preselection")} présélectionnée(s) · {count("retenu")} retenue(s) · {count("rejete")} non retenue(s)
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input placeholder="Nom, e-mail, téléphone, AJ-…" value={q} onChange={(e) => setQ(e.target.value)} className="w-60" />
        <Select value={job} onValueChange={setJob}>
          <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les offres</SelectItem>
            {(data?.jobs ?? []).map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={stage} onValueChange={setStage}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            {STAGES.map((s) => <SelectItem key={s.v} value={s.v}>{s.l}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {filtered.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Aucune candidature.</p>}
      <ul className="divide-y divide-border">
        {filtered.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                <button type="button" onClick={() => setCandidate(a.applicant_id)}
                  className="font-medium text-primary underline decoration-dotted underline-offset-4 transition-colors hover:text-primary/80"
                  title="Voir toutes les informations du candidat">
                  {a.full_name || "Sans nom"}
                </button>
                <Badge variant="secondary" className="ml-2">{stageLabel(a.pipeline_stage)}</Badge>
                {a.total_score != null && <Badge variant="outline" className="ml-1">{a.total_score}/100</Badge>}
              </p>
              <p className="text-xs text-muted-foreground">{applicationNumber(a.id, a.created_at)} · {jobs.get(a.job_id)?.title ?? "Offre supprimée"} · {new Date(a.created_at).toLocaleDateString("fr-FR")}</p>
              <p className="text-xs text-muted-foreground">{[a.email, a.phone].filter(Boolean).join(" · ")} · {a.cv_path ? "CV ✓" : "sans CV"} · {a.cover_letter_path ? "Lettre ✓" : "sans lettre"}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => { setOpen(a); setNote(a.recruiter_note ?? ""); }}><Eye className="mr-1 h-4 w-4" />Ouvrir</Button>
              <Button size="sm" variant="outline" onClick={() => setCandidate(a.applicant_id)}><User className="mr-1 h-4 w-4" />Dossier candidat</Button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {open && <>
            <DialogHeader><DialogTitle>{open.full_name || "Candidat"} — {applicationNumber(open.id, open.created_at)}</DialogTitle></DialogHeader>
            <p className="text-sm text-muted-foreground">{jobs.get(open.job_id)?.title} · {[open.email, open.phone].filter(Boolean).join(" · ")}</p>
            <div className="space-y-2">
              <DocRow label="CV" path={open.cv_path} />
              <DocRow label="Lettre" path={open.cover_letter_path} />
            </div>
            {open.message && <div><p className="text-sm font-semibold">Message</p><p className="whitespace-pre-wrap text-sm">{open.message}</p></div>}
            {answersOf(open).length > 0 && <div className="space-y-2">
              <p className="text-sm font-semibold">Réponses aux questions</p>
              {answersOf(open).map((x, i) => <div key={i} className="rounded-md bg-muted p-2 text-sm"><p className="font-medium">{x.q}</p><p className="whitespace-pre-wrap">{String(x.v)}</p></div>)}
            </div>}
            <div>
              <p className="text-sm font-semibold">Note interne</p>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Visible uniquement par l'équipe" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{stageLabel(open.pipeline_stage)}</Badge>
              <Button size="sm" onClick={() => setStageFor(open, "retenu")}><Check className="mr-1 h-4 w-4" />Valider (retenue)</Button>
              <Button size="sm" variant="outline" onClick={() => setStageFor(open, "preselection")}>Présélectionner</Button>
              <Button size="sm" variant="outline" onClick={() => setStageFor(open, "rejete")}><X className="mr-1 h-4 w-4" />Non retenue</Button>
              <Select value={open.pipeline_stage} onValueChange={(v) => setStageFor(open, v)}>
                <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
                <SelectContent>{STAGES.map((s) => <SelectItem key={s.v} value={s.v}>{s.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </>}
        </DialogContent>
      </Dialog>

      <Dialog open={!!candidate} onOpenChange={(v) => !v && setCandidate(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Dossier de {candApps[0]?.full_name || "candidat"}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{[candApps[0]?.email, candApps[0]?.phone].filter(Boolean).join(" · ")} · {candApps.length} candidature(s)</p>
          {candApps.map((a) => (
            <div key={a.id} className="space-y-3 rounded-md border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{jobs.get(a.job_id)?.title}</p>
                <Badge variant="secondary">{stageLabel(a.pipeline_stage)}</Badge>
                {a.total_score != null && <Badge variant="outline">{a.total_score}/100</Badge>}
              </div>
              <p className="text-xs text-muted-foreground">
                {applicationNumber(a.id, a.created_at)} · envoyée le {new Date(a.created_at).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}
              </p>
              <DocRow label="CV" path={a.cv_path} />
              <DocRow label="Lettre" path={a.cover_letter_path} />
              {a.message && <div>
                <p className="text-sm font-semibold">Message</p>
                <p className="whitespace-pre-wrap text-sm">{a.message}</p>
              </div>}
              {answersOf(a).length > 0 && <div className="space-y-2">
                <p className="text-sm font-semibold">Réponses aux questions</p>
                {answersOf(a).map((x, i) => <div key={i} className="rounded-md bg-muted p-2 text-sm">
                  <p className="font-medium">{x.q}</p>
                  <p className="whitespace-pre-wrap">{String(x.v)}</p>
                </div>)}
              </div>}
              {a.recruiter_note && <div>
                <p className="text-sm font-semibold">Note interne</p>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{a.recruiter_note}</p>
              </div>}
              <Button size="sm" variant="outline" onClick={() => { setCandidate(null); setOpen(a); setNote(a.recruiter_note ?? ""); }}>
                <Eye className="mr-1 h-4 w-4" />Gérer cette candidature
              </Button>
            </div>
          ))}
        </DialogContent>
      </Dialog>

      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-4xl">
          {preview && <>
            <DialogHeader><DialogTitle className="truncate">{fileName(preview.path)}</DialogTitle></DialogHeader>
            {isImg(preview.path) ? <img src={preview.url} alt={fileName(preview.path)} className="max-h-[75vh] w-full object-contain" />
              : isPdf(preview.path) || isText(preview.path) ? <iframe src={preview.url} title="Document" className="h-[75vh] w-full rounded-md border bg-background" />
              : isOffice(preview.path) ? <iframe src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(preview.url)}`} title="Document" className="h-[75vh] w-full rounded-md border" />
              : <iframe src={`https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(preview.url)}`} title="Document" className="h-[75vh] w-full rounded-md border" />}
            <p className="text-xs text-muted-foreground">Si l'aperçu reste vide, utilisez « Ouvrir dans un nouvel onglet » ou « Télécharger ».</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => window.open(preview.url, "_blank")}>Ouvrir dans un nouvel onglet</Button>
              <Button size="sm" variant="ghost" onClick={() => download(preview.path)}><Download className="mr-1 h-4 w-4" />Télécharger</Button>
            </div>
          </>}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
