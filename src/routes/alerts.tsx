import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CloudRain, ShieldCheck } from "lucide-react";
import { dateShort } from "@/lib/format";
import { AdminAlerts } from "@/components/admin-climate-cms";

export const Route = createFileRoute("/alerts")({
  head: () => ({
    meta: [
      { title: "Alertes climatiques — AgroConnect" },
      { name: "description", content: "Alertes météo régionales et conseils techniques pour les producteurs camerounais." },
      { property: "og:title", content: "Alertes climatiques — AgroConnect" },
      { property: "og:description", content: "Alertes météo régionales et conseils techniques pour les producteurs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AlertsPage,
});

function AlertsPage() {
  const { roles } = useAuth();
  const isAdmin = roles.includes("admin");

  return (
    <div className="container-app py-6 sm:py-10">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">Alertes climatiques</h1>
        <p className="text-sm text-muted-foreground sm:text-base">Informations météo et conseils techniques.</p>
      </div>

      {isAdmin ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center gap-2 border-primary/30 bg-primary/5 p-4 text-sm">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span className="font-medium">Gestion réservée aux administrateurs</span>
            <span className="text-muted-foreground">— créer, modifier, geler, importer et exporter les alertes.</span>
          </Card>
          <AdminAlerts />
        </div>
      ) : (
        <PublicAlerts />
      )}
    </div>
  );
}

type Alert = { id: string; region: string; title: string; message: string; severity: string; created_at: string; starts_at?: string | null; ends_at?: string | null };

const isOnacc = (a: Alert) => /onacc|observatoire national sur les changements climatiques/i.test(`${a.title} ${a.message}`);

const SEV: Record<string, { label: string; cls: string }> = {
  critical: { label: "Risque élevé", cls: "border-l-destructive" },
  warning: { label: "Vigilance", cls: "border-l-accent" },
  info: { label: "Information", cls: "border-l-primary" },
};

const WHY = [
  { t: "Semer au bon moment", d: "Les prévisions décadaires de l'ONACC indiquent le début réel des pluies : semer trop tôt ou trop tard peut faire perdre une grande partie de la récolte." },
  { t: "Protéger les cultures", d: "Fortes pluies, sécheresses ou vents violents annoncés permettent de prévoir drainage, irrigation, paillage ou récolte anticipée." },
  { t: "Protéger le bétail et les stocks", d: "Les alertes chaleur et inondation aident à mettre les animaux, semences et récoltes à l'abri." },
  { t: "Mieux vendre", d: "Anticiper une mauvaise saison aide à stocker, transformer ou vendre au meilleur moment sur le marché." },
];

const REFS = [
  { t: "ONACC — Bulletins climatiques décadaires et saisonniers", u: "https://onacc.cm" },
  { t: "ONACC — Alertes et prévisions agro-climatiques par zone agro-écologique", u: "https://onacc.cm" },
  { t: "Direction de la Météorologie Nationale (Cameroun)", u: "https://www.meteo-cameroun.cm" },
];

function PublicAlerts() {
  const { data: alerts = [] } = useQuery({
    queryKey: ["alerts"],
    queryFn: async () => {
      const { data } = await supabase.from("climate_alerts").select("*").order("created_at", { ascending: false });
      return (data ?? []) as Alert[];
    },
  });
  const list = alerts as Alert[];
  const critical = list.filter((a) => a.severity === "critical").length;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-4"><p className="text-2xl font-bold">{list.length}</p><p className="text-xs text-muted-foreground">Alertes publiées</p></Card>
        <Card className="p-4"><p className="text-2xl font-bold text-destructive">{critical}</p><p className="text-xs text-muted-foreground">Risques élevés</p></Card>
        <Card className="p-4"><p className="text-2xl font-bold text-primary">{list.filter(isOnacc).length}</p><p className="text-xs text-muted-foreground">Source ONACC</p></Card>
      </div>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Alertes en cours</h2>
        {list.length === 0 ? (
          <p className="text-muted-foreground">Aucune alerte pour le moment.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {list.map((a) => {
              const s = SEV[a.severity] ?? SEV.info;
              const onacc = isOnacc(a);
              return (
                <li key={a.id}>
                  <Card className={`h-full border-l-4 p-4 ${s.cls}`}>
                    <div className="flex items-start gap-3">
                      {a.severity === "critical"
                        ? <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-destructive" />
                        : <CloudRain className="mt-1 h-5 w-5 shrink-0 text-primary" />}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={a.severity === "critical" ? "destructive" : "outline"}>{s.label}</Badge>
                          <Badge variant="secondary">{a.region}</Badge>
                          {onacc
                            ? <Badge className="gap-1"><ShieldCheck className="h-3 w-3" />Source officielle ONACC</Badge>
                            : <Badge variant="outline" className="text-muted-foreground">Source non vérifiée</Badge>}
                        </div>
                        <h3 className="mt-2 font-display text-base font-bold">{a.title}</h3>
                        <p className="mt-1 whitespace-pre-line text-sm">{a.message}</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Publié le {dateShort(a.created_at)}
                          {a.ends_at ? ` · valable jusqu'au ${dateShort(a.ends_at)}` : ""}
                          {onacc ? " · Réf. : bulletin ONACC (onacc.cm)" : ""}
                        </p>
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Pourquoi suivre les alertes climatiques de l'ONACC ?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {WHY.map((w) => (
            <Card key={w.t} className="p-4">
              <p className="font-semibold">{w.t}</p>
              <p className="mt-1 text-sm text-muted-foreground">{w.d}</p>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Références et publications</h2>
        <Card className="p-4">
          <ul className="space-y-2 text-sm">
            {REFS.map((r) => (
              <li key={r.t} className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <a href={r.u} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-primary">{r.t}</a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Les alertes marquées « Source officielle ONACC » reprennent les bulletins de l'Observatoire National sur les Changements Climatiques. Les autres sont signalées « Source non vérifiée ».
          </p>
        </Card>
      </section>
    </div>
  );
}
