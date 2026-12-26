import { describe, expect, it } from "vitest";
import { pas, rythme } from "./rythme";

describe("le rythme du lecteur 3D", () => {
  const tempos = [null, [3, 0, 1, 1], [3, 0, 1, 0], [0, 0, 0, 0], [5, 2, 1, 3]]
    .map((t) => t && { excentrique: t[0]!, pauseEtire: t[1]!, concentrique: t[2]!, pauseContracte: t[3]! });

  it("le geste ne sort jamais de sa course, même si l'horloge recule", () => {
    for (const tempo of tempos) for (const premier of ["excentrique", "concentrique"] as const) {
      const r = rythme(tempo, premier);
      for (let phase = -3; phase <= 3; phase += 0.01) {
        const u = r.avancement(phase);
        expect(u).toBeGreaterThanOrEqual(0);
        expect(u).toBeLessThanOrEqual(1);
      }
      expect(r.avancement(0)).toBe(0);
    }
  });

  it("une première image horodatée avant la création ne fait pas remonter le temps", () => {
    expect(pas(1000, 4200)).toBe(0);
    expect(pas(1016, 1000)).toBeCloseTo(0.016);
    expect(pas(9000, 1000)).toBe(0.05);
  });
});
