import { it, expect } from "vitest";
import { mesurer, angle } from "./mesures";
const point = (x: number, y: number) => ({ x, y, visibility: 0.99 });
const cycle = [165, 165, 144, 125, 89, 80, 85, 110, 145, 162, 165].map(
  (deg, i) => {
    const p = Array.from({ length: 33 }, () => point(0, 0));
    p[11] = point(50, 50);
    p[13] = point(50, 100);
    p[15] = point(
      50 + 40 * Math.sin((deg * Math.PI) / 180),
      100 - 40 * Math.cos((deg * Math.PI) / 180),
    );
    p[23] = point(130, 70);
    p[27] = point(210, 90);
    return { p, t: i / 10 };
  },
);
it("une répétition exige un aller-retour visible et continu", () => {
  expect(mesurer(cycle, 20, 240, 200).reps).toHaveLength(1);
  expect(mesurer(cycle.slice(2), 20, 240, 200).reps).toHaveLength(0);
  expect(
    mesurer(
      cycle.map((f, i) => (i === 4 ? { ...f, p: [] } : f)),
      20,
      240,
      200,
    ).reps,
  ).toHaveLength(0);
  expect(mesurer([], 20, 240, 200).valid).toBe(0);
  expect(angle(point(2, 1), point(1, 1), point(1, 2))).toBeCloseTo(90);
});
