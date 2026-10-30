import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { B2BContractForm } from "@/components/b2b-contract-form";

export const Route = createFileRoute("/agenda")({
  head: () => ({
    meta: [
      { title: "Contrats B2B : ravitaillement et approvisionnement — AgroConnect" },
      { name: "description", content: "Entreprises, hôtels, industries : signez un contrat de ravitaillement ou d'approvisionnement agricole avec AgroConnect au Cameroun et en zone CEMAC." },
      { property: "og:title", content: "Contrats B2B — AgroConnect" },
      { property: "og:description", content: "Ravitaillement régulier, approvisionnement en gros et contrats de production avec AgroConnect." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  staticData: { sitemap: true },
  component: Agenda,
});

function Agenda() {
  const { data = [], isLoading } = useQuery({
    queryKey: ["b2b_events"],
    queryFn: async () => (await supabase.from("b2b_events").select("*").neq("status", "draft").order("starts_at", { ascending: true }).limit(100)).data ?? [],
  });
  const now = Date.now();
  const upcoming = data.filter((e) => new Date(e.ends_at ?? e.starts_at).getTime() >= now);
  const past = data.filter((e) => new Date(e.ends_at ?? e.starts_at).getTime() < now).reverse();
  const Item = ({ e }: { e: (typeof data)[number] }) => {
    const d = new Date(e.starts_at);
    return (
      <Card className={`p-4 flex gap-4 ${e.status === "cancelled" ? "opacity-60" : ""}`}>
        <div className="shrink-0 w-16 rounded-lg bg-primary text-primary-foreground text-center py-2">
          <p className="text-2xl font-bold leading-none">{d.getDate()}</p>
          <p className="text-xs uppercase">{d.toLocaleDateString("fr-FR", { month: "short" })}</p>
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold uppercase text-primary">{e.event_type}{e.status === "cancelled" && " · Annulé"}</p>
          <h2 className="font-display font-bold">{e.title}</h2>
          <p className="text-sm text-muted-foreground">🕒 {d.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })}{e.location && ` · 📍 ${e.location}`}{e.region && ` (${e.region})`}</p>
          {e.organizer && <p className="text-sm">Organisateur : {e.organizer}</p>}
          {e.description && <p className="text-sm whitespace-pre-line">{e.description}</p>}
          {e.link && <a href={e.link} target="_blank" rel="noopener noreferrer" className="text-sm text-primary font-medium">S'inscrire / En savoir plus →</a>}
        </div>
      </Card>
    );
  };
  return (
    <main className="mx-auto max-w-3xl p-4 pb-28 space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase text-primary">AgroConnect</p>
        <h1 className="font-display text-2xl font-bold">Contrats B2B</h1>
        <p className="text-sm text-muted-foreground">Hôtels, supermarchés, industries, cantines, exportateurs : confiez à AgroConnect votre ravitaillement et votre approvisionnement. Nous mobilisons nos producteurs et coopératives, et vous proposons un contrat (volumes, prix, calendrier de livraison).</p>
      </header>
      <B2BContractForm />
      <h2 className="font-display text-lg font-bold pt-4">Agenda des rencontres B2B</h2>
      {isLoading ? <p className="text-muted-foreground">Chargement…</p> : upcoming.length === 0 ? <Card className="p-8 text-center text-muted-foreground">Aucun événement à venir pour le moment.</Card> : upcoming.map((e) => <Item key={e.id} e={e} />)}
      {past.length > 0 && <><h2 className="font-display text-lg font-bold pt-4">Événements passés</h2>{past.slice(0, 10).map((e) => <Item key={e.id} e={e} />)}</>}
    </main>
  );
}
