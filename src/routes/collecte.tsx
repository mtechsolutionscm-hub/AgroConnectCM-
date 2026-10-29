import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ACTOR_PROFILES, CHANNELS, DELAYS, FIELD_SURVEY_TAG, FILIERES, NEEDS, REGIONS, SERVICES, UNITS, fromDemoJson } from "@/lib/field-survey";

export const Route = createFileRoute("/collecte")({
  head: () => ({
    meta: [
      { title: "Fiche de collecte terrain — AgroConnect" },
      { name: "description", content: "Fiche de collecte terrain en 10 questions : localisation, profil, filière, volumes, besoins et services AgroConnect souhaités au Cameroun." },
      { property: "og:title", content: "Fiche de collecte terrain — AgroConnect" },
      { property: "og:description", content: "Collecte rapide des besoins des acteurs agricoles en 10 questions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  staticData: { sitemap: true },
  component: CollectePage,
});

const schema = z.object({
  region: z.string().min(1, "Q1 : choisissez la région"),
  departement: z.string().min(1, "Q1 : choisissez le département"),
  profil: z.string().min(1, "Q2 : choisissez le profil"),
  filiere: z.string().trim().min(1, "Q3 : indiquez la filière"),
  full_name: z.string().trim().min(2, "Nom du contact requis").max(150),
  phone: z.string().trim().min(6, "Téléphone du contact requis").max(30),
});

const empty = { region: "", departement: "", localite: "", profil: "", organisation: "", filiere: "", quantite: "", unite: "Tonnes", besoins: [] as string[], services: [] as string[], delai: "", canal: "", collecteur: "", autorisationSuivi: false, statsConsent: false, full_name: "", phone: "" };

function Chips({ items, value, onToggle, single }: { items: string[]; value: string[]; onToggle: (v: string) => void; single?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((c) => (
        <button type="button" key={c} onClick={() => onToggle(c)} aria-pressed={value.includes(c)}
          className={`rounded-full border px-3 py-1.5 text-sm ${value.includes(c) ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>
          {single ? (value.includes(c) ? "◉ " : "○ ") : value.includes(c) ? "☑ " : "☐ "}{c}
        </button>
      ))}
    </div>
  );
}

const sel = "w-full rounded-md border bg-background px-3 h-10 text-sm";

function Q({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="p-4 space-y-2">
      <p className="text-xs font-semibold text-accent-foreground/70 uppercase">Question {n}</p>
      <p className="font-semibold">{title}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
    </Card>
  );
}

function CollectePage() {
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [json, setJson] = useState("");
  const set = <K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (k: "besoins" | "services", v: string) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);

  function importJson() {
    try {
      const v = fromDemoJson(JSON.parse(json));
      setF((p) => ({ ...p, ...v }));
      toast.success("Fiche préremplie — complétez le nom et le téléphone du contact");
    } catch { toast.error("Données JSON invalides"); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = schema.safeParse(f);
    if (!r.success) return toast.error(r.error.issues[0].message);
    if (!f.besoins.length) return toast.error("Q5 : sélectionnez au moins un besoin");
    if (!f.autorisationSuivi) return toast.error("Q10 : l'accord de suivi doit être recueilli explicitement");
    if (!f.statsConsent) return toast.error("Le consentement à l'analyse statistique est obligatoire");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("needs_surveys").insert({
      submitted_by: u.user?.id ?? null, activity: FIELD_SURVEY_TAG, survey_date: new Date().toISOString().slice(0, 10),
      agent: f.collecteur || null, region: f.region, locality: f.localite || null, profile: /transform/i.test(f.profil) ? "transformateur" : /acheteur/i.test(f.profil) ? "consommateur" : "producteur", choice_other: f.profil,
      q1: f.departement, q2: f.filiere, q3: f.quantite ? `${f.quantite} ${f.unite}` : null,
      q4: f.services.join(", ") || null, q5: f.delai || null, choices: f.besoins,
      organization: f.organisation || null, full_name: f.full_name.trim(), phone: f.phone.trim(),
      preferred_contact: f.canal || null, consent: f.autorisationSuivi,
    });
    setBusy(false);
    if (error) return toast.error("Envoi impossible : " + error.message);
    setSignedIn(!!u.user);
    setDone(true);
  }

  if (done) return (
    <main className="mx-auto max-w-2xl p-6 text-center space-y-4">
      <h1 className="font-display text-2xl font-bold">Fiche enregistrée</h1>
      <p className="text-muted-foreground">Elle sera vérifiée par l'équipe AgroConnect avant d'entrer dans les statistiques.</p>
      {!signedIn && <Card className="p-4 space-y-2 text-left"><p className="font-semibold">Créez votre compte AgroConnect</p><p className="text-sm text-muted-foreground">Avec le téléphone {f.phone}, créez un compte pour modifier votre profil et publier vos produits.</p><Button asChild className="w-full"><a href="/auth">Créer mon compte / Se connecter</a></Button></Card>}
      <div className="flex gap-2 justify-center"><Button asChild variant="outline"><a href="/">🏠 Retour au marché</a></Button>
      <Button onClick={() => { setF({ ...empty, collecteur: f.collecteur, region: f.region, departement: f.departement }); setDone(false); }}>Nouvelle fiche</Button></div>
    </main>
  );

  return (
    <main className="mx-auto max-w-3xl p-4 pb-28 space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase text-primary">AgroConnect · Collecte terrain</p>
        <h1 className="font-display text-2xl font-bold">Fiche de collecte terrain — 10 questions</h1>
        <p className="text-sm text-muted-foreground">Qui avons-nous rencontré, où se trouve cet acteur et quels services AgroConnect pouvons-nous lui proposer ?</p>
      </header>

      <details className="rounded-lg border bg-card p-3 text-sm">
        <summary className="cursor-pointer font-medium">Préremplir depuis des données copiées (JSON)</summary>
        <Textarea className="mt-2 font-mono text-xs" rows={5} value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"region":"Littoral","departement":"Wouri",...}' />
        <Button type="button" size="sm" className="mt-2" onClick={importJson}>Préremplir la fiche</Button>
      </details>

      <form onSubmit={submit} className="space-y-3">
        <Q n={1} title="Où l'acteur est-il situé ou exerce-t-il principalement son activité ?">
          <div className="grid gap-2 sm:grid-cols-3">
            <div><Label>Région</Label><select className={sel} value={f.region} onChange={(e) => setF((p) => ({ ...p, region: e.target.value, departement: "" }))}>
              <option value="">—</option>{Object.keys(REGIONS).map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><Label>Département</Label><select className={sel} value={f.departement} disabled={!f.region} onChange={(e) => set("departement", e.target.value)}>
              <option value="">—</option>{(REGIONS[f.region] ?? []).map((d) => <option key={d}>{d}</option>)}</select></div>
            <div><Label>Localité / village / quartier</Label><Input value={f.localite} onChange={(e) => set("localite", e.target.value)} maxLength={120} placeholder="Ex. Ndogbong" /></div>
          </div>
        </Q>
        <Q n={2} title="Profil de l'acteur">
          <Chips single items={ACTOR_PROFILES} value={[f.profil]} onToggle={(v) => set("profil", v)} />
          <Input placeholder="Nom de l'organisation (facultatif)" value={f.organisation} onChange={(e) => set("organisation", e.target.value)} maxLength={150} />
        </Q>
        <Q n={3} title="Filière ou activité principale">
          <Input list="filieres" value={f.filiere} onChange={(e) => set("filiere", e.target.value)} maxLength={80} placeholder="Ex. Maïs" />
          <datalist id="filieres">{FILIERES.map((x) => <option key={x} value={x} />)}</datalist>
        </Q>
        <Q n={4} title="Capacité ou volume concerné" hint="Volume disponible, capacité d'achat, de transformation ou de transport selon le profil.">
          <div className="grid grid-cols-2 gap-2">
            <Input type="number" min="0" step="any" inputMode="decimal" placeholder="Quantité estimée" value={f.quantite} onChange={(e) => set("quantite", e.target.value)} />
            <select className={sel} value={f.unite} onChange={(e) => set("unite", e.target.value)}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
          </div>
        </Q>
        <Q n={5} title="Besoins exprimés" hint="Sélection multiple : un besoin déclaré n'est pas un achat confirmé.">
          <Chips items={NEEDS} value={f.besoins} onToggle={(v) => toggle("besoins", v)} />
        </Q>
        <Q n={6} title="Services AgroConnect souhaités" hint="Le service est la réponse d'AgroConnect au besoin exprimé.">
          <Chips items={SERVICES} value={f.services} onToggle={(v) => toggle("services", v)} />
        </Q>
        <Q n={7} title="Quand le service est-il nécessaire ?">
          <Chips single items={DELAYS} value={[f.delai]} onToggle={(v) => set("delai", v)} />
        </Q>
        <Q n={8} title="Canal de contact préféré">
          <Chips single items={CHANNELS} value={[f.canal]} onToggle={(v) => set("canal", v)} />
          <div className="grid gap-2 sm:grid-cols-2 pt-1">
            <div><Label>Nom du contact *</Label><Input value={f.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={150} /></div>
            <div><Label>Téléphone / WhatsApp *</Label><Input type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} maxLength={30} /></div>
          </div>
        </Q>
        <Q n={9} title="Collecteur responsable" hint="La date et l'heure sont enregistrées automatiquement.">
          <Input value={f.collecteur} onChange={(e) => set("collecteur", e.target.value)} maxLength={120} placeholder="Nom du collaborateur, représentant ou partenaire" />
        </Q>
        <Q n={10} title="Autorisations (obligatoires)">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={f.autorisationSuivi} onChange={(e) => set("autorisationSuivi", e.target.checked)} />
            L'acteur accepte d'être recontacté par AgroConnect concernant les services sélectionnés.
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={f.statsConsent} onChange={(e) => set("statsConsent", e.target.checked)} />
            L'acteur accepte que ses réponses soient utilisées, de façon anonymisée, pour des analyses statistiques. *
          </label>
        </Q>
        <Button type="submit" disabled={busy} className="w-full h-12">{busy ? "Envoi…" : "Enregistrer la fiche"}</Button>
      </form>
    </main>
  );
}
