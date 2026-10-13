import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const searchSchema = z.object({ order: z.string().optional() });

export const Route = createFileRoute("/track")({
  staticData: { sitemap: true },
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Suivre une commande — AgroConnect" },
      { name: "description", content: "Suivez votre commande AgroConnect en direct grâce à son identifiant." },
    ],
  }),
  component: TrackPage,
});

function TrackPage() {
  const nav = useNavigate();
  const { order: orderParam } = Route.useSearch();
  const [id, setId] = useState(orderParam ?? "");
  const [loading, setLoading] = useState(false);

  // Auto-redirect when landing from a QR scan
  useEffect(() => {
    if (!orderParam) return;
    (async () => {
      const { data } = await supabase.from("orders").select("id").eq("id", orderParam).maybeSingle();
      if (data) nav({ to: "/orders/$id", params: { id: data.id }, replace: true });
    })();
  }, [orderParam, nav]);

  const go = async () => {
    const clean = id.trim();
    if (clean.length < 6) return toast.error("Identifiant trop court");
    setLoading(true);
    const { data, error } = await supabase.from("orders").select("id").eq("id", clean).maybeSingle();
    setLoading(false);
    if (error || !data) return toast.error("Commande introuvable");
    nav({ to: "/orders/$id", params: { id: data.id } });
  };

  return (
    <div className="container-app py-12">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary">
            <MapPin className="h-7 w-7" />
          </div>
          <h1 className="font-display text-3xl font-bold">Suivre ma commande</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Saisissez l'identifiant de votre commande pour voir son statut et la position du livreur en direct.
          </p>
        </div>

        <Card className="p-6">
          <Label htmlFor="oid">Identifiant de commande</Label>
          <Input
            id="oid"
            className="mt-2 font-mono"
            placeholder="ex : 3f2a1b4c-…"
            value={id}
            onChange={(e) => setId(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && go()}
          />
          <Button className="mt-4 w-full" onClick={go} disabled={loading}>
            <Search className="mr-2 h-4 w-4" />
            {loading ? "Recherche…" : "Suivre la commande"}
          </Button>
          <p className="mt-3 text-xs text-muted-foreground">
            Astuce : vous trouvez l'identifiant complet dans la page « Mes commandes » ou dans l'email de confirmation.
          </p>
        </Card>
      </div>
    </div>
  );
}
