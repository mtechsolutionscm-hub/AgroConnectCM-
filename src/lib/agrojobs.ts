import { supabase } from "@/integrations/supabase/client";

export const REGIONS = ["Adamaoua", "Centre", "Est", "Extrême-Nord", "Littoral", "Nord", "Nord-Ouest", "Ouest", "Sud", "Sud-Ouest"];
export const SECTORS = ["Production agricole", "Élevage", "Pêche & aquaculture", "Transformation", "Commerce & distribution", "Logistique", "Agro-numérique", "Finance agricole", "Recherche & conseil", "Environnement", "Administration"];
export const CONTRACTS = ["CDI", "CDD", "Stage", "Consultance", "Saisonnier", "Temps partiel", "Bénévolat"];
export const OPPORTUNITY_TYPES = [
  { v: "emploi", l: "Emploi" }, { v: "stage", l: "Stage" }, { v: "consultance", l: "Consultance" },
  { v: "formation", l: "Formation / bourse" }, { v: "volontariat", l: "Volontariat" },
];
export const EXPERIENCE = ["Débutant (0-1 an)", "Junior (1-3 ans)", "Confirmé (3-5 ans)", "Senior (5+ ans)"];
export const ORG_TYPES = [
  { v: "entreprise", l: "Entreprise" }, { v: "ong", l: "ONG" }, { v: "cooperative", l: "Coopérative" },
  { v: "projet", l: "Projet / programme" }, { v: "institution", l: "Institution publique" },
  { v: "partenaire", l: "Partenaire au développement" }, { v: "autre", l: "Autre" },
];
export const STAGES = [
  { v: "nouveau", l: "Nouvelle" }, { v: "preselection", l: "Présélectionnée" }, { v: "entretien", l: "Entretien" },
  { v: "retenu", l: "Retenue" }, { v: "rejete", l: "Non retenue" },
];
export const stageLabel = (v: string) => STAGES.find((s) => s.v === v)?.l ?? v;
export const oppLabel = (v: string) => OPPORTUNITY_TYPES.find((s) => s.v === v)?.l ?? v;
export const orgLabel = (v: string) => ORG_TYPES.find((s) => s.v === v)?.l ?? v;

export const selectCls = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

export type Job = {
  id: string; poster_id: string; title: string; description: string | null; missions: string | null;
  profile_sought: string | null; skills: string[]; experience_level: string | null; contract_type: string | null;
  opportunity_type: string; sector: string | null; region: string | null; location: string | null;
  deadline: string | null; how_to_apply: string | null; require_cv: boolean; require_cover_letter: boolean;
  salary_cfa: number | null; status: "open" | "closed"; moderation_status: string; views: number;
  category: string; created_at: string;
};
export type Recruiter = {
  user_id: string; org_name: string; org_type: string; description: string | null; website: string | null;
  email: string | null; phone: string | null; region: string | null; is_verified: boolean; is_suspended: boolean;
};

export const isExpired = (j: Pick<Job, "deadline">) => !!j.deadline && new Date(j.deadline + "T23:59:59") < new Date();

export async function openDoc(path: string) {
  const { data, error } = await supabase.storage.from("job-documents").createSignedUrl(path, 600);
  if (error || !data) throw new Error(error?.message ?? "Document introuvable");
  window.open(data.signedUrl, "_blank");
}
