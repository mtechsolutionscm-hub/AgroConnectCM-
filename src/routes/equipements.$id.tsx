import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { EcoImage } from "@/components/eco-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { fcfa } from "@/lib/format";
import { AVAILABILITY, catLabel, EQUIP_CATEGORIES } from "@/lib/equipment";

export const Route = createFileRoute("/equipements/$id")({
  staticData: { sitemap: false }, component: Detail });

const REGIONS = ["Adamaoua", "Centre", "Est", "Extrême-Nord", "Littoral", "Nord", "Nord-Ouest", "Ouest", "Sud", "Sud-Ouest"];
const sb = supabase as any;

function Detail() {
  const { id } = Route.useParams();
  const { user, profile } = useAuth() as any;
  const nav = useNavigate();
  const qc = useQueryClient();
  const [img, setImg] = useState(0);
  const [showQuote, setShowQuote] = useState(false);

  const { data: e, isLoading } = useQuery({
    queryKey: ["equipment", id],
    queryFn: async () => (await sb.from("equipment").select("*, equipment_suppliers(*)").eq("id", id).maybeSingle()).data,
  });
  const { data: fav } = useQuery({
    queryKey: ["equip-fav", id, user?.id], enabled: !!user,
    queryFn: async () => !!(await sb.from("equipment_favorites").select("equipment_id").eq("user_id", user.id).eq("equipment_id", id).maybeSingle()).data,
  });

  const toggleFav = async () => {
    if (!user) { toast.info("Connectez-vous pour ajouter aux favoris"); return nav({ to: "/auth" }); }
    const r = fav ? await sb.from("equipment_favorites").delete().eq("user_id", user.id).eq("equipment_id", id)
      : await sb.from("equipment_favorites").insert({ user_id: user.id, equipment_id: id });
    if (r.error) return toast.error(r.error.message);
    qc.invalidateQueries({ queryKey: ["equip-fav"] });
    toast.success(fav ? "Retiré des favoris" : "Ajouté aux favoris");
  };

  if (isLoading) return <p className="py-16 text-center text-muted-foreground">Chargement…</p>;
  if (!e) return <p className="py-16 text-center">Équipement introuvable. <Link to="/equipements" className="text-primary underline">Retour</Link></p>;
  const s = e.equipment_suppliers;
  const images: string[] = e.images ?? [];

  const rows: [string, any][] = [
    ["Nom générique", e.generic_name], ["Filière", e.filiere || catLabel(e.category)], ["Catégorie", catLabel(e.category)],
    ["Utilisation", e.usage], ["Produits concernés", e.products?.join(", ")], ["Capacité", e.capacity], ["Puissance", e.power],
    ["Alimentation", e.power_source], ["Voltage", e.voltage], ["Dimensions", e.dimensions], ["Poids", e.weight],
    ["Disponibilité", e.status === "indisponible" ? "Indisponible" : (AVAILABILITY[e.availability] ?? e.availability)],
    ["Délai estimatif", e.lead_time], ["Origine", e.origin], ["Garantie", e.warranty || s?.warranty],
    ["Pièces de rechange", e.spare_parts || s?.spare_parts], ["Livraison", e.delivery_info],
  ];

  return (
    <div>
      <Link to="/equipements" className="text-sm text-muted-foreground hover:text-primary">← Retour au catalogue</Link>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <div>
          <div className="flex aspect-square items-center justify-center rounded-lg border bg-muted">
            {images[img] ? <EcoImage icon="⚙️" src={images[img]} alt={e.name} className="h-full w-full object-contain p-4" /> : <span className="text-7xl opacity-30">⚙️</span>}
          </div>
          {images.length > 1 && <div className="mt-2 flex gap-2">{images.map((u, i) => (
            <button key={u} onClick={() => setImg(i)} className={`h-16 w-16 rounded border ${i === img ? "border-primary" : ""}`}>
              <EcoImage icon="" src={u} alt="" className="h-full w-full object-contain" /></button>))}</div>}
        </div>
        <div>
          <Badge variant="outline" className="border-primary/30 text-primary">{catLabel(e.category)}</Badge>
          <h1 className="mt-2 font-display text-3xl font-black">{e.name}</h1>
          <p className="mt-3 font-display text-2xl font-bold text-primary">{e.price_cfa ? `${fcfa(e.price_cfa)} — prix indicatif` : "Prix sur devis"}</p>
          <p className="mt-3 whitespace-pre-line text-foreground/80">{e.description || "Description à compléter."}</p>
          <p className="mt-2 text-xs text-muted-foreground">Le modèle, la capacité, la puissance, le voltage, la garantie et le prix sont à confirmer avec le fournisseur.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="lg" onClick={() => { if (!user) { toast.info("Connectez-vous pour demander un devis"); return nav({ to: "/auth" }); } setShowQuote(true); }}>Demander un devis</Button>
            <Button size="lg" variant="outline" disabled title="Bientôt disponible">Commander (bientôt)</Button>
            <Button size="lg" variant="outline" onClick={toggleFav}>{fav ? "♥ Favori" : "♡ Ajouter aux favoris"}</Button>
          </div>
          <Card className="mt-6 divide-y text-sm">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex gap-3 px-4 py-2"><span className="w-40 shrink-0 text-muted-foreground">{k}</span><span>{v}</span></div>
            ))}
          </Card>
          {s && (
            <Card className="mt-4 p-4 text-sm">
              <p className="font-semibold">Fournisseur : {s.name}</p>
              <p className="text-muted-foreground">{[s.city, s.country].filter(Boolean).join(", ")}{s.lead_time ? ` · Délai : ${s.lead_time}` : ""}</p>
              {s.sale_conditions && <p className="mt-1">{s.sale_conditions}</p>}
              <p className="mt-1 text-xs text-muted-foreground">Le contact passe par AgroConnect via la demande de devis.</p>
            </Card>
          )}
        </div>
      </div>
      {showQuote && <QuoteForm equip={e} user={user} profile={profile} onClose={() => setShowQuote(false)} />}
    </div>
  );
}

