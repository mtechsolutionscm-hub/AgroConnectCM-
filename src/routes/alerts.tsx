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

function PublicAlerts() {
  const { data: alerts = [] } = useQuery({
    queryKey: ["alerts"],
    queryFn: async () => {
      const { data } = await supabase.from("climate_alerts").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  if (alerts.length === 0) return <p className="text-muted-foreground">Aucune alerte pour le moment.</p>;

  return (
    <ul className="grid gap-3">
      {(alerts as { id: string; region: string; title: string; message: string; severity: string; created_at: string }[]).map((a) => (
        <li key={a.id}>
          <Card className="p-4">
            <div className="flex items-start gap-3">
              {a.severity === "critical"
                ? <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-destructive" />
                : <CloudRain className="mt-1 h-5 w-5 shrink-0 text-primary" />}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold sm:text-lg">{a.title}</h2>
                  <Badge variant={a.severity === "critical" ? "destructive" : "outline"}>{a.severity}</Badge>
                  <Badge variant="secondary">{a.region}</Badge>
                </div>
                <p className="mt-1 whitespace-pre-line text-sm">{a.message}</p>
                <p className="mt-2 text-xs text-muted-foreground">{dateShort(a.created_at)}</p>
              </div>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
