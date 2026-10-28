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
import { SURVEY_PROFILES, PRODUCER_DIFFICULTIES, CONSUMER_INTEREST, CONTACT_PREFS, type SurveyProfile } from "@/lib/needs-survey";

export const Route = createFileRoute("/collecte")({
  head: () => ({
    meta: [
      { title: "Fiche de collecte des besoins — AgroConnect" },
      { name: "description", content: "Producteurs, transformateurs et acheteurs : partagez vos besoins pour bénéficier des services AgroConnect au Cameroun." },
      { property: "og:title", content: "Fiche de collecte des besoins — AgroConnect" },
      { property: "og:description", content: "Formulaire numérique de collecte des besoins des acteurs agricoles." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  staticData: { sitemap: true },
  component: CollectePage,
});

const schema = z.object({
  full_name: z.string().trim().min(2, "Nom requis").max(150),
  phone: z.string().trim().min(6, "Téléphone requis").max(30),
});

const empty = { agent: "", survey_date: "", region: "", locality: "", q: ["", "", "", "", ""], choices: [] as string[], choice_other: "", diff: [] as string[], diff_other: "", interest: "", full_name: "", organization: "", phone: "", whatsapp: "", other_phone: "", preferred_contact: "", activity: "", consent: "" as "" | "yes" | "no" };

function Chips({ items, value, onToggle, single }: { items: string[]; value: string[]; onToggle: (v: string) => void; single?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((c) => (
        <button type="button" key={c} onClick={() => onToggle(c)} aria-pressed={value.includes(c)}
          className={`rounded-full border px-3 py-1.5 text-sm ${value.includes(c) ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>
          {single ? "◉ " : value.includes(c) ? "☑ " : "☐ "}{c}
        </button>
      ))}
    </div>
  );
}

function CollectePage() {
  const [profile, setProfile] = useState<SurveyProfile | null>(null);
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof empty, v: any) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (k: "choices" | "diff", v: string) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return toast.error("Choisissez un profil");
    const r = schema.safeParse(f);
    if (!r.success) return toast.error(r.error.issues[0].message);
    if (!f.consent) return toast.error("Indiquez si vous acceptez d'être recontacté(e)");
    const def = SURVEY_PROFILES[profile];
    const q = [...f.q];
    if (profile === "producteur") q[3] = [...f.diff, f.diff_other && `Autre : ${f.diff_other}`].filter(Boolean).join(", ");
    if (profile === "consommateur") q[4] = [f.interest, q[4] && `Commentaire : ${q[4]}`].filter(Boolean).join(" — ");
    q[def.choiceQ] = f.choices.join(", ");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("needs_surveys").insert({
      submitted_by: u.user?.id ?? null, agent: f.agent || null, survey_date: f.survey_date || null, region: f.region || null, locality: f.locality || null,
      profile, q1: q[0], q2: q[1], q3: q[2], q4: q[3], q5: q[4], choices: f.choices, choice_other: f.choice_other || null,
      full_name: f.full_name.trim(), organization: f.organization || null, phone: f.phone.trim(), whatsapp: f.whatsapp || null,
      other_phone: f.other_phone || null, preferred_contact: f.preferred_contact || null, activity: f.activity || null, consent: f.consent === "yes",
    });
    setBusy(false);
    if (error) return toast.error("Envoi impossible : " + error.message);
    setDone(true);
  }

  if (done) return (
    <main className="mx-auto max-w-2xl p-6 text-center space-y-4">
      <h1 className="font-display text-2xl font-bold">Merci pour votre contribution !</h1>
      <p className="text-muted-foreground">Merci pour votre contribution au développement d'AgroConnect Cameroun.</p>
      <Button onClick={() => { setF(empty); setProfile(null); setDone(false); }}>Nouvelle fiche</Button>
    </main>
  );

  const def = profile ? SURVEY_PROFILES[profile] : null;
  return (
    <main className="mx-auto max-w-3xl p-4 pb-28 space-y-4">
      <header>
        <h1 className="font-display text-2xl font-bold">Fiche de collecte des besoins</h1>
        <p className="text-sm text-muted-foreground">Producteurs • Transformateurs • Consommateurs / Acheteurs — identifier vos besoins pour vous présenter les services AgroConnect.</p>
      </header>
      <form onSubmit={submit} className="space-y-4">
        <Card className="p-4 grid gap-3 sm:grid-cols-2">
          <div><Label>Agent enquêteur</Label><Input value={f.agent} onChange={(e) => set("agent", e.target.value)} maxLength={120} /></div>
          <div><Label>Date</Label><Input type="date" value={f.survey_date} onChange={(e) => set("survey_date", e.target.value)} /></div>
          <div><Label>Région</Label><Input value={f.region} onChange={(e) => set("region", e.target.value)} maxLength={80} /></div>
          <div><Label>Localité</Label><Input value={f.locality} onChange={(e) => set("locality", e.target.value)} maxLength={120} /></div>
        </Card>
        <Card className="p-4 space-y-2">
          <p className="font-semibold">Profil du répondant (une seule case)</p>
          <Chips single items={Object.values(SURVEY_PROFILES).map((p) => p.label)} value={def ? [def.label] : []}
            onToggle={(l) => { setProfile((Object.keys(SURVEY_PROFILES) as SurveyProfile[]).find((k) => SURVEY_PROFILES[k].label === l)!); set("choices", []); }} />
        </Card>
        {def && profile && (
          <Card className="p-4 space-y-4">
            <p className="font-semibold">{def.section}. {def.label.toUpperCase()} — 5 questions</p>
            {def.questions.map((qt, i) => (
              <div key={i} className="space-y-2">
                <Label>{i + 1}. {qt}</Label>
                {i === def.choiceQ ? (
                  <>
                    <Chips items={def.choices} value={f.choices} onToggle={(v) => toggle("choices", v)} />
                    {def.otherLabel && <Input placeholder="Autre :" value={f.choice_other} onChange={(e) => set("choice_other", e.target.value)} maxLength={200} />}
                  </>
                ) : profile === "producteur" && i === 3 ? (
                  <>
                    <Chips items={PRODUCER_DIFFICULTIES} value={f.diff} onToggle={(v) => toggle("diff", v)} />
                    <Input placeholder="Autre :" value={f.diff_other} onChange={(e) => set("diff_other", e.target.value)} maxLength={200} />
                  </>
                ) : profile === "consommateur" && i === 4 ? (
                  <>
                    <Chips single items={CONSUMER_INTEREST} value={[f.interest]} onToggle={(v) => set("interest", v)} />
                    <Input placeholder="Commentaire" value={f.q[4]} onChange={(e) => set("q", f.q.map((x, j) => (j === 4 ? e.target.value : x)))} maxLength={500} />
                  </>
                ) : (
                  <Textarea value={f.q[i]} onChange={(e) => set("q", f.q.map((x, j) => (j === i ? e.target.value : x)))} maxLength={1500} rows={2} />
                )}
              </div>
            ))}
          </Card>
        )}
        <Card className="p-4 grid gap-3 sm:grid-cols-2">
          <p className="font-semibold sm:col-span-2">Coordonnées du répondant — à remplir systématiquement</p>
          <div><Label>Nom et prénom *</Label><Input value={f.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={150} /></div>
          <div><Label>Exploitation / entreprise / coopérative</Label><Input value={f.organization} onChange={(e) => set("organization", e.target.value)} maxLength={150} /></div>
          <div><Label>Téléphone principal *</Label><Input type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} maxLength={30} /></div>
          <div><Label>WhatsApp</Label><Input type="tel" value={f.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} maxLength={30} /></div>
          <div><Label>Autre numéro (facultatif)</Label><Input type="tel" value={f.other_phone} onChange={(e) => set("other_phone", e.target.value)} maxLength={30} /></div>
          <div><Label>Fonction / activité</Label><Input value={f.activity} onChange={(e) => set("activity", e.target.value)} maxLength={150} /></div>
          <div className="sm:col-span-2 space-y-2"><Label>Contact préféré</Label><Chips single items={CONTACT_PREFS} value={[f.preferred_contact]} onToggle={(v) => set("preferred_contact", v)} /></div>
          <div className="sm:col-span-2 space-y-2 text-sm">
            <label className="flex gap-2"><input type="radio" name="consent" checked={f.consent === "yes"} onChange={() => set("consent", "yes")} />J'accepte qu'AgroConnect me recontacte au sujet de ses services et des besoins exprimés.</label>
            <label className="flex gap-2"><input type="radio" name="consent" checked={f.consent === "no"} onChange={() => set("consent", "no")} />Je préfère ne pas être recontacté(e).</label>
          </div>
        </Card>
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Envoi…" : "Envoyer la fiche"}</Button>
      </form>
    </main>
  );
}
