import base from "./base.json";
import { CORRESPONDANCES_MOVEKIT } from "./correspondances";

/** Données MoveKit (https://movekit.com), CC BY 4.0. Voir ATTRIBUTION.md. */
export type ExerciceMoveKit = (typeof base)[number];
export const BASE_MOVEKIT: readonly ExerciceMoveKit[] = base;

const parSlug = new Map(base.map((e) => [e.slug, e]));

export function moveKitPour(
  slug: string | null | undefined,
): ExerciceMoveKit | null {
  if (!slug || !Object.hasOwn(CORRESPONDANCES_MOVEKIT, slug)) return null;
  return parSlug.get(CORRESPONDANCES_MOVEKIT[slug]!) ?? null;
}

/** L'exercice de la base MoveKit qui porte exactement ce slug. */
export const exerciceMoveKit = (slug: string) => parSlug.get(slug) ?? null;

const normaliser = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const index = new Map(
  base.map((e) => [
    e.slug,
    normaliser(
      [e.nom, e.nomAnglais, ...e.alias, ...e.muscles, ...e.materiel].join(" "),
    ),
  ]),
);

export function chercherMoveKit(filtres: {
  q?: string;
  muscle?: string;
  materiel?: string;
}): ExerciceMoveKit[] {
  const termes = normaliser(filtres.q ?? "").split(/\s+/).filter(Boolean);
  return base.filter(
    (e) =>
      termes.every((t) => index.get(e.slug)!.includes(t)) &&
      (!filtres.muscle || e.muscles.includes(filtres.muscle)) &&
      (!filtres.materiel || e.materiel.includes(filtres.materiel)),
  );
}

const distinctes = (valeurs: string[]) =>
  [...new Set(valeurs)].sort((a, b) => a.localeCompare(b, "fr"));
export const MUSCLES_MOVEKIT = distinctes(base.flatMap((e) => e.muscles));
export const MATERIELS_MOVEKIT = distinctes(base.flatMap((e) => e.materiel));

export const pageMoveKit = (slug: string) =>
  `https://movekit.com/exercises/${slug}`;
