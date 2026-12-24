import { add, mul, norm, qAxe, QI, RAD, sub, type Q, type V } from "./maths";

/** Le matériel, décrit en formes simples : aucune dépendance au moteur de rendu. */
export type Matiere =
  | "acier" | "cadre" | "coussin" | "fonte" | "accent" | "cable" | "bois" | "tapis" | "mur"
  | "eau" | "colonne" | "rouge" | "bleu" | "jaune" | "vert" | "blanc";
export type Piece =
  | { t: "tube"; a: V; b: V; r: number; r2?: number; m: Matiere }
  | { t: "boite"; c: V; s: V; q?: Q; m: Matiere }
  | { t: "boule"; c: V; r: number; e?: V; m: Matiere }
  | { t: "anneau"; c: V; axe: V; r: number; g: number; m: Matiere };

export const tube = (a: V, b: V, r = 0.022, m: Matiere = "cadre", r2?: number): Piece => ({ t: "tube", a, b, r, r2, m });
export const boite = (c: V, s: V, m: Matiere = "cadre", q?: Q): Piece => ({ t: "boite", c, s, q, m });
export const boule = (c: V, r: number, m: Matiere = "fonte", e?: V): Piece => ({ t: "boule", c, r, e, m });
export const anneau = (c: V, axe: V, r: number, g: number, m: Matiere = "acier"): Piece => ({ t: "anneau", c, axe, r, g, m });
export const disque = (c: V, axe: V, r: number, ep: number, m: Matiere = "fonte"): Piece =>
  tube(sub(c, mul(axe, ep / 2)), add(c, mul(axe, ep / 2)), r, m);
/** Coussin incliné de `deg` dans le plan YZ, posé entre deux points. */
export const coussin = (c: V, l: number, long: number, deg = 0, ep = 0.07, m: Matiere = "coussin"): Piece =>
  boite(c, [l, ep, long], m, qAxe([1, 0, 0], -deg * RAD));

// --- Charges -----------------------------------------------------------------

export const DISQUES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
/** Disques caoutchoutés : même diamètre dès 10 kg, comme en salle. */
const RAYON: Record<number, number> = { 25: 0.225, 20: 0.225, 15: 0.225, 10: 0.225, 5: 0.15, 2.5: 0.11, 1.25: 0.085 };

