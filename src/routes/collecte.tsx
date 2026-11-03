import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ACTOR_PROFILES, CHANNELS, FIELD_SURVEY_V2_TAG, FILIERES, INFO_TOPICS, NEEDS, PROFILE_BLOCKS, REGIONS, RELATIONS, TRUST_DIALOGUE, TRUST_DIFFICULTIES, TRUST_SUPPORT, UNITS } from "@/lib/field-survey";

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
  region: z.string().min(1, "Choisissez la région"),
  departement: z.string().min(1, "Choisissez le département"),
  profil: z.string().min(1, "Choisissez le profil"),
  filiere: z.string().trim().min(1, "Indiquez la filière"),
  full_name: z.string().trim().min(2, "Nom du répondant requis").max(150),
  phone: z.string().trim().regex(/^\+?[0-9 ]{8,15}$/, "Téléphone invalide (ex. +237 6XX XX XX XX)"),
  email: z.union([z.literal(""), z.string().email("E-mail invalide")]),
});

const empty = { difficultes: [] as string[], difficulteAutre: "", soutienPaix: [] as string[], dialogue: "", commune: "", repondant: "", fonction: "", whatsapp: "", email: "", filiereAutre: "", bloc: {} as Record<string, string>, relations: [] as string[], infos: [] as string[], accompagnement: "", academy: "", region: "", departement: "", localite: "", profil: "", organisation: "", filiere: "", quantite: "", unite: "Tonnes", besoins: [] as string[], services: [] as string[], delai: "", canal: "", collecteur: "", autorisationSuivi: false, statsConsent: false, full_name: "", phone: "" };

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
  const set = <K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (k: "besoins" | "services" | "relations" | "infos" | "difficultes" | "soutienPaix", v: string) => {
    const excl = ["Aucune difficulté particulière", "Non, pas pour le moment"];
    if (f[k].includes(v)) return set(k, f[k].filter((x) => x !== v));
    set(k, excl.includes(v) ? [v] : [...f[k].filter((x) => !excl.includes(x)), v]);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = schema.safeParse(f);
    if (!r.success) return toast.error(r.error.issues[0].message);
    if (!f.besoins.length || f.besoins.length > 3) return toast.error("Besoins prioritaires : choisissez de 1 à 3 besoins");
    if (Object.entries(f.bloc).some(([k, v]) => k.endsWith("__qte") && v && Number(v) < 0)) return toast.error("Les quantités doivent être positives");
    if (!f.difficultes.length || !f.soutienPaix.length || !f.dialogue) return toast.error("Répondez aux trois questions de la rubrique Confiance, collaboration et paix");
    if (!f.autorisationSuivi) return toast.error("L'autorisation de recontact est obligatoire");
    if (!f.statsConsent) return toast.error("Le consentement à l'analyse statistique est obligatoire");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("needs_surveys").insert({
      submitted_by: u.user?.id ?? null, activity: FIELD_SURVEY_V2_TAG, survey_date: new Date().toISOString().slice(0, 10),
      agent: f.collecteur || null, region: f.region, locality: f.localite || null, profile: /transform/i.test(f.profil) ? "transformateur" : /acheteur/i.test(f.profil) ? "consommateur" : "producteur", choice_other: f.profil,
      q1: [f.departement, f.commune].filter(Boolean).join(" / "), q2: f.filiere === "Autre" ? f.filiereAutre || "Autre" : f.filiere,
      q3: JSON.stringify(f.bloc), q4: JSON.stringify({ relations: f.relations, infos: f.infos, accompagnement: f.accompagnement, academy: f.academy, confiance: { difficultes: f.difficultes, autre: f.difficulteAutre, accompagnement_paix: f.soutienPaix, dialogue: f.dialogue }, repondant: f.repondant, fonction: f.fonction, email: f.email }),
      q5: f.relations.join(", ") || null, choices: f.besoins, whatsapp: f.whatsapp || null,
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
        <h1 className="font-display text-2xl font-bold">Fiche de collecte terrain AgroConnect</h1>
        <p className="text-sm text-muted-foreground">Qui avons-nous rencontré, où se trouve cet acteur et quels services AgroConnect pouvons-nous lui proposer ?</p>
      </header>

      <form onSubmit={submit} className="space-y-3">
        <p className="text-xs text-muted-foreground">Les champs marqués * sont obligatoires ; les autres sont facultatifs.</p>
        <Q n={1} title="Localisation *">
          <div className="grid gap-2 sm:grid-cols-2">
            <div><Label>Région *</Label><select className={sel} value={f.region} onChange={(e) => setF((p) => ({ ...p, region: e.target.value, departement: "" }))}>
              <option value="">—</option>{Object.keys(REGIONS).map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><Label>Département *</Label><select className={sel} value={f.departement} disabled={!f.region} onChange={(e) => set("departement", e.target.value)}>
              <option value="">—</option>{(REGIONS[f.region] ?? []).map((d) => <option key={d}>{d}</option>)}</select></div>
            <div><Label>Commune / arrondissement</Label><Input value={f.commune} onChange={(e) => set("commune", e.target.value)} maxLength={120} /></div>
            <div><Label>Localité / village / quartier</Label><Input value={f.localite} onChange={(e) => set("localite", e.target.value)} maxLength={120} /></div>
          </div>
        </Q>
        <Q n={2} title="Identification et contact">
          <div className="grid gap-2 sm:grid-cols-2">
            <div><Label>Personne ou organisation</Label><Input value={f.organisation} onChange={(e) => set("organisation", e.target.value)} maxLength={150} /></div>
            <div><Label>Nom du répondant *</Label><Input value={f.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={150} /></div>
            <div><Label>Fonction</Label><Input value={f.fonction} onChange={(e) => set("fonction", e.target.value)} maxLength={100} /></div>
            <div><Label>Téléphone *</Label><Input type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} maxLength={20} placeholder="+237 6XX XX XX XX" /></div>
            <div><Label>WhatsApp (si différent)</Label><Input type="tel" value={f.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} maxLength={20} /></div>
            <div><Label>E-mail</Label><Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} maxLength={150} /></div>
          </div>
        </Q>
        <Q n={3} title="Profil *" hint="Les questions spécifiques s'affichent selon le profil choisi.">
          <Chips single items={ACTOR_PROFILES} value={[f.profil]} onToggle={(v) => {
            if (v === f.profil) return;
            if (Object.values(f.bloc).some(Boolean) && !confirm("Changer de profil effacera les réponses spécifiques déjà saisies. Continuer ?")) return;
            setF((p) => ({ ...p, profil: v, bloc: {} }));
          }} />
        </Q>
        <Q n={4} title="Filière / activité principale *">
          <select className={sel} value={f.filiere} onChange={(e) => set("filiere", e.target.value)}><option value="">—</option>{FILIERES.map((x) => <option key={x}>{x}</option>)}</select>
          {f.filiere === "Autre" && <Input placeholder="Précisez l'activité" value={f.filiereAutre} onChange={(e) => set("filiereAutre", e.target.value)} maxLength={100} />}
        </Q>
        {f.profil && PROFILE_BLOCKS[f.profil] && (
          <Q n={5} title={`Questions spécifiques — ${f.profil}`}>
            {PROFILE_BLOCKS[f.profil].map((x) => (
              <div key={x.k} className="space-y-1">
                <Label>{x.label}</Label>
                {x.qty ? (
                  <div className="grid grid-cols-3 gap-2">
                    <Input type="number" min="0" step="any" inputMode="decimal" placeholder="Quantité" value={f.bloc[x.k + "__qte"] ?? ""} onChange={(e) => set("bloc", { ...f.bloc, [x.k + "__qte"]: e.target.value })} />
                    <select className={sel} value={f.bloc[x.k + "__unite"] ?? "Tonnes"} onChange={(e) => set("bloc", { ...f.bloc, [x.k + "__unite"]: e.target.value })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
                    <Input placeholder="Période (ex. /mois)" value={f.bloc[x.k + "__periode"] ?? ""} onChange={(e) => set("bloc", { ...f.bloc, [x.k + "__periode"]: e.target.value })} maxLength={40} />
                  </div>
                ) : (
                  <Input value={f.bloc[x.k] ?? ""} onChange={(e) => set("bloc", { ...f.bloc, [x.k]: e.target.value })} maxLength={300} />
                )}
              </div>
            ))}
          </Q>
        )}
        <Q n={6} title="Confiance, collaboration et paix *" hint="Rubrique commune à tous les profils — accompagnement possible par la Maison de la Confiance pour la Paix et la Prospérité.">
          <Label>Principales difficultés dans vos relations avec les autres acteurs de la chaîne de valeur *</Label>
          <Chips items={TRUST_DIFFICULTIES} value={f.difficultes} onToggle={(v) => toggle("difficultes", v)} />
          {f.difficultes.includes("Autre") && <Input placeholder="Précisez" value={f.difficulteAutre} onChange={(e) => set("difficulteAutre", e.target.value)} maxLength={200} />}
          <Label>Intéressé par un accompagnement de la Maison de la Confiance pour la Paix et la Prospérité ? *</Label>
          <Chips items={TRUST_SUPPORT} value={f.soutienPaix} onToggle={(v) => toggle("soutienPaix", v)} />
          <Label>Disposé à participer à des rencontres de dialogue et de concertation dans votre localité ? *</Label>
          <Chips single items={TRUST_DIALOGUE} value={[f.dialogue]} onToggle={(v) => set("dialogue", v)} />
        </Q>
        <Q n={7} title="Besoins et collaboration">
          <Label>Trois besoins prioritaires * (1 à 3)</Label>
          <Chips items={NEEDS} value={f.besoins} onToggle={(v) => toggle("besoins", v)} />
          <Label>Acteurs avec qui être mis en relation</Label>
          <Chips items={RELATIONS} value={f.relations} onToggle={(v) => toggle("relations", v)} />
          <Label>Accompagnement pour créer / compléter le compte AgroConnect ?</Label>
          <Chips single items={["Oui", "Non"]} value={[f.accompagnement]} onToggle={(v) => set("accompagnement", v)} />
          <Label>Intéressé par les formations AgroConnect Academy ?</Label>
          <Chips single items={["Oui", "Non"]} value={[f.academy]} onToggle={(v) => set("academy", v)} />
          <Label>Informations à recevoir</Label>
          <Chips items={INFO_TOPICS} value={f.infos} onToggle={(v) => toggle("infos", v)} />
          <Label>Canal de contact préféré</Label>
          <Chips single items={CHANNELS} value={[f.canal]} onToggle={(v) => set("canal", v)} />
        </Q>
        <Q n={8} title="Agent collecteur" hint="La date de collecte est enregistrée automatiquement.">
          <Input value={f.collecteur} onChange={(e) => set("collecteur", e.target.value)} maxLength={120} placeholder="Nom ou identifiant de l'agent" />
        </Q>
        <Q n={9} title="Autorisations (obligatoires)">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={f.autorisationSuivi} onChange={(e) => set("autorisationSuivi", e.target.checked)} />
            J'autorise AgroConnect à me recontacter au sujet des services ou opportunités correspondant à mes besoins. *
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={f.statsConsent} onChange={(e) => set("statsConsent", e.target.checked)} />
            J'accepte que mes réponses soient utilisées, de façon anonymisée, pour des analyses statistiques. *
          </label>
        </Q>
        <Button type="submit" disabled={busy} className="w-full h-12">{busy ? "Envoi…" : "Enregistrer la fiche"}</Button>
      </form>
    </main>
  );
}
