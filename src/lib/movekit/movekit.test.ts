import { describe, expect, it } from "vitest";
import {
  apercusAutorises,
  BASE_MOVEKIT,
  chercherMoveKit,
  moveKitPour,
} from ".";
import { CORRESPONDANCES_MOVEKIT } from "./correspondances";
import { CATALOGUE_PAR_SLUG } from "../referentiels/catalogue";
import { parSlug as street } from "../street/fit";

describe("base MoveKit", () => {
  it("contient les 711 exercices, sans doublon ni média recopié", () => {
    expect(BASE_MOVEKIT).toHaveLength(711);
    expect(new Set(BASE_MOVEKIT.map((e) => e.slug)).size).toBe(711);
    expect(JSON.stringify(BASE_MOVEKIT)).not.toMatch(/previews\.|\.mp4|\.webp/);
  });

  it("relie des exercices qui existent des deux côtés", () => {
    for (const slug of Object.keys(CORRESPONDANCES_MOVEKIT)) {
      expect(CATALOGUE_PAR_SLUG.has(slug) || street.has(slug), slug).toBe(true);
      expect(moveKitPour(slug), slug).not.toBeNull();
    }
  });

  it("garde le même matériel que le catalogue", () => {
    const attendu: Record<string, string[]> = {
      barre: ["Barre", "Support landmine"],
      halteres: ["Haltères"],
      machine: ["Machine"],
      poulie: ["Poulie"],
      kettlebell: ["Kettlebell"],
      poids_du_corps: ["Poids du corps", "Barre de traction"],
      disque: ["Disque de musculation"],
    };
    for (const slug of Object.keys(CORRESPONDANCES_MOVEKIT)) {
      const fiche = CATALOGUE_PAR_SLUG.get(slug);
      if (!fiche) continue;
      const materiel = moveKitPour(slug)!.materiel;
      expect(
        attendu[fiche.equipement]!.some((m) => materiel.includes(m)),
        `${slug} [${fiche.equipement}] → ${materiel.join(", ")}`,
      ).toBe(true);
    }
  });

  it("ne devine rien pour un exercice sans équivalent", () => {
    for (const slug of ["ez-bar-curl", "constructor", "inconnu", null, undefined])
      expect(moveKitPour(slug)).toBeNull();
  });
});

describe("recherche", () => {
  it("ignore les accents, l'ordre des mots et la langue", () => {
    const slugs = (q: string) => chercherMoveKit({ q }).map((e) => e.slug);
    expect(slugs("bench barbell press")).toContain("barbell-bench-press");
    expect(slugs("epaules halteres")).toEqual(slugs("Haltères Épaules"));
    expect(chercherMoveKit({})).toHaveLength(711);
  });
  it("combine muscle et matériel", () => {
    const r = chercherMoveKit({ muscle: "Biceps", materiel: "Poulie" });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((e) => e.muscles.includes("Biceps") && e.materiel.includes("Poulie"))).toBe(true);
  });
});

describe("aperçus filigranés", () => {
  it("sont coupés en production", () => {
    expect(apercusAutorises({ VERCEL_ENV: "production", NODE_ENV: "production" })).toBe(false);
    expect(apercusAutorises({ NODE_ENV: "production" })).toBe(false);
    expect(apercusAutorises({})).toBe(false);
  });
  it("sont permis en préproduction et en développement", () => {
    expect(apercusAutorises({ VERCEL_ENV: "preview", NODE_ENV: "production" })).toBe(true);
    expect(apercusAutorises({ NODE_ENV: "development" })).toBe(true);
  });
});
