// Référentiels du module Équipements (cahier de cadrage AgroConnect).
export const EQUIP_CATEGORIES = [
  { id: "production", letter: "A", label: "Production agricole", icon: "🌱" },
  { id: "mesure", letter: "B", label: "Sol, mesure et climat", icon: "🌡️" },
  { id: "recolte", letter: "C", label: "Récolte et post-récolte", icon: "🌾" },
  { id: "cacao", letter: "D", label: "Cacao", icon: "🍫" },
  { id: "transformation", letter: "E", label: "Transformation agroalimentaire", icon: "⚙️" },
  { id: "huilerie", letter: "F", label: "Huilerie", icon: "🫒" },
  { id: "fruits", letter: "G", label: "Fruits et boissons", icon: "🍍" },
  { id: "boulangerie", letter: "H", label: "Boulangerie et pâtisserie", icon: "🥖" },
  { id: "packaging", letter: "I", label: "Packaging / conditionnement", icon: "📦" },
] as const;

export const NEED_TYPES = [
  { id: "production", label: "Production" },
  { id: "mesure", label: "Mesure" },
  { id: "post_recolte", label: "Récolte / post-récolte" },
  { id: "transformation", label: "Transformation" },
  { id: "conditionnement", label: "Conditionnement" },
];

export const EQUIP_STATUS: Record<string, string> = {
  brouillon: "Brouillon", publie: "Publié", indisponible: "Indisponible", archive: "Archivé",
};
export const QUOTE_STATUS: Record<string, string> = {
  nouvelle: "Nouvelle", en_traitement: "En traitement", devis_envoye: "Devis envoyé",
  acceptee: "Acceptée", refusee: "Refusée", cloturee: "Clôturée",
};
export const SUPPLIER_STATUS: Record<string, string> = { actif: "Actif", inactif: "Inactif", a_verifier: "À vérifier" };
export const AVAILABILITY: Record<string, string> = {
  en_stock: "En stock", sur_commande: "Sur commande", indisponible: "Indisponible",
};

/** Parcours « besoin → équipements » pensés pour les coopératives (§11). */
export const NEED_JOURNEYS = [
  { q: "Je veux transformer mon arachide en huile", category: "huilerie" },
  { q: "Je veux réduire les pertes après récolte", category: "recolte" },
  { q: "Je veux transformer mon manioc", search: "manioc" },
  { q: "Je veux mieux conditionner mes produits", category: "packaging" },
  { q: "Je veux mesurer l'état de mon sol", category: "mesure" },
  { q: "Je veux transformer mon cacao", category: "cacao" },
];

export const catLabel = (id?: string | null) => EQUIP_CATEGORIES.find((c) => c.id === id)?.label ?? id ?? "";
export const PLACEHOLDER_IMG = "/placeholder.svg";
export const equipImg = (e: { images?: string[] | null }) => e.images?.[0] || "";
