/**
 * Régénère src/lib/movekit/base.json : npx tsx src/scripts/importer-movekit.ts [version]
 *
 * Ne prend que les métadonnées ouvertes de MoveKit (CC BY 4.0). Les vidéos, les
 * images et les consignes de coaching sont hors de cette licence : rien de tout
 * cela n'est téléchargé ni recopié ici.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const version = process.argv[2] ?? "1.0.20261222";
const racine = `https://cdn.jsdelivr.net/gh/movekit-dev/exercise-database@${version}/data`;

const source = z.object({
  exercises: z.array(
    z.object({
      slug: z.string().regex(/^[a-z0-9-]+$/),
      name: z.string(),
      aliases: z.array(z.string()).nullish(),
      primaryMuscles: z.array(z.string()),
      secondaryMuscles: z.array(z.string()).nullish(),
      equipment: z.array(z.string()),
      movementPattern: z.array(z.string()),
      difficulty: z.string(),
    }),
  ),
});
const traduction = z.object({
  muscles: z.record(z.string(), z.string()),
  equipment: z.record(z.string(), z.string()),
  movementPatterns: z.record(z.string(), z.string()),
  difficulties: z.record(z.string(), z.string()),
  exercises: z.record(
    z.string(),
    z.object({
      name: z.string(),
      aliases: z.array(z.string()).optional(),
      description: z.string().optional(),
    }),
  ),
});

async function lire(chemin: string): Promise<unknown> {
  const reponse = await fetch(`${racine}/${chemin}`);
  if (!reponse.ok) throw new Error(`${chemin} : HTTP ${reponse.status}`);
  return reponse.json();
}

async function main() {
  const { exercises } = source.parse(await lire("exercises.json"));
  const fr = traduction.parse(await lire("i18n/fr.json"));
  const base = exercises
    .map((e) => {
      const t = fr.exercises[e.slug];
      return {
        slug: e.slug,
        nom: t?.name ?? e.name,
        nomAnglais: e.name,
        alias: [...new Set([...(t?.aliases ?? []), ...(e.aliases ?? [])])],
        // Quatorze exercices n'ont pas encore de traduction chez MoveKit.
        description: t?.description ?? null,
        muscles: e.primaryMuscles.map((m) => fr.muscles[m] ?? m),
        secondaires: (e.secondaryMuscles ?? []).map((m) => fr.muscles[m] ?? m),
        materiel: e.equipment.map((m) => fr.equipment[m] ?? m),
        mouvement: e.movementPattern.map((m) => fr.movementPatterns[m] ?? m),
        niveau: fr.difficulties[e.difficulty] ?? e.difficulty,
      };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  // Une ligne par exercice : une mise à jour se relit dans un diff.
  await fs.writeFile(
    path.resolve("src/lib/movekit/base.json"),
    `[\n${base.map((e) => JSON.stringify(e)).join(",\n")}\n]\n`,
  );
  console.log(`${base.length} exercices importés (version ${version}).`);
}

void main().catch((erreur) => {
  console.error(erreur);
  process.exitCode = 1;
});
