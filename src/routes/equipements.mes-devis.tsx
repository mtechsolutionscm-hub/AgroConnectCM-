import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fcfa, dateShort } from "@/lib/format";
import { QUOTE_STATUS } from "@/lib/equipment";
import { Grid } from "./equipements.index";

export const Route = createFileRoute("/equipements/mes-devis")({
  staticData: { sitemap: false }, component: Mine });
const sb = supabase as any;

function Mine() {
  const { user } = useAuth();
  const { data: quotes = [] } = useQuery({
    queryKey: ["my-quotes", user?.id], enabled: !!user,
    queryFn: async () => (await sb.from("equipment_quote_requests").select("*").eq("user_id", user!.id).order("created_at", { ascending: false })).data ?? [],
  });
  const { data: favs = [] } = useQuery({
    queryKey: ["equip-fav", "list", user?.id], enabled: !!user,
    queryFn: async () => ((await sb.from("equipment_favorites").select("equipment(*)").eq("user_id", user!.id)).data ?? []).map((r: any) => r.equipment).filter(Boolean),
  });
  if (!user) return <p className="py-10 text-center">Connectez-vous pour voir vos devis. <Link to="/auth" className="text-primary underline">Connexion</Link></p>;
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 font-display text-xl font-bold">Mes demandes de devis</h2>
        {quotes.length === 0 ? <p className="text-muted-foreground">Aucune demande pour l'instant.</p> : (
          <div className="space-y-3">{quotes.map((q: any) => (
            <Card key={q.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{q.equipment_name}</span>
                <span className="text-sm text-muted-foreground">× {q.quantity} · {q.region}{q.city ? `, ${q.city}` : ""} · {dateShort(q.created_at)}</span>
                <Badge className="ml-auto">{QUOTE_STATUS[q.status] ?? q.status}</Badge>
              </div>
              {q.quoted_price_cfa && <p className="mt-2 font-bold text-primary">Devis : {fcfa(q.quoted_price_cfa)}</p>}
              {q.admin_response && <p className="mt-1 whitespace-pre-line text-sm">{q.admin_response}</p>}
            </Card>))}</div>
        )}
      </section>
      <section>
        <h2 className="mb-3 font-display text-xl font-bold">Mes favoris</h2>
        {favs.length === 0 ? <p className="text-muted-foreground">Aucun favori.</p> : <Grid items={favs} />}
      </section>
    </div>
  );
}
