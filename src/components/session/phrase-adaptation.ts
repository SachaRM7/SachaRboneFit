import type { ExercicePrescrit } from "./types";
import { estUneMontee } from "./motif-progression";

/** Les raisons du moteur (« Sommeil 4h → -25% »), dites comme on parle. */
const CAUSES: [RegExp, string][] = [
  [/sommeil/i, "ton sommeil"],
  [/je[uû]ne/i, "ton jeûne"],
  [/shift/i, "tes horaires"],
];

/**
 * Ce que la préparation a changé, en une phrase courte. `null` si rien n'a bougé.
 *
 * On nomme ce qui a RÉELLEMENT changé : le moteur ajuste le volume, pas
 * l'intensité, et une séance intacte ne se dit pas « adaptée ».
 */
export function phraseAdaptation({ volumeAjustePct, volumeAjusteRaison, exercices }: {
  volumeAjustePct?: number | null;
  volumeAjusteRaison?: string | null;
  exercices: Pick<ExercicePrescrit, "raisonSubstitution" | "motifProgression">[];
}): string | null {
  if (volumeAjustePct) {
    const causes = CAUSES.filter(([motif]) => motif.test(volumeAjusteRaison ?? "")).map(([, texte]) => texte);
    if (causes.length === 0) return `Volume réduit de ${Math.abs(volumeAjustePct)} %`;
    const fin = causes.pop()!;
    return `Volume ajusté à ${causes.length ? `${causes.join(", ")} et ` : ""}${fin}`;
  }
  const remplaces = exercices.filter((e) => e.raisonSubstitution).length;
  if (remplaces) return `${remplaces} exercice${remplaces > 1 ? "s remplacés" : " remplacé"} pour cette salle`;
  const montees = exercices.filter((e) => estUneMontee(e.motifProgression)).length;
  if (montees) return `${montees} charge${montees > 1 ? "s" : ""} en hausse`;
  return null;
}
