/**
 * Découpage administratif du Cameroun (10 régions, 58 départements) et
 * nomenclature officielle des échelons institutionnels (MINADER & apparentés).
 */

export type HierarchyLevel = "national" | "regional" | "departmental" | "local";

export const HIERARCHY_LEVELS: {
  id: HierarchyLevel;
  label: string;
  short: string;
  description: string;
  canCreate: HierarchyLevel[];
}[] = [
  {
    id: "national",
    label: "Cabinet du Ministre / Administration centrale",
    short: "National",
    description: "Ministre, Secrétaire Général, Directeur de Cabinet, Inspecteurs généraux",
    canCreate: ["national", "regional", "departmental", "local"],
  },
  {
    id: "regional",
    label: "Délégation Régionale",
    short: "Régional",
    description: "Délégué Régional et bureau régional (statistiques, régulation, coopératives)",
    canCreate: ["regional", "departmental", "local"],
  },
  {
    id: "departmental",
    label: "Délégation Départementale",
    short: "Départemental",
    description: "Délégué Départemental et chargés d’enquêtes de terrain",
    canCreate: ["departmental", "local"],
  },
  {
    id: "local",
    label: "Poste agricole / Agent de terrain",
    short: "Local",
    description: "Chefs de postes agricoles d’arrondissement, enquêteurs de mercuriale",
    canCreate: [],
  },
];

export function levelLabel(level: string) {
  return HIERARCHY_LEVELS.find((l) => l.id === level)?.short ?? level;
}

export function canCreateLevels(level: string): HierarchyLevel[] {
  return HIERARCHY_LEVELS.find((l) => l.id === level)?.canCreate ?? [];
}

/** Titres officiels proposés par échelon. */
export const OFFICIAL_TITLES: Record<HierarchyLevel, string[]> = {
  national: [
    "Ministre",
    "Secrétaire Général",
    "Directeur de Cabinet",
    "Inspecteur Général",
    "Conseiller Technique",
    "Directeur Central",
  ],
  regional: [
    "Délégué Régional",
    "Chef de Service Régional des Enquêtes et Statistiques",
    "Chef de Service Régional de la Régulation",
    "Chargé des Coopératives",
  ],
  departmental: [
    "Délégué Départemental",
    "Chargé d’Enquêtes Départemental",
    "Chargé de la Protection Phytosanitaire",
  ],
  local: [
    "Chef de Poste Agricole",
    "Agent de Vulgarisation",
    "Enquêteur de Mercuriale",
  ],
};

export const CAMEROON_REGIONS = [
  "Adamaoua", "Centre", "Est", "Extrême-Nord", "Littoral",
  "Nord", "Nord-Ouest", "Ouest", "Sud", "Sud-Ouest",
] as const;

export const CAMEROON_DEPARTMENTS: Record<string, string[]> = {
  Adamaoua: ["Djérem", "Faro-et-Déo", "Mayo-Banyo", "Mbéré", "Vina"],
  Centre: [
    "Haute-Sanaga", "Lekié", "Mbam-et-Inoubou", "Mbam-et-Kim", "Méfou-et-Afamba",
    "Méfou-et-Akono", "Mfoundi", "Nyong-et-Kéllé", "Nyong-et-Mfoumou", "Nyong-et-So'o",
  ],
  Est: ["Boumba-et-Ngoko", "Haut-Nyong", "Kadey", "Lom-et-Djérem"],
  "Extrême-Nord": [
    "Diamaré", "Logone-et-Chari", "Mayo-Danay", "Mayo-Kani",
    "Mayo-Sava", "Mayo-Tsanaga",
  ],
  Littoral: ["Moungo", "Nkam", "Sanaga-Maritime", "Wouri"],
  Nord: ["Bénoué", "Faro", "Mayo-Louti", "Mayo-Rey"],
  "Nord-Ouest": ["Boyo", "Bui", "Donga-Mantung", "Menchum", "Mezam", "Momo", "Ngo-Ketunjia"],
  Ouest: [
    "Bamboutos", "Haut-Nkam", "Hauts-Plateaux", "Koung-Khi", "Menoua",
    "Mifi", "Ndé", "Noun",
  ],
  Sud: ["Dja-et-Lobo", "Mvila", "Océan", "Vallée-du-Ntem"],
  "Sud-Ouest": ["Fako", "Koupé-Manengouba", "Lebialem", "Manyu", "Meme", "Ndian"],
};

/** Titres adaptés au type d'institution (ministère, ONG, partenaire…). */
const NON_GOV_TITLES: Record<HierarchyLevel, string[]> = {
  national: ["Directeur Pays / Représentant", "Coordonnateur National", "Chargé de Programme", "Responsable Suivi-Évaluation", "Responsable Administratif et Financier"],
  regional: ["Coordonnateur Régional", "Chef d’Antenne Régionale", "Chargé de Projet Régional"],
  departmental: ["Superviseur Départemental", "Animateur Départemental"],
  local: ["Agent de Terrain", "Animateur Communautaire", "Facilitateur Local"],
};

export function titlesFor(kind: string | null | undefined, level: HierarchyLevel): string[] {
  if (!kind || ["ministere", "agence", "collectivite"].includes(kind)) return OFFICIAL_TITLES[level];
  return NON_GOV_TITLES[level];
}

export function isGovernmentKind(kind: string | null | undefined) {
  return !kind || ["ministere", "agence", "collectivite"].includes(kind);
}
