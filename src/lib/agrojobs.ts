import { supabase } from "@/integrations/supabase/client";

export const REGIONS = ["Adamaoua", "Centre", "Est", "Extrême-Nord", "Littoral", "Nord", "Nord-Ouest", "Ouest", "Sud", "Sud-Ouest"];
export const SECTORS = [
  "Agriculture et production végétale", "Élevage et production animale", "Coopératives et organisations paysannes",
  "Transformation agroalimentaire", "Commercialisation et distribution", "Logistique et transport agricole",
  "Environnement et économie verte", "Numérique agricole et innovation", "Gestion de projets et développement rural",
  "Administration, comptabilité et communication",
];
export const CONTRACTS = ["CDI", "CDD", "Stage", "Apprentissage", "Consultance", "Prestation", "Commission commerciale", "Saisonnier", "Temps partiel", "Bénévolat"];
export const OPPORTUNITY_TYPES = [
  { v: "emploi", l: "Offre d'emploi" }, { v: "stage", l: "Stage / formation" },
  { v: "appel", l: "Appel à candidatures" }, { v: "mission", l: "Mission / prestation" },
  { v: "commercial", l: "Opportunité commerciale" },
  { v: "consultance", l: "Consultance" }, { v: "formation", l: "Formation / bourse" }, { v: "volontariat", l: "Volontariat" },
];
export const EXPERIENCE = ["Débutant (0-1 an)", "Junior (1-3 ans)", "Confirmé (3-5 ans)", "Senior (5+ ans)"];
export const ORG_TYPES = [
  { v: "entreprise", l: "Entreprise" }, { v: "ong", l: "ONG" }, { v: "cooperative", l: "Coopérative" },
  { v: "gic", l: "GIC" }, { v: "projet", l: "Projet / programme" }, { v: "institution", l: "Institution publique" },
  { v: "partenaire", l: "Partenaire au développement" }, { v: "autre", l: "Autre" },
];
/** Statuts de sélection (cahier de structuration, §6). Les anciennes valeurs sont conservées. */
export const STAGES = [
  { v: "nouveau", l: "Reçue" }, { v: "a_verifier", l: "À vérifier" }, { v: "incomplete", l: "Incomplète" },
  { v: "preselection", l: "Présélectionnée" }, { v: "entretien", l: "Entretien prévu" },
  { v: "evaluation", l: "En évaluation" }, { v: "retenu", l: "Retenue" },
  { v: "attente", l: "Liste d'attente" }, { v: "rejete", l: "Non retenue" },
];
/** Numéro de candidature lisible, dérivé de l'identifiant. */
export const applicationNumber = (id: string, createdAt?: string) =>
  `AJ-${(createdAt ?? "").slice(0, 4) || "2026"}-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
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