function QuoteForm({ equip, user, profile, onClose }: any) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    org_name: "", contact_name: profile?.full_name ?? "", contact_phone: profile?.phone ?? "", contact_email: user?.email ?? "",
    quantity: "1", filiere: catLabel(equip.category), capacity: "", region: profile?.region ?? "", city: "", budget_cfa: "",
    needs_installation: false, needs_training: false, needs_delivery: true, notes: "",
  });
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!f.contact_name.trim() || !f.contact_phone.trim() || !f.region) return toast.error("Nom, téléphone et région sont obligatoires");
    setBusy(true);
    const { error } = await sb.from("equipment_quote_requests").insert({
      user_id: user.id, equipment_id: equip.id, equipment_name: equip.name,
      org_name: f.org_name || null, contact_name: f.contact_name.trim(), contact_phone: f.contact_phone.trim(), contact_email: f.contact_email || null,
      quantity: Math.max(1, parseInt(f.quantity) || 1), filiere: f.filiere || null, capacity: f.capacity || null,
      region: f.region, city: f.city || null, budget_cfa: f.budget_cfa ? parseInt(f.budget_cfa) : null,
      needs_installation: f.needs_installation, needs_training: f.needs_training, needs_delivery: f.needs_delivery, notes: f.notes || null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["my-quotes"] });
    toast.success("Demande envoyée. Suivez-la dans « Mes devis ».");
    onClose();
  };
  const L = ({ t, children }: any) => <label className="block text-sm"><span className="mb-1 block font-medium">{t}</span>{children}</label>;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4" onClick={onClose}>
      <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-xl font-bold">Demander un devis — {equip.name}</h2>
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <L t="Coopérative / organisation"><Input value={f.org_name} onChange={(e) => set("org_name", e.target.value)} /></L>
          <L t="Nom du demandeur *"><Input value={f.contact_name} onChange={(e) => set("contact_name", e.target.value)} /></L>
          <L t="Téléphone *"><Input value={f.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} /></L>
          <L t="E-mail"><Input type="email" value={f.contact_email} onChange={(e) => set("contact_email", e.target.value)} /></L>
          <L t="Quantité souhaitée"><Input type="number" min={1} value={f.quantity} onChange={(e) => set("quantity", e.target.value)} /></L>
          <L t="Filière / activité">
            <Input list="filieres" value={f.filiere} onChange={(e) => set("filiere", e.target.value)} />
            <datalist id="filieres">{EQUIP_CATEGORIES.map((c) => <option key={c.id} value={c.label} />)}</datalist>
          </L>
          <L t="Capacité recherchée (si connue)"><Input value={f.capacity} onChange={(e) => set("capacity", e.target.value)} placeholder="ex. 500 kg/h" /></L>
          <L t="Budget indicatif (FCFA)"><Input type="number" value={f.budget_cfa} onChange={(e) => set("budget_cfa", e.target.value)} /></L>
          <L t="Région de destination *">
            <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={f.region} onChange={(e) => set("region", e.target.value)}>
              <option value="">Choisir…</option>{REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </L>
          <L t="Ville"><Input value={f.city} onChange={(e) => set("city", e.target.value)} /></L>
          <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
            {([["needs_installation", "Besoin d'installation"], ["needs_training", "Besoin de formation"], ["needs_delivery", "Besoin de livraison"]] as const).map(([k, t]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={(f as any)[k]} onChange={(e) => set(k, e.target.checked)} />{t}</label>
            ))}
          </div>
          <div className="sm:col-span-2"><L t="Observations / précisions"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></L></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={busy}>{busy ? "Envoi…" : "Envoyer la demande"}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
