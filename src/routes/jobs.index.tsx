import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Briefcase, MapPin, CalendarClock, Search, Building2 } from "lucide-react";
import { dateShort } from "@/lib/format";
import { REGIONS, SECTORS, CONTRACTS, OPPORTUNITY_TYPES, oppLabel, selectCls, isExpired, type Job, type Recruiter } from "@/lib/agrojobs";

export const Route = createFileRoute("/jobs/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "AgroJobs — Offres d'emploi agricoles | AgroConnect" },
      { name: "description", content: "Recherchez et postulez aux offres d'emploi, stages et consultances du secteur agricole au Cameroun." },
      { property: "og:title", content: "AgroJobs — Offres d'emploi agricoles" },
      { property: "og:description", content: "Emplois, stages et opportunités agricoles au Cameroun et en zone CEMAC." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JobsList,
});

function JobsList() {
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [region, setRegion] = useState("");
  const [type, setType] = useState("");
  const [contract, setContract] = useState("");
  const [since, setSince] = useState("");

  const { data } = useQuery({
    queryKey: ["agrojobs-public"],
    queryFn: async () => {
      const { data: jobs } = await supabase.from("jobs").select("*").eq("status", "open").eq("moderation_status", "approved").order("created_at", { ascending: false });
      const ids = [...new Set((jobs ?? []).map((j) => j.poster_id))];
      const { data: orgs } = ids.length ? await supabase.from("recruiter_profiles").select("*").in("user_id", ids) : { data: [] };
      return { jobs: (jobs ?? []) as unknown as Job[], orgs: (orgs ?? []) as Recruiter[] };
    },
  });

  const list = useMemo(() => {
    const orgs = new Map((data?.orgs ?? []).map((o) => [o.user_id, o]));
    const s = q.trim().toLowerCase();
    const minDate = since ? Date.now() - +since * 86400000 : 0;
    return (data?.jobs ?? [])
      .filter((j) => !isExpired(j) && !orgs.get(j.poster_id)?.is_suspended)
      .filter((j) => !s || [j.title, j.description, j.location, orgs.get(j.poster_id)?.org_name, ...(j.skills ?? [])].join(" ").toLowerCase().includes(s))
      .filter((j) => (!sector || j.sector === sector) && (!region || j.region === region) && (!type || j.opportunity_type === type) && (!contract || j.contract_type === contract))
      .filter((j) => new Date(j.created_at).getTime() >= minDate)
      .map((j) => ({ j, org: orgs.get(j.poster_id) }));
  }, [data, q, sector, region, type, contract, since]);

  return (
    <>
      <Card className="mb-5 grid gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="relative sm:col-span-3 lg:col-span-2">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Métier, poste, compétence…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={selectCls} value={sector} onChange={(e) => setSector(e.target.value)}><option value="">Tous secteurs</option>{SECTORS.map((x) => <option key={x}>{x}</option>)}</select>
        <select className={selectCls} value={region} onChange={(e) => setRegion(e.target.value)}><option value="">Toutes régions</option>{REGIONS.map((x) => <option key={x}>{x}</option>)}</select>
        <select className={selectCls} value={type} onChange={(e) => setType(e.target.value)}><option value="">Tout type</option>{OPPORTUNITY_TYPES.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select>
        <div className="grid grid-cols-2 gap-2">
          <select className={selectCls} value={contract} onChange={(e) => setContract(e.target.value)}><option value="">Contrat</option>{CONTRACTS.map((x) => <option key={x}>{x}</option>)}</select>
          <select className={selectCls} value={since} onChange={(e) => setSince(e.target.value)}><option value="">Date</option><option value="1">24 h</option><option value="7">7 jours</option><option value="30">30 jours</option></select>
        </div>
      </Card>
      <p className="mb-3 text-sm text-muted-foreground">{list.length} offre(s)</p>
      {list.length === 0 ? <p className="text-muted-foreground">Aucune offre ne correspond à votre recherche.</p> : (
        <ul className="grid gap-3">
          {list.map(({ j, org }) => (
            <li key={j.id}>
              <Link to="/jobs/$jobId" params={{ jobId: j.id }}>
                <Card className="p-4 transition hover:border-primary/50">
                  <div className="flex items-start gap-3">
                    <Briefcase className="mt-1 h-5 w-5 text-primary" />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-lg font-bold">{j.title}</h3>
                      <p className="flex items-center gap-1 text-sm text-muted-foreground"><Building2 className="h-3.5 w-3.5" />{org?.org_name ?? "Organisation"}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge variant="secondary">{oppLabel(j.opportunity_type)}</Badge>
                        {j.contract_type && <Badge variant="outline">{j.contract_type}</Badge>}
                        {j.sector && <Badge variant="outline">{j.sector}</Badge>}
                        {(j.region || j.location) && <Badge variant="outline"><MapPin className="mr-1 h-3 w-3" />{[j.location, j.region].filter(Boolean).join(", ")}</Badge>}
                      </div>
                      <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span>Publiée le {dateShort(j.created_at)}</span>
                        {j.deadline && <span className="flex items-center gap-1"><CalendarClock className="h-3 w-3" />Limite : {dateShort(j.deadline)}</span>}
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
