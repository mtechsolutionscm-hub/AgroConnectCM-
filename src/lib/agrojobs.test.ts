import { describe, it, expect } from "vitest";
import { weightedScore, FOCAL_CRITERIA } from "./agrojobs";

describe("grille points focaux", () => {
  it("pondérations totalisent 100 %", () => {
    expect(FOCAL_CRITERIA.reduce((s, c) => s + c.weight, 0)).toBe(100);
  });
  it("10/10 partout donne 100", () => {
    expect(weightedScore(FOCAL_CRITERIA, Object.fromEntries(FOCAL_CRITERIA.map((c) => [c.id, 10])))).toBe(100);
  });
  it("seule la mobilisation à 10 donne 25", () => {
    expect(weightedScore(FOCAL_CRITERIA, { mobilisation: 10 })).toBe(25);
  });
});
