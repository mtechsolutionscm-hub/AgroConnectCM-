export type MinimumCartItem = { quantity: number; listings: { title?: string; min_order_qty?: number | null } | null };

export function minimumQuantity(value?: number | null): number {
  return Number.isFinite(value) && Number(value) >= 1 ? Number(value) : 1;
}

export function minimumOrderError(items: MinimumCartItem[]): string | null {
  for (const item of items) {
    if (!item.listings) return "Un produit du panier n’est plus disponible.";
    const minimum = minimumQuantity(item.listings.min_order_qty);
    if (item.quantity < minimum) return `Commande minimum pour « ${item.listings.title ?? "Produit"} » : ${minimum}`;
  }
  return null;
}