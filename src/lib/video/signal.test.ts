import { expect, it } from "vitest";
import { semaine } from "@/lib/street/fit";
import { maintien, proposition } from "./signal";
import { version } from "./mesures";
const now = Date.now();
const mesures = {
  confidence: "exploitable" as const,
  repetitions: 5,
  coefficient: 25,
  amplitude: 78,
  ecart: 10,
  coverage: 0.97,
};
const signal = {
  mesures,
  applique: true,
  version,
  mouvement: 2,
  createdAt: new Date(now),
};
it("un mauvais cadrage, une autre grille ou l’absence de consentement n’altèrent pas le plan", () => {
  expect(proposition({ ...mesures, confidence: "limitée" })).toBeNull();
  expect(proposition({ ...mesures, repetitions: 2 })).toBeNull();
  expect(maintien({ ...signal, version: "avant" }, now)).toBeNull();
  expect(maintien({ ...signal, applique: false }, now)).toBeNull();
  expect(maintien(signal, now + 15 * 86400000)).toBeNull();
  expect(maintien(signal, now)).toBeTruthy();
});
it("une proposition acceptée ne crée aucune performance et reste réversible", () => {
  const data = {
    profile: {},
    days: {},
    stage: 0,
    log: [2, 4].map((t) => ({
      date: now - t * 86400000,
      logs: [1, 2].map(() => ({
        eid: 2,
        count: 4,
        unit: "rep",
        quality: "Propre",
        pain: false,
        rir: 3,
        rpe: 6,
        kg: 0,
      })),
    })),
  };
  const plan = (enabled: boolean) =>
    semaine(data, 1, now, [{ ...signal, applique: enabled }]);
  const original = plan(false),
    adjusted = plan(true);
  const squat = (p: typeof original) =>
    p.plans[0]!.items.find((x) => x.eid === 2);
  expect(squat(adjusted)?.range).toBe("4");
  expect(squat(original)?.range).toBe("5");
  expect(plan(false)).toEqual(original);
  expect(data.log).toHaveLength(2);
  expect(adjusted.progress.qualified).toBe(false);
});
