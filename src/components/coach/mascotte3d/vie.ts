import type { Evenement } from "./regie";

/**
 * LE FIL ENTRE L'APPLICATION ET SON COACH.
 *
 * Un écran dit ce qui vient de se passer ; la mascotte présente réagit. Ce module
 * ne charge aucune 3D : l'appeler ne coûte rien quand personne n'écoute.
 *
 * Un geste précède souvent un changement d'écran (démarrer, enregistrer). Si
 * aucune mascotte n'est visible à cet instant, la prochaine à paraître le reprend.
 */
const RATTRAPAGE = 8000;
const oreilles = new Set<(e: Evenement) => boolean>();
let enAttente: { e: Evenement; a: number } | null = null;

/** `f` rend vrai si elle a réagi. */
export function abonner(f: (e: Evenement) => boolean) { oreilles.add(f); return () => { oreilles.delete(f); }; }
export function signalerAuCoach(e: Evenement) {
  let entendu = false; for (const f of [...oreilles]) if (f(e)) entendu = true;
  enAttente = entendu ? null : { e, a: Date.now() };
}
export function rattraper(): Evenement | null { const x = enAttente; enAttente = null; return x && Date.now() - x.a < RATTRAPAGE ? x.e : null; }
