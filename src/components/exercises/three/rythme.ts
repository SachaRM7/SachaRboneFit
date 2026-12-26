import type { Tempo } from "@/lib/engine/execution";

/** Une répétition complète, en secondes, selon le tempo de la fiche. */
export function rythme(tempo: Tempo | null, premier: "excentrique" | "concentrique") {
  const t = tempo ?? { excentrique: 2, pauseEtire: 0.4, concentrique: 1.4, pauseContracte: 0.4 };
  const exc = Math.max(0.6, t.excentrique), con = Math.max(0.6, t.concentrique);
  const phases = premier === "excentrique"
    ? [exc, t.pauseEtire + 0.12, con, t.pauseContracte + 0.25]
    : [con, t.pauseContracte + 0.12, exc, t.pauseEtire + 0.25];
  const total = phases.reduce((a, b) => a + b, 0);
  // Bornée : hors de [0, 1], la courbe s'envole et plie le corps à l'envers.
  const doux = (v: number) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x); };
  return {
    total,
    avancement(phase: number) {
      let s = phase * total;
      if (s < phases[0]!) return doux(s / phases[0]!);
      s -= phases[0]!;
      if (s < phases[1]!) return 1;
      s -= phases[1]!;
      return s < phases[2]! ? doux(1 - s / phases[2]!) : 0;
    },
  };
}

/**
 * Le temps écoulé entre deux images, en secondes.
 *
 * L'horodatage de la première image est celui du DÉBUT de l'image : après un
 * chargement qui a retenu le fil principal, il précède l'instant où le lecteur
 * a été créé. L'écart est alors négatif, parfois de plusieurs secondes — le
 * mouvement remontait le temps et sortait de sa course.
 */
export const pas = (maintenant: number, avant: number) => Math.min(0.05, Math.max(0, (maintenant - avant) / 1000));
