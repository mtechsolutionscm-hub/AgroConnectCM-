import { describe, expect, it } from 'vitest';
import { minimumOrderError } from './order-minimum';

describe('listing minimum changes propagate to checkout', () => {
  it('blocks an existing quantity after an admin raises the minimum', () => {
    const item = { quantity: 2, listings: { title: 'Maïs', min_order_qty: 2 } };
    expect(minimumOrderError([item])).toBeNull();
    item.listings.min_order_qty = 5;
    expect(minimumOrderError([item])).toBe('Commande minimum pour « Maïs » : 5');
  });
  it('accepts the exact seller minimum and rejects one less', () => {
    expect(minimumOrderError([{ quantity: 5, listings: { min_order_qty: 5 } }])).toBeNull();
    expect(minimumOrderError([{ quantity: 4, listings: { min_order_qty: 5 } }])).not.toBeNull();
  });
});
