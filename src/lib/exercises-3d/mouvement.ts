import type { Matiere, Piece, Placement } from "./accessoires";
import { add, cross, len, lerpV, mul, norm, ortho, qBase, sub, type V } from "./maths";
import { resoudre, type Cote, type Pose, type Spec } from "./squelette";

export interface Cable {
  pts: V[];
  r?: number;
  m?: Matiere;
}
export interface Charge {
  type: "barre" | "ez" | "hexa" | "halteres" | "kettlebell" | "pile" | "disques" | "lest";
  min: number;
  max: number;
  pas: number;
  defaut: number;
  /** Poids de la barre à vide, quand il y en a une. */
  barre?: number;
}
/**
 * Comment un objet suit les mains : `G`/`D` dans une main, `GD` tenu à deux mains,
 * `KG`/`KD`/`KGD` pour une charge qui pend sous la prise (kettlebell, disque),
 * `RG`/`RD` pour une kettlebell posée contre l'avant-bras.
 */
export type Tenue = "G" | "D" | "GD" | "KG" | "KD" | "KGD" | "RG" | "RD";
export interface Mouvement {
  /** Pose à l'avancement u : 0 départ, 1 fin du premier trajet (ou tour complet si `cycle`). */
  spec: (u: number) => Spec;
  cycle?: boolean;
  /** Plusieurs gestes à la suite : aucune articulation ne résume l'avancement. */
  enchaine?: boolean;
  /** Secondes pour un tour, quand `cycle`. */
  duree?: number;
  fixe?: Piece[];
  mobile?: Record<string, Piece[] | ((kg: number) => Piece[])>;
  tenu?: Record<string, Tenue>;
  suite?: (pose: Pose, u: number, spec: Spec) => { o?: Record<string, Placement>; c?: Cable[] };
  charge?: Charge;
  /** Le premier trajet freine ou soulève la charge ; déduit de la hauteur sinon. */
  premier?: "excentrique" | "concentrique";
  /** Angle de caméra (0 face, 90 côté gauche du corps, 180 dos). */
  vue?: number;
  haut?: number;
  zoom?: number;
  /** Points du décor à garder dans le cadre. */
  voir?: V[];
  erreurs?: readonly Erreur[];
  /** Exercice à un bras ou une jambe : le côté qui travaille. Absent, les deux côtés travaillent. */
  seul?: { bras?: Cote; jambe?: Cote };
}
export interface Image3D {
  spec: Spec;
  pose: Pose;
  objets: Record<string, Placement>;
  cables: Cable[];
}

export type Erreur =
  | "dos-rond" | "genoux" | "talons" | "amplitude" | "elan" | "coudes" | "cambre"
  | "epaules" | "bassin" | "nuque";
