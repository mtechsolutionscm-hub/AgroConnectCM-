/**
 * Catalogue des menus (modules) activables pour un tableau de bord
 * institutionnel (MINADER, MINPROFF, FAO, IRAD, …).
 *
 * L'administrateur coche/décoche ces menus depuis /admin ; le tableau de bord
 * /institution n'affiche que les onglets activés.
 */
export type InstitutionModuleId =
  | "overview" | "coops" | "kyc" | "trainings" | "focal"
  | "prices" | "climate" | "jobs" | "listings";

export type InstitutionModuleDef = {
  id: InstitutionModuleId;
  label: string;
  description: string;
};

export const INSTITUTION_MODULES: InstitutionModuleDef[] = [
  { id: "overview", label: "Vue d'ensemble", description: "Indicateurs nationaux consolidés" },
  { id: "coops", label: "Coopératives", description: "Base des coopératives et GIC" },
  { id: "kyc", label: "Dossiers KYC", description: "Suivi des demandes d'adhésion" },
  { id: "trainings", label: "Formations", description: "Modules et taux de complétion" },
  { id: "focal", label: "Points focaux", description: "Réseau terrain par région" },
  { id: "prices", label: "Prix marché", description: "Mercuriale et tendances" },
  { id: "climate", label: "Alertes climat", description: "Bulletins et alertes en cours" },
  { id: "jobs", label: "Emplois", description: "Offres publiées sur la plateforme" },
  { id: "listings", label: "Production", description: "Annonces de produits agricoles" },
];

export const DEFAULT_INSTITUTION_MODULES: InstitutionModuleId[] = [
  "overview", "coops", "kyc", "trainings", "focal",
];

export const INSTITUTION_KINDS = [
  { value: "ministere", label: "Ministère" },
  { value: "agence", label: "Agence publique" },
  { value: "recherche", label: "Institut de recherche" },
  { value: "international", label: "Organisation internationale" },
  { value: "ong", label: "ONG / Association" },
  { value: "partenaire", label: "Partenaire au développement (PTF / bailleur)" },
  { value: "projet", label: "Projet / Programme agricole" },
  { value: "cemac", label: "Organisation régionale (CEMAC / CEEAC)" },
  { value: "finance", label: "Institution financière / Microfinance" },
  { value: "prive", label: "Secteur privé / Agro-industrie" },
  { value: "collectivite", label: "Collectivité territoriale (Commune)" },
] as const;

/** Menus activés par défaut selon le type d'institution (ce qu'elle doit voir et gérer). */
export const KIND_DEFAULT_MODULES: Record<string, InstitutionModuleId[]> = {
  ministere: ["overview", "coops", "kyc", "trainings", "focal", "prices", "climate", "listings"],
  agence: ["overview", "coops", "prices", "listings", "climate"],
  recherche: ["overview", "trainings", "climate", "prices", "listings"],
  international: ["overview", "coops", "prices", "climate", "trainings", "focal"],
  ong: ["overview", "coops", "trainings", "focal", "jobs"],
  partenaire: ["overview", "coops", "kyc", "prices", "climate", "trainings", "listings"],
  projet: ["overview", "coops", "trainings", "focal", "listings"],
  cemac: ["overview", "prices", "listings", "climate", "coops"],
  finance: ["overview", "coops", "kyc", "listings"],
  prive: ["overview", "listings", "prices", "coops", "jobs"],
  collectivite: ["overview", "coops", "focal", "listings", "climate", "jobs"],
};

/** Modèles rapides pour créer les institutions les plus courantes. */
export const INSTITUTION_PRESETS = [
  { name: "Ministère de l'Agriculture et du Développement Rural", acronym: "MINADER", slug: "minader", kind: "ministere" },
  { name: "Ministère de la Promotion de la Femme et de la Famille", acronym: "MINPROFF", slug: "minproff", kind: "ministere" },
  { name: "Organisation des Nations Unies pour l'alimentation et l'agriculture", acronym: "FAO", slug: "fao", kind: "international" },
  { name: "Institut de Recherche Agricole pour le Développement", acronym: "IRAD", slug: "irad", kind: "recherche" },
  { name: "Ministère de l'Élevage, des Pêches et des Industries Animales", acronym: "MINEPIA", slug: "minepia", kind: "ministere" },
  { name: "Programme Alimentaire Mondial", acronym: "PAM", slug: "pam", kind: "international" },
  { name: "Fonds International de Développement Agricole", acronym: "FIDA", slug: "fida", kind: "partenaire" },
  { name: "Banque Mondiale", acronym: "BM", slug: "banque-mondiale", kind: "partenaire" },
  { name: "Agence Française de Développement", acronym: "AFD", slug: "afd", kind: "partenaire" },
  { name: "Communauté Économique et Monétaire de l'Afrique Centrale", acronym: "CEMAC", slug: "cemac", kind: "cemac" },
  { name: "Heifer International Cameroun", acronym: "HEIFER", slug: "heifer", kind: "ong" },
  { name: "SNV Organisation Néerlandaise de Développement", acronym: "SNV", slug: "snv", kind: "ong" },
] as const;

export function slugify(input: string) {
  return input
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 60);
}
