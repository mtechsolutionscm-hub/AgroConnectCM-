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
import { Plus, Pencil, FileText, Users, Building2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { dateShort } from "@/lib/format";
import {
  REGIONS, SECTORS, CONTRACTS, OPPORTUNITY_TYPES, EXPERIENCE, ORG_TYPES, STAGES, selectCls, openDoc, orgLabel, isExpired,
  type Job, type Recruiter,
} from "@/lib/agrojobs";

export const Route = createFileRoute("/jobs/recruiter")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Espace recruteur — AgroJobs" },
      { name: "description", content: "Publiez vos offres, gérez vos candidatures et suivez vos recrutements sur AgroJobs." },
      { property: "og:title", content: "Espace recruteur — AgroJobs" },
      { property: "og:description", content: "Tableau de bord recruteur AgroConnect." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RecruiterSpace,
});

const emptyJob = {
  title: "", description: "", missions: "", profile_sought: "", skills: "", experience_level: "", contract_type: "",
  opportunity_type: "emploi", sector: "", region: "", location: "", deadline: "", how_to_apply: "",
  require_cv: true, require_cover_letter: false, salary_cfa: "",
};

function RecruiterSpace() {
  const { user, roles } = useAuth();
  const isAdmin = roles.includes("admin");
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState(emptyJob);
  const [selected, setSelected] = useState<string | null>(null);

  const { data } = useQuery({
    enabled: !!user,
    queryKey: ["agrojobs-recruiter", user?.id],
    queryFn: async () => {
      const [org, jobs] = await Promise.all([
        supabase.from("recruiter_profiles").select("*").eq("user_id", user!.id).maybeSingle(),
        supabase.from("jobs").select("*").eq("poster_id", user!.id).order("created_at", { ascending: false }),
      ]);
      const ids = (jobs.data ?? []).map((j) => j.id);
      const apps = ids.length ? (await supabase.from("job_applications").select("*").in("job_id", ids).order("created_at", { ascending: false })).data ?? [] : [];
      return { org: org.data as Recruiter | null, jobs: (jobs.data ?? []) as unknown as Job[], apps };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["agrojobs-recruiter"] });

  if (!user) return <p>Connectez-vous pour publier des offres. <Link to="/auth" className="text-primary underline">Se connecter</Link></p>;
  if (!data) return null;
  if (!data.org) return <OrgForm onSaved={refresh} />;
  if (data.org.is_suspended) return <Card className="p-5">Votre profil recruteur est suspendu par l'administration AgroConnect.</Card>;

  const startEdit = (j?: Job) => {
    setEditing(j ? j.id : "new");
    setForm(j ? {
      title: j.title, description: j.description ?? "", missions: j.missions ?? "", profile_sought: j.profile_sought ?? "",
      skills: (j.skills ?? []).join(", "), experience_level: j.experience_level ?? "", contract_type: j.contract_type ?? "",
      opportunity_type: j.opportunity_type, sector: j.sector ?? "", region: j.region ?? "", location: j.location ?? "",
      deadline: j.deadline ?? "", how_to_apply: j.how_to_apply ?? "", require_cv: j.require_cv,
      require_cover_letter: j.require_cover_letter, salary_cfa: j.salary_cfa ? String(j.salary_cfa) : "",
    } : emptyJob);
  };

  const save = async () => {
    if (!form.title.trim() || !form.description.trim()) return toast.error("Intitulé et description requis");
    const row = {
      ...form,
      skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
      salary_cfa: form.salary_cfa ? +form.salary_cfa : null,
      deadline: form.deadline || null,
      category: form.sector || "agriculture",
      experience_level: form.experience_level || null, contract_type: form.contract_type || null,
      sector: form.sector || null, region: form.region || null,
    };
    const { error } = editing === "new"
      ? await supabase.from("jobs").insert({ ...row, poster_id: user.id, moderation_status: "pending" })
      : await supabase.from("jobs").update(row).eq("id", editing!);
    if (error) return toast.error(error.message);
    toast.success(editing === "new" ? "Offre soumise : elle sera publiée après validation par AgroConnect" : "Offre modifiée");
    setEditing(null);
    refresh();
  };

  const setStatus = async (j: Job, patch: Partial<Job>) => {
    const { error } = await supabase.from("jobs").update(patch).eq("id", j.id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const active = data.jobs.filter((j) => j.status === "open" && j.moderation_status === "approved" && !isExpired(j)).length;
  const hired = data.apps.filter((a) => a.pipeline_stage === "retenu").length;
  const apps = data.apps.filter((a) => a.job_id === selected);
  const set = (k: keyof typeof emptyJob) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Offres publiées", data.jobs.length], ["Offres actives", active], ["Candidatures", data.apps.length], ["Recrutés", hired]].map(([l, v]) => (
          <Card key={l as string} className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="font-display text-2xl font-bold">{v}</p></Card>
        ))}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-2 p-4">
        <div className="flex items-center gap-2"><Building2 className="h-5 w-5 text-primary" /><div><p className="font-bold">{data.org.org_name} {data.org.is_verified && <Badge className="ml-1">Vérifiée</Badge>}</p><p className="text-xs text-muted-foreground">{orgLabel(data.org.org_type)}{data.org.region ? ` · ${data.org.region}` : ""}</p></div></div>
        <div className="flex gap-2">
          <OrgForm existing={data.org} onSaved={refresh} compact />
          <Button onClick={() => startEdit()}><Plus className="mr-1 h-4 w-4" />Nouvelle offre</Button>
        </div>
      </Card>

      {editing && (
        <Card className="grid gap-3 border-primary/30 p-4 sm:grid-cols-2">
          <h2 className="font-display text-lg font-bold sm:col-span-2">{editing === "new" ? "Publier une offre" : "Modifier l'offre"}</h2>
          <div className="sm:col-span-2"><Label>Intitulé du poste *</Label><Input value={form.title} onChange={set("title")} /></div>
          <div className="sm:col-span-2"><Label>Description du poste *</Label><Textarea rows={4} value={form.description} onChange={set("description")} /></div>
          <div className="sm:col-span-2"><Label>Missions et responsabilités</Label><Textarea rows={4} value={form.missions} onChange={set("missions")} /></div>
          <div className="sm:col-span-2"><Label>Profil recherché</Label><Textarea rows={3} value={form.profile_sought} onChange={set("profile_sought")} /></div>
          <div className="sm:col-span-2"><Label>Compétences requises (séparées par des virgules)</Label><Input value={form.skills} onChange={set("skills")} /></div>
          <div><Label>Type d'opportunité</Label><select className={selectCls} value={form.opportunity_type} onChange={set("opportunity_type")}>{OPPORTUNITY_TYPES.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select></div>
          <div><Label>Type de contrat</Label><select className={selectCls} value={form.contract_type} onChange={set("contract_type")}><option value="">—</option>{CONTRACTS.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><Label>Niveau d'expérience</Label><select className={selectCls} value={form.experience_level} onChange={set("experience_level")}><option value="">—</option>{EXPERIENCE.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><Label>Secteur d'activité</Label><select className={selectCls} value={form.sector} onChange={set("sector")}><option value="">—</option>{SECTORS.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><Label>Région</Label><select className={selectCls} value={form.region} onChange={set("region")}><option value="">—</option>{REGIONS.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><Label>Ville / localité</Label><Input value={form.location} onChange={set("location")} /></div>
          <div><Label>Date limite de candidature</Label><Input type="date" value={form.deadline} onChange={set("deadline")} /></div>
          <div><Label>Rémunération mensuelle (FCFA, optionnel)</Label><Input type="number" value={form.salary_cfa} onChange={set("salary_cfa")} /></div>
          <div className="sm:col-span-2"><Label>Modalités de candidature</Label><Textarea rows={2} value={form.how_to_apply} onChange={set("how_to_apply")} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.require_cv} onChange={(e) => setForm({ ...form, require_cv: e.target.checked })} />CV obligatoire</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.require_cover_letter} onChange={(e) => setForm({ ...form, require_cover_letter: e.target.checked })} />Lettre de motivation obligatoire</label>
          <p className="text-xs text-muted-foreground sm:col-span-2">Si la collaboration repose sur des commissions, précisez qu'il ne s'agit pas d'un emploi salarié et indiquez le taux et les conditions de versement. Aucun frais de candidature ne peut être demandé.</p>
          <div className="flex gap-2 sm:col-span-2"><Button onClick={save}>{editing === "new" ? "Soumettre l'offre pour validation" : "Enregistrer"}</Button><Button variant="ghost" onClick={() => setEditing(null)}>Annuler</Button></div>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="mb-3 font-display text-lg font-bold">Mes offres</h2>
        {!data.jobs.length ? <p className="text-sm text-muted-foreground">Aucune offre publiée.</p> : (
          <ul className="divide-y">
            {data.jobs.map((j) => {
              const n = data.apps.filter((a) => a.job_id === j.id).length;
              const state = j.moderation_status === "rejected" ? "Refusée par l'admin" : j.moderation_status === "pending" ? "En attente de validation" : j.status === "closed" ? "Clôturée" : j.moderation_status === "paused" ? "Désactivée" : isExpired(j) ? "Clôturée (date limite dépassée)" : "Active";
              return (
                <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <Link to="/jobs/$jobId" params={{ jobId: j.id }} className="font-medium hover:underline">{j.title}</Link>
                    <p className="text-xs text-muted-foreground">{dateShort(j.created_at)} · {j.views} vues · <Badge variant="outline">{state}</Badge></p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant={selected === j.id ? "default" : "outline"} onClick={() => setSelected(selected === j.id ? null : j.id)}><Users className="mr-1 h-3 w-3" />{n}</Button>
                    <Button size="sm" variant="ghost" onClick={() => startEdit(j)}><Pencil className="h-3 w-3" /></Button>
                    {j.status === "open" && j.moderation_status === "approved" && <Button size="sm" variant="ghost" onClick={() => setStatus(j, { moderation_status: "paused" })}>Désactiver</Button>}
                    {j.status === "open" && j.moderation_status === "paused" && <Button size="sm" variant="ghost" onClick={() => setStatus(j, { moderation_status: "approved" })}>Réactiver</Button>}
                    {j.status === "open" ? <Button size="sm" variant="ghost" onClick={() => setStatus(j, { status: "closed" })}>Clôturer</Button>
                      : <Button size="sm" variant="ghost" onClick={() => setStatus(j, { status: "open" })}>Rouvrir</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {selected && (
        <Card className="p-4">
          <h2 className="mb-3 font-display text-lg font-bold">Candidatures — {data.jobs.find((j) => j.id === selected)?.title}</h2>
          {!apps.length ? <p className="text-sm text-muted-foreground">Aucune candidature reçue.</p> : (
            <ul className="divide-y">{apps.map((a) => <AppRow key={a.id} a={a} onChange={refresh} />)}</ul>
          )}
        </Card>
      )}

      {isAdmin && <AdminPanel />}
    </div>
  );
}

type App = { id: string; full_name: string | null; email: string | null; phone: string | null; message: string | null; cv_path: string | null; cover_letter_path: string | null; pipeline_stage: string; recruiter_note: string | null; created_at: string };

function AppRow({ a, onChange }: { a: App; onChange: () => void }) {
  const [note, setNote] = useState(a.recruiter_note ?? "");
  const update = async (patch: Partial<App>) => {
    const { error } = await supabase.from("job_applications").update(patch).eq("id", a.id);
    if (error) return toast.error(error.message);
    toast.success("Candidature mise à jour");
    onChange();
  };
  const open = (p: string) => openDoc(p).catch((e) => toast.error(e.message));
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-medium">{a.full_name ?? "Candidat"}</p><p className="text-xs text-muted-foreground">{a.email} · {a.phone} · {dateShort(a.created_at)}</p></div>
        <div className="flex items-center gap-1">
          {a.cv_path && <Button size="sm" variant="outline" onClick={() => open(a.cv_path!)}><FileText className="mr-1 h-3 w-3" />CV</Button>}
          {a.cover_letter_path && <Button size="sm" variant="outline" onClick={() => open(a.cover_letter_path!)}><FileText className="mr-1 h-3 w-3" />Lettre</Button>}
          <select className={selectCls + " w-40"} value={a.pipeline_stage} onChange={(e) => update({ pipeline_stage: e.target.value })}>{STAGES.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</select>
        </div>
      </div>
      {a.message && <p className="rounded bg-muted p-2 text-sm">{a.message}</p>}
      <div className="flex gap-2"><Input placeholder="Note interne" value={note} onChange={(e) => setNote(e.target.value)} /><Button size="sm" variant="ghost" onClick={() => update({ recruiter_note: note })}>Enregistrer</Button></div>
    </li>
  );
}

function OrgForm({ existing, onSaved, compact }: { existing?: Recruiter; onSaved: () => void; compact?: boolean }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(!compact);
  const [f, setF] = useState({ org_name: "", org_type: "entreprise", description: "", website: "", email: "", phone: "", region: "" });
  useEffect(() => {
    if (existing) setF({ org_name: existing.org_name, org_type: existing.org_type, description: existing.description ?? "", website: existing.website ?? "", email: existing.email ?? "", phone: existing.phone ?? "", region: existing.region ?? "" });
  }, [existing]);
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}>Modifier le profil</Button>;
  const save = async () => {
    if (!f.org_name.trim()) return toast.error("Nom de l'organisation requis");
    const { error } = existing
      ? await supabase.from("recruiter_profiles").update(f).eq("user_id", user!.id)
      : await supabase.from("recruiter_profiles").insert({ ...f, user_id: user!.id });
    if (error) return toast.error(error.message);
    toast.success("Profil recruteur enregistré");
    if (compact) setOpen(false);
    onSaved();
  };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const body = (
    <Card className="grid gap-3 p-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><h2 className="font-display text-lg font-bold">Profil de l'organisation</h2>{!existing && <p className="text-sm text-muted-foreground">Créez votre profil recruteur pour publier des offres.</p>}</div>
      <div><Label>Nom de l'organisation *</Label><Input value={f.org_name} onChange={set("org_name")} /></div>
      <div><Label>Type</Label><select className={selectCls} value={f.org_type} onChange={set("org_type")}>{ORG_TYPES.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select></div>
      <div className="sm:col-span-2"><Label>Présentation</Label><Textarea value={f.description} onChange={set("description")} /></div>
      <div><Label>E-mail de contact</Label><Input value={f.email} onChange={set("email")} /></div>
      <div><Label>Téléphone</Label><Input value={f.phone} onChange={set("phone")} /></div>
      <div><Label>Site web</Label><Input value={f.website} onChange={set("website")} /></div>
      <div><Label>Région</Label><select className={selectCls} value={f.region} onChange={set("region")}><option value="">—</option>{REGIONS.map((x) => <option key={x}>{x}</option>)}</select></div>
      <div className="flex gap-2 sm:col-span-2"><Button onClick={save}>Enregistrer</Button>{compact && <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>}</div>
    </Card>
  );
  return compact ? <div className="fixed inset-0 z-50 overflow-auto bg-background/80 p-4 backdrop-blur"><div className="mx-auto max-w-2xl">{body}</div></div> : body;
}

function AdminPanel() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["agrojobs-admin"],
    queryFn: async () => {
      const [jobs, orgs, apps] = await Promise.all([
        supabase.from("jobs").select("id,title,poster_id,status,moderation_status,views,created_at").order("created_at", { ascending: false }).limit(200),
        supabase.from("recruiter_profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("job_applications").select("id", { count: "exact", head: true }),
      ]);
      return { jobs: jobs.data ?? [], orgs: (orgs.data ?? []) as Recruiter[], appCount: apps.count ?? 0 };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["agrojobs-admin"] });
  if (!data) return null;
  const orgName = new Map(data.orgs.map((o) => [o.user_id, o.org_name]));
  const mod = async (id: string, moderation_status: string) => { await supabase.from("jobs").update({ moderation_status }).eq("id", id); refresh(); };
  const org = async (id: string, patch: Partial<Recruiter>) => { const { error } = await supabase.from("recruiter_profiles").update(patch).eq("user_id", id); if (error) toast.error(error.message); refresh(); };

  return (
    <Card className="space-y-4 border-gold/40 p-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold"><ShieldCheck className="h-5 w-5" />Administration AgroJobs</h2>
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Organisations", data.orgs.length], ["Offres", data.jobs.length], ["Offres ouvertes", data.jobs.filter((j) => j.status === "open").length], ["Candidatures", data.appCount]].map(([l, v]) => (
          <div key={l as string} className="rounded border p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="font-display text-xl font-bold">{v}</p></div>
        ))}
      </div>
      <div>
        <h3 className="mb-2 font-bold">Modération des offres</h3>
        <ul className="max-h-96 divide-y overflow-auto">
          {data.jobs.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span><Link to="/jobs/$jobId" params={{ jobId: j.id }} className="font-medium hover:underline">{j.title}</Link> <span className="text-xs text-muted-foreground">· {orgName.get(j.poster_id) ?? "—"} · {j.views} vues</span></span>
              <span className="flex items-center gap-1">
                <Badge variant="outline">{j.moderation_status}</Badge>
                {j.moderation_status !== "approved" && <Button size="sm" variant="ghost" onClick={() => mod(j.id, "approved")}>Approuver</Button>}
                {j.moderation_status !== "rejected" && <Button size="sm" variant="ghost" onClick={() => mod(j.id, "rejected")}>Retirer</Button>}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-2 font-bold">Organisations inscrites</h3>
        <ul className="max-h-96 divide-y overflow-auto">
          {data.orgs.map((o) => (
            <li key={o.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="font-medium">{o.org_name} <span className="text-xs text-muted-foreground">· {orgLabel(o.org_type)}</span></span>
              <span className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => org(o.user_id, { is_verified: !o.is_verified })}>{o.is_verified ? "Retirer vérification" : "Vérifier"}</Button>
                <Button size="sm" variant="ghost" onClick={() => org(o.user_id, { is_suspended: !o.is_suspended })}>{o.is_suspended ? "Réactiver" : "Suspendre"}</Button>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
