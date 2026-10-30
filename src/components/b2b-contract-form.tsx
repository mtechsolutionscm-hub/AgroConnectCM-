import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { B2B_FREQUENCIES, B2B_REQUEST_TYPES, B2B_SECTORS } from "@/lib/b2b";

const blank = { company: "", contact_name: "", phone: "", email: "", sector: B2B_SECTORS[0], request_type: B2B_REQUEST_TYPES[0], products: "", volume: "", frequency: B2B_FREQUENCIES[2], delivery_region: "", start_date: "", duration: "", budget: "", message: "" };
const sel = "h-10 w-full rounded-md border bg-background px-3 text-sm";

export function B2BContractForm() {
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const b = (k: keyof typeof blank) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.company.trim().length < 2 || f.contact_name.trim().length < 2 || f.phone.trim().length < 6 || f.products.trim().length < 2)
      return toast.error("Entreprise, contact, téléphone et produits sont obligatoires");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const clean = (v: string) => v.trim() || null;
    const { error } = await supabase.from("b2b_requests").insert({
      company: f.company.trim(), contact_name: f.contact_name.trim(), phone: f.phone.trim(), email: clean(f.email),
      sector: f.sector, request_type: f.request_type, products: f.products.trim(), volume: clean(f.volume), frequency: f.frequency,
      delivery_region: clean(f.delivery_region), start_date: f.start_date || null, duration: clean(f.duration), budget: clean(f.budget),
      message: clean(f.message), user_id: u.user?.id ?? null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setSent(true); setF(blank);
  }

  if (sent) return (
    <Card className="p-6 text-center space-y-2">
      <p className="text-3xl">🤝</p>
      <p className="font-display font-bold">Demande de contrat reçue</p>
      <p className="text-sm text-muted-foreground">L'équipe AgroConnect vous contacte sous 48 h pour préparer votre proposition de contrat.</p>
      <Button variant="outline" onClick={() => setSent(false)}>Nouvelle demande</Button>
    </Card>
  );

  return (
    <Card className="p-4 space-y-3">
      <p className="font-display font-bold">📝 Demander un contrat d'approvisionnement</p>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <div><Label>Type de contrat *</Label><select className={sel} {...b("request_type")}>{B2B_REQUEST_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><Label>Secteur</Label><select className={sel} {...b("sector")}>{B2B_SECTORS.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><Label>Entreprise *</Label><Input maxLength={200} {...b("company")} /></div>
          <div><Label>Nom du contact *</Label><Input maxLength={120} {...b("contact_name")} /></div>
          <div><Label>Téléphone / WhatsApp *</Label><Input type="tel" maxLength={30} {...b("phone")} /></div>
          <div><Label>E-mail</Label><Input type="email" maxLength={200} {...b("email")} /></div>
        </div>
        <div><Label>Produits recherchés *</Label><Textarea rows={2} maxLength={1000} placeholder="Ex. : maïs jaune, plantain, tomates" {...b("products")} /></div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div><Label>Volume</Label><Input placeholder="Ex. : 5 tonnes / livraison" {...b("volume")} /></div>
          <div><Label>Fréquence</Label><select className={sel} {...b("frequency")}>{B2B_FREQUENCIES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><Label>Lieu de livraison</Label><Input placeholder="Ville / région" {...b("delivery_region")} /></div>
          <div><Label>Date de début souhaitée</Label><Input type="date" {...b("start_date")} /></div>
          <div><Label>Durée du contrat</Label><Input placeholder="Ex. : 6 mois, 1 an" {...b("duration")} /></div>
          <div><Label>Budget indicatif</Label><Input placeholder="FCFA" {...b("budget")} /></div>
        </div>
        <div><Label>Précisions (qualité, conditionnement, paiement…)</Label><Textarea rows={3} maxLength={3000} {...b("message")} /></div>
        <Button type="submit" disabled={busy} className="w-full sm:w-auto">{busy ? "Envoi…" : "Envoyer ma demande de contrat"}</Button>
      </form>
    </Card>
  );
}