/** Disques à mettre de CHAQUE côté, du plus lourd au plus léger, et ce qui ne rentre pas. */
export function disquesParCote(total: number, barre: number) {
  let reste = Math.max(0, (total - barre) / 2);
  const disques: number[] = [];
  for (const d of DISQUES)
    while (reste >= d - 1e-6) {
      disques.push(d);
      reste -= d;
    }
  return { disques, reste: Math.round(reste * 100) / 100 };
}
function empiler(disques: number[], depart: number, sens: number, sol: boolean): Piece[] {
  let x = depart;
  return disques.flatMap((d, i) => {
    const ep = 0.022 + d * 0.0011;
    // Au sol, le premier disque doit porter la barre à la bonne hauteur.
    const r = sol && i === 0 ? 0.225 : RAYON[d]!;
    const c: V = [sens * (x + ep / 2), 0, 0];
    x += ep + 0.003;
    return [disque(c, [1, 0, 0], r, ep, "fonte")];
  });
}
export const barre = (kg: number, poids = 20, sol = false): Piece[] => {
  const { disques } = disquesParCote(kg, poids);
  if (sol && !disques.length) disques.push(5);
  return [
    tube([-1.1, 0, 0], [1.1, 0, 0], 0.014, "acier"),
    ...[-1, 1].flatMap((s) => [
      tube([s * 0.66, 0, 0], [s * 1.09, 0, 0], 0.024, "acier"),
      disque([s * 0.67, 0, 0], [1, 0, 0], 0.035, 0.02, "acier"),
      ...empiler(disques, 0.685, s, sol),
    ]),
  ];
};
export const barreEZ = (kg: number): Piece[] => [
  ...[-1, 1].flatMap((s) => [
    tube([0, 0, 0], [s * 0.07, 0.0, 0], 0.013, "acier"),
    tube([s * 0.07, 0, 0], [s * 0.17, 0.0, 0.03], 0.013, "acier"),
    tube([s * 0.17, 0, 0.03], [s * 0.26, 0, 0], 0.013, "acier"),
    tube([s * 0.26, 0, 0], [s * 0.42, 0, 0], 0.013, "acier"),
    tube([s * 0.42, 0, 0], [s * 0.62, 0, 0], 0.022, "acier"),
    ...empiler(disquesParCote(kg, 10).disques, 0.44, s, false),
  ]),
];
export const barreHexa = (kg: number): Piece[] => {
  const h: V[] = [[-0.62, 0, 0], [-0.32, 0, 0.32], [0.32, 0, 0.32], [0.62, 0, 0], [0.32, 0, -0.32], [-0.32, 0, -0.32]];
  return [
    ...h.map((a, i) => tube(a, h[(i + 1) % 6]!, 0.016, "acier")),
    ...[-1, 1].flatMap((s) => [
      tube([s * 0.3, 0, -0.07], [s * 0.3, 0, 0.07], 0.015, "acier"),
      tube([s * 0.3, 0, -0.07], [s * 0.38, 0, -0.26], 0.012, "acier"),
      tube([s * 0.3, 0, 0.07], [s * 0.38, 0, 0.26], 0.012, "acier"),
      tube([s * 0.62, 0, 0], [s * 0.98, 0, 0], 0.024, "acier"),
      ...empiler(disquesParCote(kg, 25).disques.length ? disquesParCote(kg, 25).disques : [5], 0.66, s, true),
    ]),
  ];
};
/** Haltère : axe X local, taille selon le poids. */
export const haltere = (kg: number): Piece[] => {
  const r = 0.032 + 0.0135 * Math.sqrt(kg);
  const l = 0.035 + 0.0135 * Math.sqrt(kg);
  return [
    tube([-0.075, 0, 0], [0.075, 0, 0], 0.015, "acier"),
    ...[-1, 1].flatMap((s) => [
      disque([s * 0.08, 0, 0], [1, 0, 0], r * 0.42, 0.012, "acier"),
      // Trois disques empilés, de plus en plus petits vers l'extérieur.
      disque([s * (0.082 + l * 0.2), 0, 0], [1, 0, 0], r, l * 0.38, "fonte"),
      disque([s * (0.082 + l * 0.58), 0, 0], [1, 0, 0], r * 0.93, l * 0.34, "fonte"),
      disque([s * (0.082 + l * 0.88), 0, 0], [1, 0, 0], r * 0.74, l * 0.24, "fonte"),
      disque([s * (0.086 + l), 0, 0], [1, 0, 0], r * 0.26, 0.02, "acier"),
    ]),
  ];
};
/** Kettlebell : la poignée est à l'origine, la boule pend vers -Y. */
export const kettlebell = (kg: number): Piece[] => {
  const r = 0.05 + 0.0105 * Math.sqrt(kg);
  return [
    tube([-0.055, 0, 0], [0.055, 0, 0], 0.017, "acier"),
    tube([-0.055, 0, 0], [-0.045, -0.075, 0], 0.016, "fonte"),
    tube([0.055, 0, 0], [0.045, -0.075, 0], 0.016, "fonte"),
    boule([0, -0.055 - r, 0], r, "fonte"),
    anneau([0, -0.055 - r, 0], [0, 1, 0], r * 0.99, 0.006, "cadre"),
  ];
};
export const disqueSeul = (kg: number): Piece[] => {
  const r = 0.075 + 0.028 * Math.sqrt(Math.min(kg, 25));
  return [disque([0, 0, 0], [0, 1, 0], r, 0.03, "fonte"), ...[-0.012, 0.012].map((y) => anneau([0, y, 0], [0, 1, 0], r * 0.8, 0.007, "accent")), disque([0, 0, 0], [0, 1, 0], 0.028, 0.034, "acier")];
};
export const poignee = (): Piece[] => [
  tube([-0.055, 0, 0], [0.055, 0, 0], 0.016, "coussin"),
];
export const barreCable = (l: number): Piece[] => [
  // Barre longue : extrémités coudées vers le bas, comme une vraie barre de tirage.
  ...(l > 0.45
    ? [tube([-(l - 0.14), 0, 0], [l - 0.14, 0, 0], 0.014, "acier"), ...[-1, 1].flatMap((s) => [tube([s * (l - 0.14), 0, 0], [s * l, 0.075, 0], 0.014, "acier"), tube([s * (l - 0.17), 0, 0], [s * (l - 0.13), 0.004, 0], 0.018, "coussin")])]
    : [tube([-l, 0, 0], [l, 0, 0], 0.014, "acier"), ...[-1, 1].map((s) => tube([s * (l - 0.14), 0, 0], [s * l, 0, 0], 0.018, "coussin"))]),
];
export const corde = (): Piece[] => [boule([0, 0, 0], 0.02, "acier")];