export const ERREURS: Record<Erreur, { titre: string; consigne: string; points: string[] }> = {
  "dos-rond": { titre: "Dos rond", consigne: "Garde le dos plat : poitrine sortie, abdos serrés, charge près de toi.", points: ["thorax", "bassin"] },
  genoux: { titre: "Genoux qui rentrent", consigne: "Pousse les genoux vers l’extérieur, dans l’axe des pieds.", points: ["genouG", "genouD"] },
  talons: { titre: "Talons qui décollent", consigne: "Garde le pied entier au sol et pousse dans le milieu du pied.", points: ["talonG", "talonD"] },
  amplitude: { titre: "Amplitude trop courte", consigne: "Va au bout du trajet que tu contrôles, quitte à alléger.", points: [] },
  elan: { titre: "Élan du buste", consigne: "Buste immobile : si tu dois te balancer, la charge est trop lourde.", points: ["thorax"] },
  coudes: { titre: "Coudes trop ouverts", consigne: "Rapproche les coudes du buste, autour de 45°.", points: ["coudeG", "coudeD"] },
  cambre: { titre: "Dos trop cambré", consigne: "Rentre les côtes et serre les fessiers pour garder le bas du dos neutre.", points: ["bassin"] },
  epaules: { titre: "Épaules qui remontent", consigne: "Garde les épaules basses, loin des oreilles.", points: ["epauleG", "epauleD"] },
  bassin: { titre: "Bassin qui s’affaisse", consigne: "Serre abdos et fessiers : épaules, hanches et chevilles alignées.", points: ["bassin"] },
  nuque: { titre: "Tête tirée vers l’avant", consigne: "Garde un poing d’écart entre le menton et la poitrine.", points: ["tete"] },
};
/** Déforme la pose correcte. Les contacts (barre, sol) restent en place : seul le corps triche. */
function fauter(s: Spec, e: Erreur, u: number): Spec {
  const k = 0.35 + 0.65 * u;
  const d = s.dos, r = s.r;
  switch (e) {
    case "dos-rond":
      return { ...s, r: [r[0] - 10 * k, r[1], r[2]], dos: [d[0] + 38 * k, d[1], d[2]], cou: [14 * k, 0, 0] };
    case "cambre":
      return { ...s, r: [r[0] + 9 * k, r[1], r[2]], dos: [d[0] - 30 * k, d[1], d[2]] };
    case "elan":
      return { ...s, r: [r[0] - 20 * u + 6 * (1 - u), r[1], r[2]], dos: [d[0] - 16 * u, d[1], d[2]] };
    case "genoux":
      return { ...s, jg: { ...s.jg, genou: [-0.75 * k, 0, 1] }, jd: { ...s.jd, genou: [0.75 * k, 0, 1] } };
    case "talons": {
      const leve = (j: Spec["jg"]) =>
        j.a ? { ...j, a: [j.a[0], j.a[1] + 0.055 * k, j.a[2] + 0.02 * k] as V, pointe: (j.pointe ?? 0) + 24 * k, orteils: 24 * k } : j;
      return { ...s, jg: leve(s.jg), jd: leve(s.jd) };
    }
    case "coudes":
      return { ...s, bg: { ...s.bg, coude: [1, 0.35, 0] }, bd: { ...s.bd, coude: [-1, 0.35, 0] } };
    case "epaules":
      return { ...s, scap: [(s.scap?.[0] ?? 0) + 26, (s.scap?.[1] ?? 0) + 6] };
    case "bassin":
      return { ...s, bassin: [s.bassin[0], s.bassin[1] - 0.085, s.bassin[2]], r: [r[0] + 9, r[1], r[2]], dos: [d[0] - 26, d[1], d[2]] };
    case "nuque":
      return { ...s, cou: [(s.cou?.[0] ?? 0) + 42, 0, 0] };
    default:
      return s;
  }
}

function placer(p: Pose, t: Tenue): Placement {
  const { priseG, priseD, pouceDirG, pouceDirD, mainDirG, mainDirD, paumeDirG, paumeDirD } = p.pts as Record<string, V>;
  const deux = t.endsWith("GD");
  const g = t.endsWith("G");
  const c = deux ? lerpV(priseG!, priseD!, 0.5) : g ? priseG! : priseD!;
  const pouce = g ? pouceDirG! : pouceDirD!;
  let x: V = deux ? norm(sub(priseG!, priseD!)) : g ? pouce : mul(pouce, -1);
  const pend = t.startsWith("K");
  const bas: V = t.startsWith("R") ? norm(add(mul(g ? mainDirG! : mainDirD!, -0.75), mul(g ? paumeDirG! : paumeDirD!, -1))) : pend ? [0, -1, 0] : deux ? norm(add(mainDirG!, mainDirD!)) : g ? mainDirG! : mainDirD!;
  if (pend) x = ortho(x, bas, [1, 0, 0]);
  const y = mul(ortho(bas, x, [0, -1, 0]), -1);
  return { p: c, q: qBase(x, y, cross(x, y)) };
}
export function calculer(m: Mouvement, u: number, erreur?: string | null): Image3D {
  const e = erreur && erreur in ERREURS ? (erreur as Erreur) : null;
  const v = e === "amplitude" && !m.cycle ? u * 0.45 : u;
  let spec = m.spec(v);
  if (e) spec = fauter(spec, e, m.cycle ? 0.8 : v);
  let pose = resoudre(spec);
  for (let i = 0; i < 10 && len(pose.manque) > 0.0015; i++) {
    spec = { ...spec, bassin: add(spec.bassin, mul(pose.manque, 1.4)) };
    pose = resoudre(spec);
  }
  const objets: Record<string, Placement> = {};
  for (const [n, t] of Object.entries(m.tenu ?? {})) objets[n] = placer(pose, t);
  const s = m.suite?.(pose, v, spec);
  return { spec, pose, objets: { ...objets, ...s?.o }, cables: s?.c ?? [] };
}
