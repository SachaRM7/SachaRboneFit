import { it, expect } from "vitest";
import { familleDirecte, suiviDirect } from "./direct";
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
it("compte les cycles complets sans doubler une extension maintenue", () => {
  const suivi = suiviDirect(20);
  const compte = [...cycle, ...cycle, ...cycle.slice(-2)].map(
    (f, i) => suivi.ajouter({ ...f, t: i / 10 }, 240, 200).total,
  );
  expect(compte.slice(0, 10)).toEqual(Array(10).fill(0));
  expect(compte.at(-1)).toBe(2);
});
it("une coupure, une rotation ou un membre hors champ interrompt la répétition", () => {
  for (const raison of ["pause", "temps", "rotation", "perte"]) {
    const suivi = suiviDirect(20);
    const resultat = cycle.map((f, i) => {
      if (i === 5 && raison === "pause") suivi.couper();
      return suivi.ajouter(
        {
          t: f.t + (i >= 5 && raison === "temps" ? 1 : 0),
          p: i === 5 && raison === "perte" ? [] : f.p,
        },
        i >= 5 && raison === "rotation" ? 300 : 240,
        200,
      );
    });
    expect(resultat.at(-1)?.total).toBe(0);
  }
});
it("les variantes inclinées et lestées ne déclenchent pas le suivi des pompes au sol", () => {
  expect(familleDirecte("push-up")).toBe(20);
  expect(familleDirecte("street-0")).toBeUndefined();
  expect(familleDirecte("street-38")).toBeUndefined();
});