// --- Mobilier ----------------------------------------------------------------

/** Pied en T : une traverse au sol, deux embouts clairs. */
const patin = (x: number, z: number, demi: number): Piece[] => [
  tube([x - demi, 0.03, z], [x + demi, 0.03, z], 0.027),
  ...[-1, 1].map((s) => boite([x + s * demi, 0.03, z], [0.012, 0.058, 0.058], "acier")),
];
/** Rack de développé couché : montants reliés derrière la tête, longeron jusqu'au pied avant. */
export const rackCouche = (x: number, z: number, h: number, avant: number): Piece[] => [
  ...[-1, 1].flatMap((s) => [
    tube([s * x, 0.012, z], [s * x, h + 0.14, z], 0.034),
    boite([s * x, 0.006, z], [0.13, 0.012, 0.13], "acier"),
    boite([s * x, h + 0.141, z], [0.07, 0.004, 0.07], "acier"),
    tube([s * x, h - 0.02, z], [s * x, h - 0.02, z + 0.1], 0.013, "acier"),
    tube([s * x, h - 0.17, z], [s * x, h - 0.17, z + 0.1], 0.013, "acier"),
  ]),
  tube([-x, 0.46, z], [x, 0.46, z], 0.024),
  tube([-x, 0.27, z], [x, 0.27, z], 0.024),
  tube([0, 0.27, z], [0, 0.2, avant], 0.024),
  tube([0, 0.36, avant], [0, 0.012, avant], 0.032),
  boite([0, 0.006, avant], [0.13, 0.012, 0.13], "acier"),
];
/** Banc : assise plate + dossier incliné. `z` = pli entre assise et dossier (tête vers -Z). */
export function banc(deg = 0, h = 0.45, z = 0): Piece[] {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  const y = h - 0.035;
  if (deg === 0)
    return [
      boite([0, y, z - 0.3], [0.28, 0.07, 1.25], "coussin"),
      tube([0, y - 0.06, z - 0.85], [0, y - 0.06, z + 0.25], 0.026),
      tube([0, y - 0.06, z - 0.7], [0, 0.03, z - 0.78], 0.03),
      tube([0, y - 0.06, z + 0.12], [0, 0.03, z + 0.2], 0.03),
      ...patin(0, z - 0.78, 0.27), ...patin(0, z + 0.2, 0.24),
    ];
  const m: V = [0, y + s * 0.42, z - c * 0.42 - 0.02];
  return [
    coussin([0, y, z + 0.16], 0.28, 0.34),
    coussin(m, 0.28, 0.84, -deg),
    tube([0, y - 0.06, z + 0.26], [0, 0.03, z + 0.26], 0.028),
    tube([0, y - 0.05, z + 0.26], [0, y - 0.05, z - 0.3], 0.028),
    tube([0, y - 0.05, z - 0.25], [0, 0.03, z - 0.55], 0.028),
    tube([0, y - 0.05, z - 0.28], add(m, [0, -0.06, 0]), 0.022),
    tube([-0.25, 0.025, z - 0.55], [0.25, 0.025, z - 0.55], 0.024),
    tube([-0.22, 0.025, z + 0.26], [0.22, 0.025, z + 0.26], 0.024),
  ];
}
/** Banc plat avec dossier relevé, pour les développés assis. */
export const bancDossier = (h = 0.45, z = 0): Piece[] => [
  boite([0, h - 0.035, z - 0.3], [0.3, 0.07, 1.05], "coussin"),
  coussin([0, h + 0.33, z - 0.2], 0.3, 0.62, -82),
  tube([0, h - 0.05, z - 0.5], [0, h + 0.36, z - 0.27], 0.022),
  tube([0, h - 0.09, z - 0.75], [0, h - 0.09, z + 0.18], 0.026),
  tube([0, h - 0.09, z - 0.62], [0, 0.03, z - 0.72], 0.03),
  tube([0, h - 0.09, z + 0.04], [0, 0.03, z + 0.12], 0.03),
  ...patin(0, z - 0.72, 0.27), ...patin(0, z + 0.12, 0.24),
];
/** Banc droit avec dossier presque vertical, pour les mouvements assis. */
export const siege = (h = 0.45, z = 0, dossier = 0.62, deg = 82): Piece[] => {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return [
    coussin([0, h - 0.035, z + 0.02], 0.32, 0.4),
    ...(dossier ? [coussin([0, h + 0.03 + (s * dossier) / 2, z - 0.165 - (c * dossier) / 2], 0.28, dossier, -deg)] : []),
    tube([0, h - 0.07, z], [0, 0.03, z], 0.035),
    tube([0, h - 0.09, z - 0.02], [0, h + 0.1, z - 0.24], 0.026),
    tube([-0.24, 0.025, z - 0.2], [0.24, 0.025, z - 0.2], 0.024),
    tube([-0.2, 0.025, z + 0.18], [0.2, 0.025, z + 0.18], 0.024),
    tube([0, 0.025, z - 0.2], [0, 0.025, z + 0.18], 0.024),
  ];
};
export const montants = (x: number, z: number, h: number): Piece[] =>
  [-1, 1].flatMap((s) => [
    tube([s * x, 0.02, z], [s * x, h, z], 0.028),
    tube([s * x, 0.025, z - 0.28], [s * x, 0.025, z + 0.28], 0.024),
    tube([s * x, h - 0.02, z], [s * x, h - 0.02, z + 0.09], 0.016, "acier"),
  ]);
