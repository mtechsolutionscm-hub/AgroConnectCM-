import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { exportCsv, exportXlsx } from "@/lib/spreadsheet";
import { SURVEY_PROFILES, type SurveyProfile } from "@/lib/needs-survey";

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
  const flat = () => rows.map((r) => {
    const def = SURVEY_PROFILES[r.profile as SurveyProfile];
    const o: Record<string, unknown> = { Date_saisie: r.created_at, Agent: r.agent, Date_enquete: r.survey_date, Region: r.region, Localite: r.locality, Profil: def?.label ?? r.profile };
    [r.q1, r.q2, r.q3, r.q4, r.q5].forEach((v, i) => { o[`Q${i + 1}`] = v; });
    Object.assign(o, { Choix: (r.choices || []).join(", "), Autre: r.choice_other, Nom: r.full_name, Organisation: r.organization, Telephone: r.phone, WhatsApp: r.whatsapp, Autre_numero: r.other_phone, Contact_prefere: r.preferred_contact, Activite: r.activity, Consentement: r.consent ? "Oui" : "Non" });
    return o;
  });
  const name = `collecte-besoins-${new Date().toISOString().slice(0, 10)}`;
  return (
    <Card className="p-4 space-y-3 mt-4">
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
              <tr key={r.id} className="border-t"><td className="p-2">{new Date(r.created_at).toLocaleDateString("fr-FR")}</td><td className="p-2">{r.full_name}</td><td className="p-2">{SURVEY_PROFILES[r.profile as SurveyProfile]?.label}</td><td className="p-2">{r.region}</td><td className="p-2">{r.phone}</td><td className="p-2">{r.consent ? "Oui" : "Non"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
