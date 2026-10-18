import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Bell, Trash2, FileText } from "lucide-react";
import { toast } from "sonner";
import { dateShort } from "@/lib/format";
import { REGIONS, SECTORS, CONTRACTS, stageLabel, selectCls, openDoc, applicationNumber } from "@/lib/agrojobs";

export const Route = createFileRoute("/jobs/me")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Mon espace candidat — AgroJobs" },
      { name: "description", content: "Suivez vos candidatures, offres consultées et alertes emploi sur AgroJobs." },
      { property: "og:title", content: "Mon espace candidat — AgroJobs" },
      { property: "og:description", content: "Candidatures, historique et alertes emploi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CandidateSpace,
});

function CandidateSpace() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [alert, setAlert] = useState({ keyword: "", sector: "", region: "", contract_type: "" });

  const { data } = useQuery({
    enabled: !!user,
    queryKey: ["agrojobs-me", user?.id],
    queryFn: async () => {
      const uid = user!.id;
      const [apps, views, alerts] = await Promise.all([
        supabase.from("job_applications").select("id,job_id,created_at,pipeline_stage,cv_path,cover_letter_path,jobs(title,status,deadline)").eq("applicant_id", uid).order("created_at", { ascending: false }),
        supabase.from("job_views").select("job_id,viewed_at,jobs(title,status)").eq("user_id", uid).order("viewed_at", { ascending: false }).limit(30),
        supabase.from("job_alerts").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
      ]);
      return { apps: apps.data ?? [], views: views.data ?? [], alerts: alerts.data ?? [] };
    },
  });

  if (!user) return <p>Connectez-vous pour accéder à votre espace. <Link to="/auth" className="text-primary underline">Se connecter</Link></p>;
  const refresh = () => qc.invalidateQueries({ queryKey: ["agrojobs-me"] });

  const addAlert = async () => {
    const row = Object.fromEntries(Object.entries(alert).map(([k, v]) => [k, v.trim() || null]));
    if (!Object.values(row).some(Boolean)) return toast.error("Choisissez au moins un critère");
    const { error } = await supabase.from("job_alerts").insert({ ...row, user_id: user.id });
    if (error) return toast.error(error.message);
    toast.success("Alerte créée : vous serez notifié des nouvelles offres");
    setAlert({ keyword: "", sector: "", region: "", contract_type: "" });
    refresh();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <Card className="p-4">
          <h2 className="mb-3 font-display text-lg font-bold">Mes candidatures ({data?.apps.length ?? 0})</h2>
          {!data?.apps.length ? <p className="text-sm text-muted-foreground">Aucune candidature pour l'instant. <Link to="/jobs" className="text-primary underline">Voir les offres</Link></p> : (
            <ul className="divide-y">
              {data.apps.map((a) => {
                const j = a.jobs as { title: string; status: string } | null;
                return (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <Link to="/jobs/$jobId" params={{ jobId: a.job_id }} className="font-medium hover:underline">{j?.title ?? "Offre"}</Link>
                      <p className="text-xs text-muted-foreground">Envoyée le {dateShort(a.created_at)}{j?.status === "closed" ? " · offre clôturée" : ""}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {a.cv_path && <Button size="sm" variant="ghost" onClick={() => openDoc(a.cv_path!).catch((e) => toast.error(e.message))}><FileText className="mr-1 h-3 w-3" />CV</Button>}
                      <span className="text-xs text-muted-foreground">{applicationNumber(a.id, a.created_at)}</span><Badge variant={a.pipeline_stage === "rejete" ? "destructive" : "secondary"}>{stageLabel(a.pipeline_stage)}</Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="mb-3 font-display text-lg font-bold">Offres consultées</h2>
          {!data?.views.length ? <p className="text-sm text-muted-foreground">Aucune offre consultée.</p> : (
            <ul className="divide-y">
              {data.views.map((v) => (
                <li key={v.job_id} className="flex justify-between py-2 text-sm">
                  <Link to="/jobs/$jobId" params={{ jobId: v.job_id }} className="hover:underline">{(v.jobs as { title: string } | null)?.title ?? "Offre"}</Link>
                  <span className="text-xs text-muted-foreground">{dateShort(v.viewed_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="space-y-5">
        <Card className="space-y-2 p-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Bell className="h-4 w-4" />Alertes emploi</h2>
          <Input placeholder="Mot-clé (ex. agronome)" value={alert.keyword} onChange={(e) => setAlert({ ...alert, keyword: e.target.value })} />
          <select className={selectCls} value={alert.sector} onChange={(e) => setAlert({ ...alert, sector: e.target.value })}><option value="">Tous secteurs</option>{SECTORS.map((x) => <option key={x}>{x}</option>)}</select>
          <select className={selectCls} value={alert.region} onChange={(e) => setAlert({ ...alert, region: e.target.value })}><option value="">Toutes régions</option>{REGIONS.map((x) => <option key={x}>{x}</option>)}</select>
          <select className={selectCls} value={alert.contract_type} onChange={(e) => setAlert({ ...alert, contract_type: e.target.value })}><option value="">Tout contrat</option>{CONTRACTS.map((x) => <option key={x}>{x}</option>)}</select>
          <Button className="w-full" onClick={addAlert}>Créer l'alerte</Button>
          <ul className="space-y-1 pt-2">
            {data?.alerts.map((a) => (
              <li key={a.id} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
                <span>{[a.keyword, a.sector, a.region, a.contract_type].filter(Boolean).join(" · ")}</span>
                <Button size="icon" variant="ghost" onClick={async () => { await supabase.from("job_alerts").delete().eq("id", a.id); refresh(); }}><Trash2 className="h-3 w-3" /></Button>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-4 text-sm">
          <p className="mb-2">Vos coordonnées (nom, téléphone) sont reprises automatiquement dans vos candidatures.</p>
          <Button asChild variant="outline" size="sm"><Link to="/dashboard">Mettre à jour mon profil</Link></Button>
        </Card>
      </div>
    </div>
  );
}