export const cage = (z = 0, h = 2.2): Piece[] => [
  ...[-1, 1].flatMap((s) => [
    tube([s * 0.58, 0, z - 0.45], [s * 0.58, h, z - 0.45], 0.032),
    tube([s * 0.58, 0, z + 0.35], [s * 0.58, h, z + 0.35], 0.032),
    tube([s * 0.58, h, z - 0.45], [s * 0.58, h, z + 0.35], 0.028),
    tube([s * 0.58, 0.03, z - 0.45], [s * 0.58, 0.03, z + 0.35], 0.028),
  ]),
  tube([-0.58, h, z - 0.45], [0.58, h, z - 0.45], 0.028),
  tube([-0.58, h, z + 0.35], [0.58, h, z + 0.35], 0.022, "acier"),
];
/** Rails de barre guidée. */
export const smith = (z = 0): Piece[] => [
  ...[-1, 1].flatMap((s) => [
    tube([s * 0.72, 0.03, z], [s * 0.72, 2.15, z], 0.016, "acier"),
    tube([s * 0.72, 0, z - 0.4], [s * 0.72, 2.2, z - 0.4], 0.034),
    tube([s * 0.72, 0.03, z - 0.4], [s * 0.72, 0.03, z + 0.45], 0.03),
    tube([s * 0.72, 2.17, z - 0.4], [s * 0.72, 2.17, z + 0.03], 0.026),
  ]),
  tube([-0.72, 2.17, z - 0.4], [0.72, 2.17, z - 0.4], 0.03),
];
export const portique = (h = 2.2, x = 0.62, z = 0): Piece[] => [
  ...[-1, 1].flatMap((s) => [
    tube([s * x, 0, z], [s * x, h, z], 0.032),
    tube([s * x, 0.025, z - 0.4], [s * x, 0.025, z + 0.4], 0.028),
  ]),
  tube([-x, h, z], [x, h, z], 0.017, "acier"),
];
export const barresParalleles = (h = 1.1, x = 0.27): Piece[] =>
  [-1, 1].flatMap((s) => [
    tube([s * x, h, -0.32], [s * x, h, 0.3], 0.019, "acier"),
    tube([s * x, 0.02, -0.3], [s * x, h, -0.3], 0.028),
    tube([s * x, 0.02, 0.28], [s * x, h, 0.28], 0.028),
    tube([s * x, 0.025, -0.45], [s * x, 0.025, 0.45], 0.026),
  ]).concat([tube([-x, 0.3, -0.3], [x, 0.3, -0.3], 0.024)]);
