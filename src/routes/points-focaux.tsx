import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin, Phone, MessageCircle, Search, Users } from "lucide-react";

export const Route = createFileRoute("/points-focaux")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Points focaux — AgroConnect" },
      { name: "description", content: "Contactez les relais terrain AgroConnect par région : téléphone direct, WhatsApp et coopérative de rattachement." },
      { property: "og:title", content: "Points focaux — AgroConnect" },
      { property: "og:description", content: "Répertoire public des points focaux AgroConnect au Cameroun et dans la sous-région." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PublicFocalPointsPage,
});

type Row = {
  id: string;
  full_name: string;
  region: string;
  country: string | null;
  phone: string | null;
  assigned_producers: number;
  cooperative_name: string | null;
};

const REGIONS = ["Adamaoua", "Nord", "Extrême-Nord", "Centre", "Littoral", "Ouest", "Sud-Ouest", "Nord-Ouest", "Est", "Sud"];

function waLink(phone: string) {
  const digits = phone.replace(/[^\d]/g, "");
  return `https://wa.me/${digits}`;
}

function PublicFocalPointsPage() {
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("all");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["public-focal-points"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_focal_points_public" as any);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (region !== "all" && r.region !== region) return false;
      if (n) {
        const hay = `${r.full_name} ${r.region} ${r.country ?? ""} ${r.cooperative_name ?? ""}`.toLowerCase();
        if (!hay.includes(n)) return false;
      }
      return true;
    });
  }, [rows, q, region]);

  return (
    <div className="container-app py-8">
      <header className="mb-6">
        <h1 className="font-display text-3xl font-black lg:text-4xl">Points focaux</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          Relais AgroConnect sur le terrain. Trouvez et contactez directement le point focal de votre région pour tout appui logistique, formation ou mise en marché.
        </p>
      </header>

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-md border px-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Nom, coopérative, pays…" value={q} onChange={(e) => setQ(e.target.value)}
              className="border-0 shadow-none focus-visible:ring-0" />
          </div>
          <Select value={region} onValueChange={setRegion}>
            <SelectTrigger><SelectValue placeholder="Région" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes les régions</SelectItem>
              {REGIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {isLoading ? (
        <Card className="h-40 animate-pulse bg-muted/40" />
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">Aucun point focal disponible pour ces critères.</Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => (
            <li key={r.id}>
              <Card className="flex h-full flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-bold">{r.full_name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" />{r.region}{r.country ? ` · ${r.country}` : ""}
                    </p>
                  </div>
                  <Badge variant="secondary" className="whitespace-nowrap">
                    <Users className="mr-1 h-3 w-3" />{r.assigned_producers}
                  </Badge>
                </div>
                {r.cooperative_name && (
                  <p className="text-sm text-muted-foreground">Coopérative : <span className="font-medium text-foreground">{r.cooperative_name}</span></p>
                )}
                <div className="mt-auto flex flex-wrap gap-2">
                  {r.phone ? (
                    <>
                      <Button asChild size="sm" variant="outline">
                        <a href={`tel:${r.phone}`}><Phone className="mr-1 h-4 w-4" />Appeler</a>
                      </Button>
                      <Button asChild size="sm">
                        <a href={waLink(r.phone)} target="_blank" rel="noreferrer">
                          <MessageCircle className="mr-1 h-4 w-4" />WhatsApp
                        </a>
                      </Button>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">Contact non renseigné</span>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
