import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Building2, MapPin, CalendarClock, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { dateShort, fcfa } from "@/lib/format";
import { oppLabel, orgLabel, stageLabel, isExpired, applicationNumber, type Job, type Recruiter } from "@/lib/agrojobs";

export const Route = createFileRoute("/jobs/$jobId")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Offre d'emploi — AgroJobs | AgroConnect" },
      { name: "description", content: "Détails de l'offre, profil recherché et candidature en ligne sur AgroJobs." },
      { property: "og:title", content: "Offre d'emploi — AgroJobs" },
      { property: "og:description", content: "Consultez l'offre et postulez directement sur AgroConnect." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JobDetail,
});

function Section({ title, text }: { title: string; text: string | null }) {
  if (!text) return null;
  return <div className="mt-5"><h2 className="font-display text-lg font-bold">{title}</h2><p className="mt-1 whitespace-pre-line text-sm">{text}</p></div>;
}

function JobDetail() {
  const { jobId } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["agrojob", jobId, user?.id],
    queryFn: async () => {
      const { data: job } = await supabase.from("jobs").select("*").eq("id", jobId).maybeSingle();
      if (!job) return null;
      const { data: org } = await supabase.from("recruiter_profiles").select("*").eq("user_id", job.poster_id).maybeSingle();
      const mine = user ? (await supabase.from("job_applications").select("id,pipeline_stage,created_at").eq("job_id", jobId).eq("applicant_id", user.id).maybeSingle()).data : null;
      return { job: job as unknown as Job, org: org as Recruiter | null, mine };
    },
  });

  useEffect(() => {
    void supabase.rpc("increment_job_view", { _job: jobId });
    if (user) void supabase.from("job_views").upsert({ user_id: user.id, job_id: jobId, viewed_at: new Date().toISOString() });
  }, [jobId, user]);

  if (isLoading) return <Loader2 className="h-6 w-6 animate-spin" />;
  if (!data) return <p>Offre introuvable. <Link to="/jobs" className="text-primary underline">Retour aux offres</Link></p>;
  const { job, org, mine } = data;
  const closed = job.status === "closed" || isExpired(job);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <Card className="p-5">
        <Link to="/jobs" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />Toutes les offres</Link>
        <h1 className="font-display text-2xl font-bold">{job.title}</h1>
        <p className="mt-1 flex items-center gap-1 text-muted-foreground"><Building2 className="h-4 w-4" />{org?.org_name ?? "Organisation"}{org?.is_verified && <Badge className="ml-2">Vérifiée</Badge>}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge variant="secondary">{oppLabel(job.opportunity_type)}</Badge>
          {job.contract_type && <Badge variant="outline">{job.contract_type}</Badge>}
          {job.experience_level && <Badge variant="outline">{job.experience_level}</Badge>}
          {job.sector && <Badge variant="outline">{job.sector}</Badge>}
          {(job.region || job.location) && <Badge variant="outline"><MapPin className="mr-1 h-3 w-3" />{[job.location, job.region].filter(Boolean).join(", ")}</Badge>}
          {job.salary_cfa ? <Badge variant="outline">{fcfa(job.salary_cfa)}/mois</Badge> : null}
        </div>
        <p className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span>Publiée le {dateShort(job.created_at)}</span>
          {job.deadline && <span className="flex items-center gap-1"><CalendarClock className="h-3 w-3" />Date limite : {dateShort(job.deadline)}</span>}
        </p>
        <Section title="Description du poste" text={job.description} />
        <Section title="Missions et responsabilités" text={job.missions} />
        <Section title="Profil recherché" text={job.profile_sought} />
        {job.skills?.length > 0 && <div className="mt-5"><h2 className="font-display text-lg font-bold">Compétences requises</h2><div className="mt-2 flex flex-wrap gap-1.5">{job.skills.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}</div></div>}
        <Section title="Modalités de candidature" text={job.how_to_apply} />
        {org && (
          <div className="mt-6 rounded-lg border p-4">
            <h2 className="font-display font-bold">À propos de {org.org_name}</h2>
            <p className="text-xs text-muted-foreground">{orgLabel(org.org_type)}{org.region ? ` · ${org.region}` : ""}</p>
            {org.description && <p className="mt-2 text-sm">{org.description}</p>}
            {org.website && <a href={org.website} target="_blank" rel="noreferrer" className="mt-1 block text-sm text-primary underline">{org.website}</a>}
          </div>
        )}
      </Card>
      <div>
        {mine ? (
          <Card className="p-5"><CheckCircle2 className="h-6 w-6 text-primary" /><p className="mt-2 font-bold">Vous avez postulé le {dateShort(mine.created_at)}</p><p className="text-sm text-muted-foreground">N° de candidature : <b>{applicationNumber(mine.id, mine.created_at)}</b> · Statut : {stageLabel(mine.pipeline_stage)}</p><Link to="/jobs/me" className="mt-2 inline-block text-sm text-primary underline">Suivre mes candidatures</Link></Card>
        ) : closed ? (
          <Card className="p-5"><p className="font-bold">Cette offre n'accepte plus de candidatures.</p></Card>
        ) : !user ? (
          <Card className="p-5"><p className="mb-3">Connectez-vous pour postuler à cette offre.</p><Button asChild><Link to="/auth">Se connecter</Link></Button></Card>
        ) : user.id === job.poster_id ? (
          <Card className="p-5"><p className="mb-3">C'est votre offre.</p><Button asChild variant="outline"><Link to="/jobs/recruiter">Voir les candidatures</Link></Button></Card>
        ) : (
          <ApplyForm job={job} onDone={() => qc.invalidateQueries({ queryKey: ["agrojob", jobId] })} />
        )}
      </div>
    </div>
  );
}

