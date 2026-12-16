import type { Frame } from "./capture";
import { mesurer, familles, type Famille, type Cycle } from "./mesures";

// Les identifiants sont ceux du catalogue Fit, variantes comprises.
export function familleDirecte(slug?: string | null): Famille | undefined {
  switch (slug) {
    case "push-up":
      return 20;
    case "street-2":
      return 2;
    case "pull-up":
      return 7;
    case "dip":
      return 15;
  }
}

// Une fenêtre par cycle, un seul côté du corps et une horloge en secondes.
// Ni les frames vidéo ni les points ne quittent le navigateur.
export function suiviDirect(id: Famille) {
  let segment: Frame[] = [];
  let cote: number | undefined;
  let taille = "";
  let ecarts = 0;
  let total = 0;
  let dernier: Cycle | null = null;
  const spec = familles[id];
  function couper() {
    segment = [];
    cote = undefined;
    ecarts = 0;
  }
  function ajouter(frame: Frame, w: number, h: number) {
    const avant = segment.at(-1);
    const dimensions = w + "x" + h;
    if (
      taille !== dimensions ||
      (avant && (frame.t - avant.t > 0.21 || frame.t <= avant.t))
    )
      couper();
    taille = dimensions;
    segment.push(frame);
    while (segment.length > 200 || frame.t - segment[0]!.t > 16)
      segment.shift();
    const analyse = mesurer(segment, id, w, h, cote);
    const observation = analyse.samples.at(-1);
    const cycle = analyse.reps.at(-1);
    let indication = frame.p.length
      ? "Ajuste le cadrage de profil"
      : "Place-toi dans le cadre";
    if (id === 7 && frame.p.length)
      indication = "Garde les mains et le bassin visibles";
    if (!observation) couper();
    else {
      cote = analyse.side;
      ecarts =
        observation.alignment != null && observation.alignment < 155
          ? ecarts + 1
          : 0;
      indication =
        ecarts >= 5
          ? "Vérifie l’alignement du bassin"
          : observation.deg >= spec.haut
            ? "Position de départ visible"
            : observation.deg <= spec.bas
              ? "Flexion visible"
              : "Mouvement suivi";
      if (cycle) {
        dernier = cycle;
        total++;
        // Garder les deux repères d'extension pour le cycle suivant.
        segment = segment.slice(-2);
      }
    }
    return {
      analyse,
      observation,
      total,
      dernier,
      indication,
      nouveau: !!cycle,
    };
  }
  return { ajouter, couper };
}
