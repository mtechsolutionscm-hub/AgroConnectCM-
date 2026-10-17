export type PriceTier = { min_qty: number; price_cfa: number };

export function parseTiers(raw: unknown): PriceTier[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t: any) => ({ min_qty: Number(t?.min_qty), price_cfa: Number(t?.price_cfa) }))
    .filter((t) => t.min_qty > 1 && t.price_cfa > 0)
    .sort((a, b) => a.min_qty - b.min_qty);
}

/** Prix unitaire selon la quantité : palier le plus élevé atteint, sinon prix de base. */
export function unitPriceFor(
  l: { price_cfa: number; price_tiers?: unknown } | null | undefined,
  qty: number,
): number {
  if (!l) return 0;
  let price = l.price_cfa;
  for (const t of parseTiers(l.price_tiers)) if (qty >= t.min_qty) price = t.price_cfa;
  return price;
}

/** Prix le plus bas affichable (« à partir de »). */
export function lowestPrice(l: { price_cfa: number; price_tiers?: unknown }): number {
  return Math.min(l.price_cfa, ...parseTiers(l.price_tiers).map((t) => t.price_cfa));
}
