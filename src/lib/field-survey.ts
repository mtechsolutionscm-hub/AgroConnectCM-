// Fiche de collecte terrain AgroConnect — 10 questions.
// Stored in needs_surveys with activity = FIELD_SURVEY_TAG and this column mapping:
// q1 département · q2 filière · q3 volume · q4 services · q5 délai · choices besoins
// preferred_contact canal · agent collecteur · organization organisation.
export const FIELD_SURVEY_TAG = "fiche-terrain-10";

export const REGIONS: Record<string, string[]> = {
  Adamaoua: ["Djérem", "Faro-et-Déo", "Mayo-Banyo", "Mbéré", "Vina"],
  Centre: ["Haute-Sanaga", "Lekié", "Mbam-et-Inoubou", "Mbam-et-Kim", "Méfou-et-Afamba", "Méfou-et-Akono", "Mfoundi", "Nyong-et-Kéllé", "Nyong-et-Mfoumou", "Nyong-et-So'o"],
  Est: ["Boumba-et-Ngoko", "Haut-Nyong", "Kadey", "Lom-et-Djérem"],
  "Extrême-Nord": ["Diamaré", "Logone-et-Chari", "Mayo-Danay", "Mayo-Kani", "Mayo-Sava", "Mayo-Tsanaga"],
  Littoral: ["Moungo", "Nkam", "Sanaga-Maritime", "Wouri"],
  Nord: ["Bénoué", "Faro", "Mayo-Louti", "Mayo-Rey"],
  "Nord-Ouest": ["Boyo", "Bui", "Donga-Mantung", "Menchum", "Mezam", "Momo", "Ngo-Ketunjia"],
  Ouest: ["Bamboutos", "Haut-Nkam", "Hauts-Plateaux", "Koung-Khi", "Menoua", "Mifi", "Ndé", "Noun"],
  Sud: ["Dja-et-Lobo", "Mvila", "Océan", "Vallée-du-Ntem"],
  "Sud-Ouest": ["Fako", "Koupé-Manengouba", "Lebialem", "Manyu", "Meme", "Ndian"],
};

export const ACTOR_PROFILES = ["Producteur agricole", "Coopérative / GIC", "Acheteur / commerçant", "Transformateur", "Transporteur / logisticien", "Fournisseur d'intrants", "Institution / partenaire", "Autre acteur agricole"];
export const FILIERES = ["Maïs", "Manioc", "Cacao", "Café", "Banane plantain", "Riz", "Arachide", "Haricot", "Pomme de terre", "Oignon", "Tomate", "Huile de palme", "Élevage", "Pisciculture", "Autre"];
export const UNITS = ["Tonnes", "Kg", "Sacs", "Litres", "Hectares", "Têtes"];
export const NEEDS = ["Trouver des acheteurs", "Connaître les prix du marché", "Transport / livraison", "Stockage / conservation", "Accès aux intrants", "Financement agricole", "Formation agricole", "Conseils techniques / alertes climatiques", "Trouver des fournisseurs", "Suivi des commandes et paiements"];
export const SERVICES = ["Marketplace agricole", "Information sur les prix", "Mise en relation commerciale", "Logistique et transport", "Solutions de stockage", "Accès aux intrants", "AgroConnect Academy / formation", "Informations climatiques", "Services de gestion pour coopératives", "Services de données et tableaux de bord"];
export const DELAYS = ["Immédiatement", "Dans les 30 jours", "Cette saison agricole", "À moyen terme"];
export const CHANNELS = ["WhatsApp", "Appel téléphonique", "SMS", "Visite terrain", "E-mail"];

/** Converts the JSON produced by the field demo into form values. */
export function fromDemoJson(j: any) {
  const pick = (list: string[], v: string) => list.find((x) => x.toLowerCase().startsWith(String(v || "").toLowerCase())) ?? "";
  return {
    region: j.region ?? "", departement: j.departement ?? "", localite: j.localite ?? "",
    profil: pick(ACTOR_PROFILES, j.profil), organisation: j.organisation ?? "",
    filiere: j.filiere ?? "", quantite: String(j.quantite ?? ""), unite: j.unite || "Tonnes",
    besoins: (j.besoins ?? []).filter((b: string) => NEEDS.includes(b)),
    services: (j.services ?? []).filter((s: string) => SERVICES.includes(s)),
    delai: pick(DELAYS, j.delai), canal: pick(CHANNELS, j.canal), collecteur: j.collecteur ?? "",
    autorisationSuivi: !!j.autorisationSuivi,
  };
}
