import type { EtatVisuelMascotte } from "@/lib/coach/mascotte-assets";

/**
 * LA RÉGIE DU COACH — quelle animation, quelle expression, quand cligner.
 *
 * Fonctions pures : le lecteur 3D les interroge à chaque image, les tests aussi.
 * Le choix de l'état reste aux résolveurs ; ici on ne fait que le jouer.
 */
export type Emotion = "neutre" | "joyeux" | "euphorique" | "satisfait" | "determine" | "pensif" | "malin" | "attentif" | "curieux" | "concentre" | "serein" | "clin" | "surpris" | "inquiet" | "endormi" | "coeurs";
export type Geste = "salut" | "hochement" | "saut" | "surprise";
export type Etat3D = EtatVisuelMascotte;

export const EMOTION_ETAT: Record<Etat3D, Emotion> = {
  analyse: "pensif", technique: "malin", planification: "curieux", training: "determine", attention: "neutre", repos: "serein",
  encouragement: "clin", progres: "euphorique", calibration: "concentre", debrief: "satisfait", intervention: "curieux", ready: "joyeux", beast: "euphorique",
};
export const EMOTION_GESTE: Record<Geste, Emotion> = { salut: "joyeux", hochement: "satisfait", saut: "euphorique", surprise: "surpris" };
/** Les yeux déjà fermés ne clignent pas ; le clin d'œil ne ferme que l'autre. */
const FERMES: Partial<Record<Emotion, "deux" | "gauche">> = { joyeux: "deux", euphorique: "deux", satisfait: "deux", serein: "deux", endormi: "deux", coeurs: "deux", clin: "gauche" };
export const oeilCligne = (e: Emotion, oeil: "gauche" | "droit") => FERMES[e] !== "deux" && FERMES[e] !== oeil;

/** Ce que l'athlète vient de faire, vu par le Coach. Des faits déjà établis par l'écran, jamais déduits ici. */
export type Evenement = "seance_demarree" | "serie_validee" | "repos_atteint" | "coach_repond" | "coach_en_panne" | "changement_applique" | "seance_enregistree";
export interface Reaction { geste?: Geste; emotion?: Emotion; duree?: number }
/** Un geste franc pour une étape, un hochement pour le courant : quinze séries ne font pas quinze sauts. */
export const REACTIONS: Record<Evenement, Reaction> = {
  seance_demarree: { geste: "saut" }, serie_validee: { geste: "hochement" }, repos_atteint: { geste: "surprise" }, coach_repond: { geste: "hochement" },
  coach_en_panne: { emotion: "inquiet", duree: 3 }, changement_applique: { geste: "saut" }, seance_enregistree: { geste: "saut" },
};
/** Sans personne depuis un moment, il s'assoupit — jamais en séance, où il accompagne un effort ou un repos. */
export const AVANT_SOMMEIL = 45;
const PEUT_DORMIR = new Set<Etat3D>(["ready", "analyse", "planification", "technique", "debrief"]);
export const sEndort = (etat: Etat3D, sansGeste: number) => PEUT_DORMIR.has(etat) && sansGeste >= AVANT_SOMMEIL;
/** Un signal de prudence n'attend pas la fin d'un geste ; le reste, si. */
export const presse = (etat: Etat3D) => etat === "attention" || etat === "intervention";

export const FONDU = 0.38;
export const adoucir = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** Un accessoire arrive en dépassant à peine sa taille, puis se pose. */
export function apparition(t: number) { const x = Math.min(1, Math.max(0, t)); return x === 0 ? 0 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; }

const hasard = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const FERMETURE = 0.11, OUVERTURE = 0.19;
/** 0 ouvert, 1 fermé. Un clignement toutes les 2,6 à 5,4 s, parfois double. */
export function clignement(t: number) {
  if (t < 0) return 0;
  let debut = 0, n = 0;
  for (;;) { const duree = 2.6 + 2.8 * hasard(n); if (t < debut + duree) break; debut += duree; n++; }
  const pli = (u: number) => (u < 0 || u > FERMETURE + OUVERTURE ? 0 : u < FERMETURE ? adoucir(u / FERMETURE) : 1 - adoucir((u - FERMETURE) / OUVERTURE));
  const u = t - debut - 1.1; return Math.max(pli(u), hasard(n + 50) > 0.8 ? pli(u - 0.36) : 0);
}
/** Où il regarde de lui-même : de petits coups d'œil, tenus, jamais un balayage. */
export function regardLibre(t: number): [number, number] {
  const P = 2.3, n = Math.floor(t / P), cible = (k: number): [number, number] => (k % 3 === 0 ? [0, 0] : [(hasard(k + 7) - 0.5) * 0.020, (hasard(k + 19) - 0.5) * 0.010]);
  const a = cible(n - 1), b = cible(n), k = adoucir((t - n * P) / 0.16); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}
