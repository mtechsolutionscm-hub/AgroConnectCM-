export const fcfa = (n: number) =>
  new Intl.NumberFormat("fr-FR").format(Math.round(n)) + " FCFA";

export const dateShort = (d: string | Date) =>
  new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

export const CATEGORIES = [
  "Fruits",
  "Céréales",
  "Légumineuses",
  "Tubercules",
  "Maraîchage",
  "Cultures de rente",
  "Élevage",
  "Pêche",
  "Apiculture",
  "Transformés",
  "Épices",
  "Semences",
  "Engrais biologiques",
  "Engrais minéraux",
  "Biopesticides",
] as const;

export type Category = (typeof CATEGORIES)[number];

// Categories that render the livestock (animal vivant) subform
export const LIVESTOCK_CATEGORY = "Élevage" as const;

export const LIVESTOCK_SPECIES = [
  "Bovin", "Ovin", "Caprin", "Volaille", "Lapin", "Porcin", "Autre",
] as const;

export const LIVESTOCK_PURPOSES = [
  "Reproduction", "Élevage", "Viande", "Lait", "Ponte",
] as const;

export type LivestockDetails = {
  species?: string;
  race?: string;
  sex?: "M" | "F" | "";
  age?: string;             // free text: "2 ans", "6 mois"
  weight_kg?: number;
  height_cm?: number;
  health_status?: string;
  vaccinated?: boolean;
  vaccine_book?: boolean;
  dewormed?: boolean;
  purpose?: string;
  yield_note?: string;      // ex "5 L de lait/jour" ou "12 œufs/semaine"
  region?: string;
  department?: string;
  commune?: string;
  delivery_available?: boolean;
};

export const fmtWeight = (kg: number) => {
  const n = Number(kg);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return n >= 1 ? `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`
                : `${Math.round(n * 1000)} g`;
};

// Delivery fee tier row (per agency)
export type FeeTier = { max_kg: number; fee_fcfa: number };

// Given a sorted-by-max_kg tier list, return the fee for a given weight.
// If no tier matches, returns null so caller falls back to base_fee_fcfa.
export function pickTierFee(tiers: FeeTier[] | null | undefined, weightKg: number): number | null {
  if (!Array.isArray(tiers) || tiers.length === 0) return null;
  const sorted = [...tiers]
    .filter((t) => t && Number.isFinite(Number(t.max_kg)) && Number.isFinite(Number(t.fee_fcfa)))
    .sort((a, b) => Number(a.max_kg) - Number(b.max_kg));
  for (const t of sorted) {
    if (weightKg <= Number(t.max_kg)) return Math.max(0, Math.round(Number(t.fee_fcfa)));
  }
  // Beyond last tier — use the last tier's fee (linear cap)
  return Math.max(0, Math.round(Number(sorted[sorted.length - 1].fee_fcfa)));
}
