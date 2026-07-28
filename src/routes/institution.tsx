import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RoleGuard } from "@/components/role-guard";
import {
  Building2, ClipboardCheck, GraduationCap, MapPin,
  Users, TrendingUp, Download, Landmark,
} from "lucide-react";
import { dateShort } from "@/lib/format";
import {
  getInstitutionOverview,
  listInstitutionCooperatives,
  listInstitutionApplications,
  listInstitutionTrainings,
  listInstitutionFocalPoints,
} from "@/lib/institution.functions";

export const Route = createFileRoute("/institution")({
  head: () => ({
    meta: [
      { title: "Tableau de bord institutionnel — MINADER" },
      { name: "description", content: "Vue nationale des coopératives, dossiers KYC, formations et points focaux pour les institutions partenaires (MINADER)." },
      { property: "og:title", content: "Tableau de bord institutionnel — MINADER" },
      { property: "og:description", content: "Ressources agricoles et suivi national pour les institutions partenaires." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RoleGuard allow={["institution", "admin"] as any}>
      <InstitutionDashboard />
    </RoleGuard>
  ),
});

function toCsv(rows: Record<string, any>[], filename: string) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: any) => {
    const s = v == null ? "" : Array.isArray(v) ? v.join("|") : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function InstitutionDashboard() {
  const overviewFn = useServerFn(getInstitutionOverview);
  const coopsFn = useServerFn(listInstitutionCooperatives);
  const appsFn = useServerFn(listInstitutionApplications);
  const trainFn = useServerFn(listInstitutionTrainings);
  const focalFn = useServerFn(listInstitutionFocalPoints);

  const overview = useQuery({ queryKey: ["inst-overview"], queryFn: () => overviewFn() });
  const coops = useQuery({ queryKey: ["inst-coops"], queryFn: () => coopsFn() });
  const apps = useQuery({ queryKey: ["inst-apps"], queryFn: () => appsFn() });
  const trainings = useQuery({ queryKey: ["inst-trainings"], queryFn: () => trainFn() });
  const focals = useQuery({ queryKey: ["inst-focals"], queryFn: () => focalFn() });

  const o: any = overview.data ?? {};

  return (
    <div className="container-app py-6 sm:py-8">
      {/* Header responsive */}
      <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:flex-wrap sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 sm:h-12 sm:w-12">
            <Landmark className="h-5 w-5 text-primary sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl font-black sm:text-2xl">Institution — MINADER</h1>
            <p className="truncate text-xs text-muted-foreground sm:text-sm">
              Ressources agricoles nationales — lecture seule
            </p>
          </div>
        </div>
        <Badge variant="outline" className="shrink-0">Lecture seule</Badge>
      </header>

      {/* KPIs responsive */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi icon={Building2} label="Coopératives" value={o.coops_total ?? "—"} />
        <Kpi icon={ClipboardCheck} label="KYC en attente" value={o.apps_pending ?? "—"} />
        <Kpi icon={Users} label="Membres actifs" value={o.members_total ?? "—"} />
        <Kpi icon={GraduationCap} label="Formations publiées" value={o.trainings_published ?? "—"} />
        <Kpi icon={TrendingUp} label="Inscriptions" value={o.enrollments_total ?? "—"} />
        <Kpi icon={GraduationCap} label="Formations terminées" value={o.enrollments_completed ?? "—"} />
        <Kpi icon={MapPin} label="Points focaux" value={o.focal_points_active ?? "—"} />
        <Kpi icon={ClipboardCheck} label="KYC approuvés" value={o.apps_approved ?? "—"} />
      </div>

      {/* Répartition régionale */}
      {o.coops_by_region && (
        <Card className="mb-6 p-4 sm:p-5">
          <h2 className="mb-3 font-display text-base font-bold sm:text-lg">Coopératives par région</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {Object.entries(o.coops_by_region as Record<string, number>)
              .sort((a, b) => b[1] - a[1])
              .map(([region, cnt]) => (
                <div key={region} className="rounded-lg border bg-muted/30 p-3">
                  <p className="truncate text-xs text-muted-foreground">{region}</p>
                  <p className="font-display text-xl font-bold">{cnt}</p>
                </div>
              ))}
          </div>
        </Card>
      )}

      <Tabs defaultValue="coops">
        <TabsList className="flex w-full flex-wrap gap-1">
          <TabsTrigger value="coops"><Building2 className="mr-1 h-4 w-4" />Coopératives</TabsTrigger>
          <TabsTrigger value="kyc"><ClipboardCheck className="mr-1 h-4 w-4" />KYC</TabsTrigger>
          <TabsTrigger value="trainings"><GraduationCap className="mr-1 h-4 w-4" />Formations</TabsTrigger>
          <TabsTrigger value="focal"><MapPin className="mr-1 h-4 w-4" />Points focaux</TabsTrigger>
        </TabsList>

        {/* --- Cooperatives --- */}
        <TabsContent value="coops">
          <SectionCard
            title={`Base coopératives (${coops.data?.length ?? 0})`}
            onExport={() => toCsv(coops.data ?? [], "cooperatives.csv")}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Nom</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Région</th>
                    <th className="py-2 pr-3 hidden sm:table-cell">Département</th>
                    <th className="py-2 pr-3 hidden md:table-cell">Filières</th>
                    <th className="py-2 pr-3 hidden md:table-cell">Créée</th>
                  </tr>
                </thead>
                <tbody>
                  {(coops.data ?? []).map((c: any) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{c.name}</td>
                      <td className="py-2 pr-3"><Badge variant="outline">{c.entity_type}</Badge></td>
                      <td className="py-2 pr-3">{c.region ?? "—"}</td>
                      <td className="py-2 pr-3 hidden sm:table-cell">{c.department ?? "—"}</td>
                      <td className="py-2 pr-3 hidden md:table-cell">{(c.filieres ?? []).join(", ") || "—"}</td>
                      <td className="py-2 pr-3 hidden md:table-cell text-muted-foreground">{dateShort(c.created_at)}</td>
                    </tr>
                  ))}
                  {(coops.data ?? []).length === 0 && (
                    <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">Aucune coopérative.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </TabsContent>

        {/* --- KYC --- */}
        <TabsContent value="kyc">
          <SectionCard
            title={`Dossiers KYC (${apps.data?.length ?? 0})`}
            onExport={() => toCsv(apps.data ?? [], "kyc-applications.csv")}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Structure</th>
                    <th className="py-2 pr-3">Statut</th>
                    <th className="py-2 pr-3 hidden sm:table-cell">Région</th>
                    <th className="py-2 pr-3 hidden md:table-cell">Représentant</th>
                    <th className="py-2 pr-3 hidden md:table-cell">Créée</th>
                  </tr>
                </thead>
                <tbody>
                  {(apps.data ?? []).map((a: any) => (
                    <tr key={a.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{a.legal_name}</td>
                      <td className="py-2 pr-3">
                        <Badge variant={a.status === "approved" ? "default" : a.status === "rejected" ? "destructive" : "outline"}>
                          {a.status}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 hidden sm:table-cell">{a.region ?? "—"}</td>
                      <td className="py-2 pr-3 hidden md:table-cell">{a.representative_name}</td>
                      <td className="py-2 pr-3 hidden md:table-cell text-muted-foreground">{dateShort(a.created_at)}</td>
                    </tr>
                  ))}
                  {(apps.data ?? []).length === 0 && (
                    <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">Aucun dossier.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </TabsContent>

        {/* --- Trainings --- */}
        <TabsContent value="trainings">
          <SectionCard
            title={`Modules de formation (${trainings.data?.length ?? 0})`}
            onExport={() => toCsv(trainings.data ?? [], "formations.csv")}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(trainings.data ?? []).map((m: any) => (
                <Card key={m.id} className="p-4">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <h3 className="min-w-0 truncate font-semibold">{m.title}</h3>
                    <Badge variant={m.is_published ? "default" : "outline"} className="shrink-0">
                      {m.is_published ? "Publié" : "Brouillon"}
                    </Badge>
                  </div>
                  <p className="mb-3 text-xs text-muted-foreground">{m.category} · {m.duration_min ?? "?"} min</p>
                  <div className="flex justify-between text-sm">
                    <span>Inscrits: <b>{m.enrolled}</b></span>
                    <span>Terminés: <b>{m.completed}</b></span>
                  </div>
                </Card>
              ))}
              {(trainings.data ?? []).length === 0 && (
                <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Aucun module.</p>
              )}
            </div>
          </SectionCard>
        </TabsContent>

        {/* --- Focal points --- */}
        <TabsContent value="focal">
          <SectionCard
            title={`Points focaux (${focals.data?.length ?? 0})`}
            onExport={() => toCsv(focals.data ?? [], "points-focaux.csv")}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Région</th>
                    <th className="py-2 pr-3 hidden sm:table-cell">Pays</th>
                    <th className="py-2 pr-3">Téléphone</th>
                    <th className="py-2 pr-3 hidden md:table-cell">Producteurs</th>
                    <th className="py-2 pr-3">Actif</th>
                  </tr>
                </thead>
                <tbody>
                  {(focals.data ?? []).map((f: any) => (
                    <tr key={f.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{f.region}</td>
                      <td className="py-2 pr-3 hidden sm:table-cell">{f.country ?? "—"}</td>
                      <td className="py-2 pr-3">{f.phone ?? "—"}</td>
                      <td className="py-2 pr-3 hidden md:table-cell">{f.assigned_producers ?? 0}</td>
                      <td className="py-2 pr-3">
                        <Badge variant={f.active ? "default" : "outline"}>{f.active ? "Oui" : "Non"}</Badge>
                      </td>
                    </tr>
                  ))}
                  {(focals.data ?? []).length === 0 && (
                    <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">Aucun point focal.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Kpi({ icon: Icon, label, value }: { icon: any; label: string; value: string | number }) {
  return (
    <Card className="p-3 sm:p-4">
      <div className="mb-1 flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4 shrink-0" />
        <p className="truncate text-xs uppercase">{label}</p>
      </div>
      <p className="font-display text-xl font-bold sm:text-2xl">{value}</p>
    </Card>
  );
}

function SectionCard({
  title, onExport, children,
}: { title: string; onExport: () => void; children: React.ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:justify-between">
        <h2 className="min-w-0 truncate font-display text-base font-bold sm:text-lg">{title}</h2>
        <Button size="sm" variant="outline" onClick={onExport} className="shrink-0">
          <Download className="mr-1 h-4 w-4" />CSV
        </Button>
      </div>
      {children}
    </Card>
  );
}
