import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { CATEGORIES, fcfa } from "@/lib/format";
import { FileText, MapPin, CalendarDays } from "lucide-react";
import { toast } from "sonner";

const TITLE = "Demandes de devis (RFQ) — AgroConnect";
const DESC = "Publiez votre besoin en produits agricoles et recevez des offres des producteurs et coopératives du Cameroun.";

export const Route = createFileRoute("/rfq")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: TITLE }, { name: "description", content: DESC },
      { property: "og:title", content: TITLE }, { property: "og:description", content: DESC },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RfqPage,
});

type Rfq = {
  id: string; buyer_id: string; title: string; category: string | null; quantity: number; unit: string;
  target_price_cfa: number | null; region: string | null; deadline: string | null; details: string | null; status: string; created_at: string;
};
type Quote = { id: string; rfq_id: string; seller_id: string; price_cfa: number; message: string | null; created_at: string };

const empty = { title: "", category: "", quantity: 100, unit: "kg", target_price_cfa: "", region: "", deadline: "", details: "" };

function RfqPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState(false);

  const { data: rfqs = [] } = useQuery({
    queryKey: ["rfqs", user?.id],
    queryFn: async () => ((await supabase.from("rfqs").select("*").order("created_at", { ascending: false }).limit(100)).data ?? []) as Rfq[],
  });
  const { data: quotes = [] } = useQuery({
    queryKey: ["rfq-quotes", user?.id],
    enabled: !!user,
    queryFn: async () => ((await supabase.from("rfq_quotes").select("*")).data ?? []) as Quote[],
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["rfqs"] }); qc.invalidateQueries({ queryKey: ["rfq-quotes"] }); };

  const submit = async () => {
    if (!user) return toast.info("Connectez-vous pour publier une demande");
    if (!form.title.trim() || form.quantity <= 0) return toast.error("Indiquez le produit et la quantité");
    const { error } = await supabase.from("rfqs").insert({
      buyer_id: user.id, title: form.title.trim(), category: form.category || null, quantity: form.quantity, unit: form.unit || "kg",
      target_price_cfa: form.target_price_cfa ? Number(form.target_price_cfa) : null, region: form.region || null,
      deadline: form.deadline || null, details: form.details || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Demande publiée : les vendeurs peuvent vous faire une offre");
    setForm(empty); setOpen(false); refresh();
  };

  const mine = rfqs.filter((r) => r.buyer_id === user?.id);
  const others = rfqs.filter((r) => r.status === "open" && r.buyer_id !== user?.id);

  return (
    <div className="container-app py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-black md:text-3xl"><FileText className="h-7 w-7 text-gold" />Demandes de devis</h1>
          <p className="text-sm text-muted-foreground">Acheteurs : décrivez votre besoin. Vendeurs : proposez votre meilleur prix.</p>
        </div>
        {user ? <Button onClick={() => setOpen((v) => !v)}>{open ? "Fermer" : "+ Publier une demande"}</Button>
          : <Button asChild><Link to="/auth">Se connecter pour publier</Link></Button>}
      </div>

      {open && (
        <Card className="mt-4 grid gap-3 p-4 sm:grid-cols-2">
          <Input placeholder="Produit recherché (ex. Maïs jaune sec)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="sm:col-span-2" />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="h-10 rounded-md border border-input bg-background px-3 text-sm" aria-label="Catégorie">
            <option value="">Catégorie</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="flex gap-2">
            <Input type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: +e.target.value })} aria-label="Quantité" />
            <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="w-24" aria-label="Unité" />
          </div>
          <Input type="number" placeholder="Prix cible par unité (FCFA, optionnel)" value={form.target_price_cfa} onChange={(e) => setForm({ ...form, target_price_cfa: e.target.value })} />
          <Input placeholder="Région de livraison" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
          <label className="text-xs text-muted-foreground sm:col-span-2">Date limite
            <Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
          </label>
          <Textarea placeholder="Détails : qualité, conditionnement, livraison…" value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} className="sm:col-span-2" />
          <Button onClick={submit} className="sm:col-span-2">Publier la demande</Button>
        </Card>
      )}

      {mine.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 font-display text-lg font-bold">Mes demandes</h2>
          <div className="space-y-3">
            {mine.map((r) => (
              <RfqCard key={r.id} r={r}>
                <div className="mt-3 border-t pt-2">
                  <p className="text-xs font-semibold">Offres reçues ({quotes.filter((q) => q.rfq_id === r.id).length})</p>
                  {quotes.filter((q) => q.rfq_id === r.id).sort((a, b) => a.price_cfa - b.price_cfa).map((q) => (
                    <div key={q.id} className="mt-1.5 flex items-start justify-between gap-2 rounded-lg bg-muted/50 p-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-bold text-primary">{fcfa(q.price_cfa)} / {r.unit}</p>
                        {q.message && <p className="text-xs text-muted-foreground">{q.message}</p>}
                      </div>
                      <Link to="/boutique/$sellerId" params={{ sellerId: q.seller_id }} className="shrink-0 text-xs text-primary underline">Voir la boutique</Link>
                    </div>
                  ))}
                  <Button size="sm" variant="outline" className="mt-2" onClick={async () => {
                    await supabase.from("rfqs").update({ status: r.status === "open" ? "closed" : "open" }).eq("id", r.id); refresh();
                  }}>{r.status === "open" ? "Clôturer" : "Rouvrir"}</Button>
                </div>
              </RfqCard>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 font-display text-lg font-bold">Demandes ouvertes ({others.length})</h2>
        {others.length === 0 ? <Card className="p-8 text-center text-sm text-muted-foreground">Aucune demande ouverte pour le moment.</Card> : (
          <div className="grid gap-3 md:grid-cols-2">
            {others.map((r) => (
              <RfqCard key={r.id} r={r}>
                {user && <QuoteForm r={r} existing={quotes.find((q) => q.rfq_id === r.id && q.seller_id === user.id)} sellerId={user.id} onDone={refresh} />}
              </RfqCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function RfqCard({ r, children }: { r: Rfq; children?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display text-base font-bold">{r.title}</h3>
        <Badge variant={r.status === "open" ? "default" : "secondary"}>{r.status === "open" ? "Ouverte" : "Clôturée"}</Badge>
      </div>
      <p className="mt-1 text-sm"><b>{r.quantity} {r.unit}</b>{r.target_price_cfa ? ` · prix cible ${fcfa(r.target_price_cfa)}/${r.unit}` : ""}</p>
      <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
        {r.category && <span>{r.category}</span>}
        {r.region && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{r.region}</span>}
        {r.deadline && <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />avant le {new Date(r.deadline).toLocaleDateString("fr-FR")}</span>}
      </div>
      {r.details && <p className="mt-2 text-sm text-foreground/80">{r.details}</p>}
      {children}
    </Card>
  );
}

function QuoteForm({ r, existing, sellerId, onDone }: { r: Rfq; existing?: Quote; sellerId: string; onDone: () => void }) {
  const [price, setPrice] = useState(existing?.price_cfa?.toString() ?? "");
  const [msg, setMsg] = useState(existing?.message ?? "");
  const send = async () => {
    if (!Number(price)) return toast.error("Indiquez un prix");
    const { error } = await supabase.from("rfq_quotes").upsert(
      { rfq_id: r.id, seller_id: sellerId, price_cfa: Number(price), message: msg || null },
      { onConflict: "rfq_id,seller_id" },
    );
    if (error) return toast.error(error.message);
    toast.success("Offre envoyée à l'acheteur"); onDone();
  };
  return (
    <div className="mt-3 space-y-2 border-t pt-2">
      <div className="flex gap-2">
        <Input type="number" placeholder={`Votre prix / ${r.unit} (FCFA)`} value={price} onChange={(e) => setPrice(e.target.value)} />
        <Button onClick={send}>{existing ? "Modifier" : "Proposer"}</Button>
      </div>
      <Input placeholder="Message (délai, qualité…)" value={msg} onChange={(e) => setMsg(e.target.value)} />
    </div>
  );
}
