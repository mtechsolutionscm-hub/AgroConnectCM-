import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { exportCsv, exportXlsx } from "@/lib/spreadsheet";
import { SURVEY_PROFILES, type SurveyProfile } from "@/lib/needs-survey";
import { FIELD_SURVEY_TAG } from "@/lib/field-survey";

export function AdminNeedsSurveys() {
  const [profile, setProfile] = useState<"" | SurveyProfile>("");
  const { data = [], isLoading } = useQuery({
    queryKey: ["admin-needs-surveys"],
    queryFn: async () => {
      const { data, error } = await supabase.from("needs_surveys").select("*").order("created_at", { ascending: false }).limit(5000);
      if (error) throw error;
      return data;
    },
  });
  const rows = profile ? data.filter((r) => r.profile === profile) : data;
  const isField = (r: any) => (r.activity === FIELD_SURVEY_TAG || r.activity === "fiche-dynamique-v2");
  const flat = () => rows.map((r) => {
    if (isField(r)) return {
      Date_saisie: r.created_at, Collecteur: r.agent, Region: r.region, Departement: r.q1, Localite: r.locality, Profil: r.choice_other || r.profile,
      Organisation: r.organization, Filiere: r.q2, Volume: r.q3, Besoins: (r.choices || []).join(", "), Services: r.q4, Delai: r.q5,
      Canal: r.preferred_contact, Nom: r.full_name, Telephone: r.phone, Autorisation_suivi: r.consent ? "Oui" : "Non", Type_fiche: "Terrain 10 questions",
    };
    const def = SURVEY_PROFILES[r.profile as SurveyProfile];
    const o: Record<string, unknown> = { Date_saisie: r.created_at, Collecteur: r.agent, Date_enquete: r.survey_date, Region: r.region, Localite: r.locality, Profil: def?.label ?? r.profile };
    [r.q1, r.q2, r.q3, r.q4, r.q5].forEach((v, i) => { o[`Q${i + 1}`] = v; });
    Object.assign(o, { Choix: (r.choices || []).join(", "), Autre: r.choice_other, Nom: r.full_name, Organisation: r.organization, Telephone: r.phone, WhatsApp: r.whatsapp, Autre_numero: r.other_phone, Contact_prefere: r.preferred_contact, Activite: r.activity, Autorisation_suivi: r.consent ? "Oui" : "Non", Type_fiche: "Fiche besoins v2" });
    return o;
  });
  const field = rows.filter(isField);
  const count = (vals: string[]) => Object.entries(vals.reduce<Record<string, number>>((a, v) => { if (v) a[v] = (a[v] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const needs = count(field.flatMap((r) => r.choices || []));
  const services = count(field.flatMap((r) => (r.q4 || "").split(", ")));
  const regions = count(field.map((r) => r.region || ""));
  const name = `collecte-besoins-${new Date().toISOString().slice(0, 10)}`;
  return (
    <Card className="p-4 space-y-3 mt-4">
      {field.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-3 text-sm">
          {[["Besoins prioritaires", needs], ["Services demandés", services], ["Couverture régionale", regions]].map(([t, list]) => (
            <div key={t as string} className="rounded-md border p-2">
              <p className="font-semibold">{t as string}</p>
              {(list as [string, number][]).map(([k, n]) => <p key={k} className="flex justify-between"><span>{k}</span><span>{n} ({Math.round((n / field.length) * 100)} %)</span></p>)}
            </div>
          ))}
          <p className="sm:col-span-3 text-xs text-muted-foreground">{field.length} répondant(s) unique(s) — pourcentages calculés sur les répondants, plusieurs choix possibles.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-lg font-bold">Fiches de collecte des besoins</p>
          <p className="text-sm text-muted-foreground">{rows.length} fiche(s) — formulaire public : <a className="underline" href="/collecte" target="_blank" rel="noreferrer">/collecte</a></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="rounded-md border bg-background px-2 text-sm h-9" value={profile} onChange={(e) => setProfile(e.target.value as any)}>
            <option value="">Tous profils</option>
            {(Object.keys(SURVEY_PROFILES) as SurveyProfile[]).map((k) => <option key={k} value={k}>{SURVEY_PROFILES[k].label}</option>)}
          </select>
          <Button size="sm" variant="outline" disabled={!rows.length} onClick={() => exportCsv(flat(), `${name}.csv`)}>Export CSV</Button>
          <Button size="sm" disabled={!rows.length} onClick={() => exportXlsx(flat(), `${name}.xlsx`, "Collecte")}>Export Excel</Button>
        </div>
      </div>
      {isLoading ? <p className="text-sm">Chargement…</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th className="p-2">Date</th><th className="p-2">Nom</th><th className="p-2">Profil</th><th className="p-2">Région</th><th className="p-2">Téléphone</th><th className="p-2">Recontact</th></tr></thead>
            <tbody>{rows.slice(0, 200).map((r) => (
              <tr key={r.id} className="border-t"><td className="p-2">{new Date(r.created_at).toLocaleDateString("fr-FR")}</td><td className="p-2">{r.full_name}</td><td className="p-2">{(r.activity === FIELD_SURVEY_TAG || r.activity === "fiche-dynamique-v2") ? r.choice_other : SURVEY_PROFILES[r.profile as SurveyProfile]?.label}</td><td className="p-2">{r.region}</td><td className="p-2">{r.phone}</td><td className="p-2">{r.consent ? "Oui" : "Non"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
