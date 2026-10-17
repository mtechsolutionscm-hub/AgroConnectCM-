import { describe, it, expect } from "vitest";
import { unitPriceFor, lowestPrice } from "./pricing";

const l = { price_cfa: 1000, price_tiers: [{ min_qty: 50, price_cfa: 900 }, { min_qty: 10, price_cfa: 950 }] };

describe("tarifs dégressifs", () => {
  it("prix de base sous le premier palier", () => expect(unitPriceFor(l, 9)).toBe(1000));
  it("palier 10+", () => expect(unitPriceFor(l, 10)).toBe(950));
  it("palier 50+", () => expect(unitPriceFor(l, 120)).toBe(900));
  it("à partir de", () => expect(lowestPrice(l)).toBe(900));
});