export const caisson = (c: V, s: V): Piece[] => [
  boite([c[0], c[1] - s[1] / 2, c[2]], s, "bois"),
  boite([c[0], c[1] - 0.004, c[2]], [s[0] * 1.01, 0.012, s[2] * 1.01], "coussin"),
];
export const tapis = (z = 0, l = 1.85, w = 0.66): Piece[] => [boite([0, 0.004, z], [w, 0.008, l], "tapis")];
export const pupitre = (y: number, z: number, deg = 42): Piece[] => [
  coussin([0, y, z], 0.56, 0.4, -deg, 0.07),
  tube([0, y - 0.05, z], [0, 0.03, z + 0.06], 0.034),
  tube([-0.25, 0.025, z + 0.06], [0.25, 0.025, z + 0.06], 0.026),
];
/** Tour à câble. `p` : axe de la poulie ; le mât est derrière elle, dans la direction `dir`. */
export function tour(p: V, dir: V, h = 2.15): { fixe: Piece[]; pile: V } {
  const d = norm([dir[0], 0, dir[2]]);
  const l: V = [-d[2], 0, d[0]];
  const o: V = [p[0] + d[0] * 0.1, 0, p[2] + d[2] * 0.1];
  const pile: V = add(o, mul(d, 0.17));
  const coin = (k: number, m: number, y: number): V => add(add(o, mul(l, k * 0.17)), [d[0] * m, y, d[2] * m]);
  return {
    pile,
    fixe: [
      ...[-1, 1].flatMap((k) => [
        tube(coin(k, 0, 0), coin(k, 0, h), 0.024),
        tube(coin(k, 0.34, 0), coin(k, 0.34, h), 0.024),
        tube(coin(k, 0, h), coin(k, 0.34, h), 0.022),
        tube(coin(k, -0.12, 0.025), coin(k, 0.42, 0.025), 0.026),
        tube(add(pile, [l[0] * 0.075 * k, 0.05, l[2] * 0.075 * k]), add(pile, [l[0] * 0.075 * k, h, l[2] * 0.075 * k]), 0.009, "acier"),
      ]),
      // Carter gris derrière la pile, comme sur une vraie tour.
      boite(add(o, [d[0] * 0.3, 0.72, d[2] * 0.3]), [0.03 + Math.abs(l[0]) * 0.27, 1.36, 0.03 + Math.abs(l[2]) * 0.27], "colonne"),
      tube(coin(-1, 0, h), coin(1, 0, h), 0.022),
      tube(coin(-1, 0.34, h), coin(1, 0.34, h), 0.022),
      tube(coin(-1, 0, p[1]), coin(1, 0, p[1]), 0.02, "acier"),
      tube(add(p, mul(l, -0.012)), add(p, mul(l, 0.012)), 0.045, "coussin"),
      tube(p, [o[0], p[1], o[2]], 0.012, "acier"),
    ],
  };
}
/** Colonne de machine à charge guidée : carter, vitre à glissières, pile visible. */
export const colonne = (c: V): Piece[] => [
  boite([c[0], 0.86, c[2]], [0.3, 1.72, 0.44], "colonne"),
  boite([c[0], 1.74, c[2]], [0.33, 0.06, 0.48], "cadre"),
  boite([c[0], 0.03, c[2]], [0.36, 0.06, 0.52], "cadre"),
  ...[-1, 1].flatMap((s) => [
    ...[-0.13, 0, 0.13].map((z) => boite([c[0] + s * 0.152, 1.15, c[2] + z], [0.006, 1.02, 0.012], "cadre")),
    ...Array.from({ length: 11 }, (_, i) => boite([c[0] + s * 0.153, 0.13 + i * 0.044, c[2]], [0.012, 0.034, 0.32], "accent")),
  ]),
];
const PLAQUE = 5;
export const PLAQUES = 16;
/** Pile de poids : la partie soulevée et celle qui reste. */
export const pileLevee = (kg: number, large: V): Piece[] => {
  const n = Math.min(PLAQUES, Math.max(1, Math.round(kg / PLAQUE)));
  const s: V = [0.13 + Math.abs(large[0]) * 0.13, 0.034, 0.13 + Math.abs(large[2]) * 0.13];
  return Array.from({ length: n }, (_, i) =>
    boite([0, 0.09 + (PLAQUES - 1 - i) * 0.038, 0], s, "accent"));
};
export const pileRestante = (kg: number, large: V): Piece[] => {
  const n = Math.min(PLAQUES, Math.max(1, Math.round(kg / PLAQUE)));
  const s: V = [0.13 + Math.abs(large[0]) * 0.13, 0.034, 0.13 + Math.abs(large[2]) * 0.13];
  return Array.from({ length: PLAQUES - n }, (_, i) => boite([0, 0.09 + i * 0.038, 0], s, "accent"));
};
export interface Placement {
  p: V;
  q: Q;
}
export const pose = (p: V, q: Q = QI): Placement => ({ p, q });
export const sacADos = (): Piece[] => [boite([0, 0, 0], [0.3, 0.36, 0.17], "tapis"), boite([0, -0.05, 0.1], [0.22, 0.2, 0.06], "bleu"), tube([-0.08, 0.17, 0], [-0.05, 0.22, 0], 0.012, "coussin"), tube([0.08, 0.17, 0], [0.05, 0.22, 0], 0.012, "coussin"), tube([-0.05, 0.22, 0], [0.05, 0.22, 0], 0.012, "coussin")];