function ApplyForm({ job, onDone }: { job: Job; onDone: () => void }) {
  const { user } = useAuth();
  const [f, setF] = useState({ full_name: "", email: user?.email ?? "", phone: "", message: "" });
  const [cv, setCv] = useState<File | null>(null);
  const [letter, setLetter] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const questions = job.custom_questions ?? [];
  const [answers, setAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    void supabase.from("profiles").select("full_name,phone,email").eq("id", user.id).maybeSingle().then(({ data }) => {
      if (data) setF((p) => ({ ...p, full_name: p.full_name || data.full_name || "", phone: p.phone || data.phone || "", email: p.email || data.email || "" }));
    });
  }, [user]);

  const upload = async (file: File, kind: string) => {
    if (file.size > 10 * 1024 * 1024) throw new Error("Fichier trop lourd (10 Mo max)");
    const path = `${user!.id}/${job.id}/${kind}-${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
    const { error } = await supabase.storage.from("job-documents").upload(path, file);
    if (error) throw error;
    return path;
  };

  const submit = async () => {
    if (!f.full_name || !f.email) return toast.error("Nom et e-mail requis");
    if (job.require_cv && !cv) return toast.error("Le CV est requis pour cette offre");
    if (job.require_cover_letter && !letter) return toast.error("La lettre de motivation est requise");
    if (questions.some((q) => !answers[q.id]?.trim())) return toast.error("Répondez à toutes les questions de l'offre");
    setBusy(true);
    try {
      const cv_path = cv ? await upload(cv, "cv") : null;
      const cover_letter_path = letter ? await upload(letter, "lettre") : null;
      const { error } = await supabase.from("job_applications").insert({ job_id: job.id, applicant_id: user!.id, ...f, cv_path, cover_letter_path, answers });
      if (error) throw error;
      toast.success("Candidature envoyée");
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3 p-5">
      <h2 className="font-display text-lg font-bold">Postuler</h2>
      <div><Label>Nom complet</Label><Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
      <div><Label>E-mail</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      <div><Label>Téléphone</Label><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
      <div><Label>CV (PDF, Word, ODT, image){job.require_cv ? " *" : ""}</Label><Input type="file" accept=".pdf,.doc,.docx,.odt,.rtf,.txt,image/*" onChange={(e) => setCv(e.target.files?.[0] ?? null)} /></div>
      <div><Label>Lettre de motivation{job.require_cover_letter ? " *" : ""}</Label><Input type="file" accept=".pdf,.doc,.docx,.odt,.rtf,.txt,image/*" onChange={(e) => setLetter(e.target.files?.[0] ?? null)} /></div>
      {questions.map((q) => (
        <div key={q.id}><Label>{q.label} *</Label><Textarea rows={2} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} /></div>
      ))}
      <p className="text-xs text-muted-foreground">Aucun frais de candidature n'est demandé. Vos documents restent privés : seuls le recruteur et AgroConnect y ont accès.</p>
      <div><Label>Message au recruteur</Label><Textarea value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
      <Button className="w-full" disabled={busy} onClick={submit}>{busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Envoyer ma candidature</Button>
    </Card>
  );
}
