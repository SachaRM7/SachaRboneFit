/**
 * Sculpte le mannequin 3D : npx tsx src/scripts/sculpter-mannequin.ts <body.glb>
 *
 * Les muscles et les os viennent de BodyParts3D (voir ATTRIBUTION.txt). Le script les
 * lève en pose de repos, les étoffe, tend une peau par-dessus (`peau.ts`), puis modèle
 * ce que la source n'a pas : abdominaux, tête lisse, mains, chaussures. Il calcule
 * enfin les poids d'articulation et la zone de chaque muscle.
 *
 * Source : git show 46d8c15:public/models/exercises-3d/body.glb > body.glb
 */
import fs from "node:fs/promises";
import { MeshoptSimplifier } from "meshoptimizer";
import { INDICE, REPOS } from "../lib/exercises-3d/squelette";
import {
  add, clamp, cross, dot, len, lerp, lerpV, lisse, mul, norm, sub, type V,
} from "../lib/exercises-3d/maths";
import { ZONES, type Zone } from "../lib/exercises-3d/zones";
import { envelopper, lirePieces, type Champ, type Triangle } from "./peau";

type Groupe = "tronc" | "bras" | "jambe";
interface Prim {
  f: (p: V) => number;
  k: number;
  g: Groupe;
  z?: Zone;
  creux?: boolean;
  /** Boîte englobante sphérique, pour ne pas tout évaluer partout. */
  c: V;
  r: number;
}
const prims: Prim[] = [];
const ell = (c: V, r: V, axes?: [V, V, V]) => (p: V) => {
  const d = sub(p, c);
  const l: V = axes ? [dot(d, axes[0]), dot(d, axes[1]), dot(d, axes[2])] : d;
  const k0 = Math.hypot(l[0] / r[0], l[1] / r[1], l[2] / r[2]);
  const k1 = Math.hypot(l[0] / r[0] ** 2, l[1] / r[1] ** 2, l[2] / r[2] ** 2);
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
const cone = (a: V, b: V, ra: number, rb: number) => (p: V) => {
  const ab = sub(b, a);
  const t = clamp(dot(sub(p, a), ab) / dot(ab, ab), 0, 1);
  return len(sub(p, add(a, mul(ab, t)))) - lerp(ra, rb, t);
};
function E(g: Groupe, c: V, r: V, k: number, z?: Zone, axes?: [V, V, V]) {
  prims.push({ f: ell(c, r, axes), k, g, z, c, r: Math.max(...r) });
}
function C(g: Groupe, a: V, b: V, ra: number, rb: number, k: number, z?: Zone) {
  prims.push({
    f: cone(a, b, ra, rb), k, g, z,
    c: lerpV(a, b, 0.5), r: len(sub(b, a)) / 2 + Math.max(ra, rb),
  });
}
/** Retire de la matière en douceur. */
function creuser(c: V, r: V, k: number) {
  prims.push({ f: ell(c, r), k, g: "tronc", c, r: Math.max(...r) + k, creux: true });
}
/** Axes d'un ellipsoïde dont le grand axe (Y) suit `dir`. */
const selon = (dir: V, avant: V): [V, V, V] => {
  const y = norm(dir);
  const x = norm(cross(y, avant));
  return [x, y, norm(cross(x, y))];
};
// On sculpte le côté gauche ; la droite est son miroir (voir `corps`).
const S = REPOS.brasG!, L = REPOS.coudeG!, W = REPOS.mainG!;
const d = norm(sub(L, S));
const dehors: V = [Math.SQRT1_2, Math.SQRT1_2, 0];
const Z: V = [0, 0, 1];
const sur = (a: V, b: V, t: number, av = 0, ex = 0): V =>
  add(add(lerpV(a, b, t), mul(Z, av)), mul(dehors, ex));

// --- Anatomie --------------------------------------------------------------------
/** Interpolation linéaire par morceaux sur une table [entrée, sortie]. */
const table = (t: [number, number][]) => (x: number) => {
  let i = 0;
  while (i < t.length - 2 && x > t[i + 1]![0]) i++;
  const [x0, y0] = t[i]!, [x1, y1] = t[i + 1]!;
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
};
/** Repères du modèle source (debout, bras le long du corps). */
const SRC = { ep: [0.175, 1.393, -0.005] as V, co: [0.222, 1.113, 0.005] as V, po: [0.26, 0.888, 0.015] as V };
const hauteurY = table([[0, 0], [0.063, 0.085], [0.443, 0.5], [0.903, 0.94], [1.393, 1.432], [1.5, 1.549], [1.72, 1.782]]);
const largeur = table([[0.8, 1.04], [0.95, 1.05], [1.08, 0.98], [1.2, 1.07], [1.32, 1.15], [1.42, 1.13], [1.5, 1.1], [1.56, 1.09], [1.75, 1.06]]);
const profondeur = table([[0.8, 1.02], [0.95, 1.0], [1.08, 0.86], [1.2, 0.9], [1.32, 0.93], [1.4, 1.02], [1.44, 1.08], [1.5, 1.06], [1.56, 1.0], [1.75, 1.03]]);
const ecartJambe = table([[0, 0.025], [0.063, 0.025], [0.443, 0.018], [0.8, 0.012], [0.95, 0.006], [1.1, 0]]);
const axeJambe = table([[0, 0.075], [0.063, 0.075], [0.443, 0.082], [0.903, 0.085]]);
const versTronc = (p: V): V => {
  const z = p[2] + 0.012;
  // Ventre rentré : la source a une posture relâchée.
  const ventre = z > 0 ? 1 - 0.2 * lisse(0.86, 1.0, p[1]) * lisse(1.24, 1.1, p[1]) : 1;
  return [p[0] * largeur(p[1]) + (p[0] > 0.02 ? ecartJambe(p[1]) * lisse(0.95, 0.85, p[1]) : 0), hauteurY(p[1]), z * profondeur(p[1]) * ventre];
};
const versJambe = (p: V): V => {
  const y = Math.min(p[1], 0.95), gros = 1.1 * lisse(-0.4, 0.2, p[1]) + 0.0;
  const ax = axeJambe(y), t = versTronc(p);
  const k = lisse(1.0, 0.86, p[1]);
  const j: V = [ax + ecartJambe(p[1]) + (p[0] - ax) * gros, hauteurY(p[1]), (p[2] + 0.008) * gros + 0.002];
  return lerpV(t, j, k);
};
/** Lève le bras de la source jusqu'à la pose de repos (45°), en l'étoffant. */
const versBras = (p: V): V => {
  const axe = norm(sub(SRC.po, SRC.ep)), l1 = dot(sub(SRC.co, SRC.ep), axe), l2 = dot(sub(SRC.po, SRC.ep), axe);
  const u = dot(sub(p, SRC.ep), axe);
  // Ligne d'os de la source, puis même avancement sur le bras cible.
  const os = u < l1 ? add(SRC.ep, mul(sub(SRC.co, SRC.ep), u / l1)) : add(SRC.co, mul(sub(SRC.po, SRC.co), (u - l1) / (l2 - l1)));
  const v = u < l1 ? (u / l1) * 0.29 : 0.29 + ((u - l1) / (l2 - l1)) * 0.26;
  const x1 = norm(cross(axe, Z)), z1 = cross(x1, axe), x2 = norm(cross(d, Z)), z2 = cross(x2, d);
  const ecart = sub(p, os), gros = GALBE_BRAS(v);
  return add(add(S, mul(d, v)), add(mul(x2, dot(ecart, x1) * gros), mul(z2, dot(ecart, z1) * gros)));
};
const GALBE_BRAS = table([[-0.1, 1.12], [0.05, 1.18], [0.18, 1.26], [0.29, 1.12], [0.38, 1.2], [0.5, 1.12], [0.56, 1.08]]);
/** Le grand pectoral, le dorsal et les ronds s'accrochent à l'humérus : leur bout suit le bras. */
const suitLeBras = (p: V) => {
  const ax = SRC.ep[0] + ((SRC.ep[1] - p[1]) / 0.28) * 0.047;
  return lisse(0.075, 0.012, Math.hypot(p[0] - ax, p[2] - SRC.ep[2])) * lisse(1.12, 1.2, p[1]) * lisse(1.47, 1.42, p[1]);
};
const EPAISSEUR: Record<string, number> = { pecs: 0.0085, deltoids: 0.0075, biceps: 0.0075, triceps: 0.0075, quads: 0.0085, hamstrings: 0.007, calves: 0.0075, glutes: 0.007, tendons: 0.003, bones: 0.0035, other: 0.005 };
const MUSCLE: Record<string, Zone> = { pecs: "pectoraux", biceps: "biceps", triceps: "triceps", quads: "quadriceps", hamstrings: "ischios", calves: "mollets", glutes: "fessiers" };
const champs: Partial<Record<Groupe, Champ>> = {};
async function construire(source: string) {
  const lots: Record<Groupe, Triangle[]> = { tronc: [], bras: [], jambe: [] };
  for (const c of await lirePieces(source)) {
    const [cx, cy, cz] = c.centre;
    if (c.max[0] < -0.03) continue;
    // Plancher pelvien : inutile sous un short, et il pend entre les jambes.
    if (c.groupe === "other" && cy < 0.93 && c.max[0] < 0.075 && c.min[1] > 0.7) continue;
    const bras = c.groupe === "deltoids" || c.groupe === "biceps" || c.groupe === "triceps" || (c.min[0] > 0.12 && (cx > 0.175 || c.max[0] > 0.2) && cy > 0.6 && cy < 1.36);
    const jambe = !bras && (["quads", "hamstrings", "calves", "glutes"].includes(c.groupe) || cy < 0.78 || (cy < 0.9 && c.min[1] < 0.6));
    const g: Groupe = bras ? "bras" : jambe ? "jambe" : "tronc";
    let z: Zone | null = MUSCLE[c.groupe] ?? null;
    if (c.groupe === "deltoids") z = cz < -0.028 ? "deltoide_posterieur" : "epaules";
    else if (!z && g === "bras" && cy < 1.1) z = "avant_bras";
    else if (!z && g === "jambe" && c.groupe === "other") z = cy > 0.52 ? "adducteurs" : cz > -0.005 && cx > 0.085 ? "tibial" : null;
    for (const t of c.tris) {
      const my = (t[0][1] + t[1][1] + t[2][1]) / 3;
      // Le crâne et la mâchoire sont remodelés : orbites et dents ne servent à rien sous une peau.
      if (g === "tronc" && (my > 1.545 || (my > 1.45 && Math.max(t[0][2], t[1][2], t[2][2]) > 0.018))) continue;
      // Mains et pieds sont modelés à part ; la source les a trop simplifiés.
      if ((g === "bras" && my < 0.9) || (g === "jambe" && my < 0.05)) continue;
      const v = t.map((p) => (g === "bras" ? versBras(p) : g === "jambe" ? versJambe(p) : lerpV(versTronc(p), versBras(p), suitLeBras(p)))) as [V, V, V];
      lots[g].push({ a: v[0], b: v[1], c: v[2], e: EPAISSEUR[c.groupe]!, z: z ? ZONES.indexOf(z) + 1 : 0 });
    }
  }
  const dans = (c: V, r: V) => (p: V) => ((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2 < 1;
  const noyaux = [dans([0, 1.28, 0], [0.13, 0.19, 0.085]), dans([0, 1.1, 0], [0.105, 0.16, 0.062]), dans([0, 0.96, -0.005], [0.12, 0.1, 0.07]), dans([0, 1.52, -0.008], [0.042, 0.12, 0.042])];
  champs.tronc = envelopper(lots.tronc, { pas: 0.004, pont: 0.02, lissage: 2.0, noyau: (p) => noyaux.some((f) => f(p)) });
  champs.bras = envelopper(lots.bras, { pas: 0.0035, pont: 0.012, lissage: 1.6 });
  champs.jambe = envelopper(lots.jambe, { pas: 0.004, pont: 0.016, lissage: 1.7 });
}

// --- Modelé ----------------------------------------------------------------------
/** Profondeur de la peau du tronc devant (ou derrière) un point. */
const peauZ = (x: number, y: number, sens = 1) => {
  let z = 0.3 * sens;
  for (let k = 0; k < 400 && groupe([x, y, z], "tronc", 0.3) > 0.0004; k++) z -= sens * Math.max(0.0004, groupe([x, y, z], "tronc", 0.3) * 0.6);
  return z;
};
/** Pose un relief sur la peau existante : `sort` = part du rayon qui dépasse. */
const relief = (x: number, y: number, r: V, k: number, sort: number, z?: Zone, axes?: [V, V, V], sens = 1) =>
  E("tronc", [x, y, peauZ(x, y, sens) - sens * r[2] * (1 - sort)], r, k, z, axes);
function modeler() {
  // Masse sous les reliefs : cage, dorsaux, trapèzes.
  E("tronc", [0, 1.29, 0.004], [0.15, 0.17, 0.103], 0.03);
  E("tronc", [0.118, 1.285, -0.032], [0.052, 0.14, 0.07], 0.035, "dorsaux", selon([0.24, 1, 0], Z));
  C("tronc", [0.03, 1.54, -0.026], [0.168, 1.462, -0.016], 0.034, 0.03, 0.04, "haut_dos");
  E("tronc", [0.095, 1.14, 0.01], [0.042, 0.1, 0.07], 0.035, "core");
  // Pectoraux : le haut se fond sous la clavicule, seul le bord inférieur marque.
  E("tronc", [0.068, 1.408, 0.04], [0.088, 0.046, 0.046], 0.045, "pectoraux", selon([-0.2, 1, 0], Z));
  relief(0.082, 1.35, [0.088, 0.07, 0.026], 0.045, 0.02, "pectoraux", selon([-0.22, 1, 0], Z));
  relief(0.076, 1.314, [0.068, 0.026, 0.02], 0.022, 0.08, "pectoraux", selon([-0.14, 1, 0], Z));
  E("tronc", [0.145, 1.388, 0.04], [0.066, 0.046, 0.034], 0.04, "pectoraux", selon([-0.35, 1, 0], Z));
  C("tronc", [0, 1.47, -0.018], [0, 1.62, 0.002], 0.054, 0.049, 0.03, "cou");
  // Creux au-dessus de la clavicule, comblé ; la clavicule affleure.
  E("tronc", [0.1, 1.452, 0.012], [0.075, 0.026, 0.034], 0.03);
  C("tronc", [0.02, 1.449, 0.047], [0.088, 1.457, 0.044], 0.006, 0.006, 0.016);
  C("tronc", [0.088, 1.457, 0.044], [0.168, 1.468, 0.006], 0.006, 0.009, 0.018);
  // Grands droits, par paires, de plus en plus longs vers le bas.
  for (const [y, h] of [[1.224, 0.028], [1.168, 0.029], [1.11, 0.03], [1.045, 0.038]] as const) relief(0.031, y, [0.031, h, 0.02], 0.014, 0.3, "core");
  // Obliques : les côtes de la source suffisent à suggérer les dentelés.
  relief(0.094, 1.1, [0.03, 0.065, 0.03], 0.03, 0.14, "core", selon([0.25, 1, 0], Z));
  E("tronc", [0.11, 1.225, 0.045], [0.04, 0.07, 0.045], 0.03, "core");
  // Érecteurs et omoplate.
  relief(0.032, 1.1, [0.024, 0.13, 0.026], 0.02, 0.26, "lombaires", undefined, -1);
  relief(0.084, 1.372, [0.052, 0.058, 0.03], 0.03, 0.2, "haut_dos", undefined, -1);
  // Tête de mannequin : lisse, sans yeux ni bouche, mais avec des plans justes.
  E("tronc", [0, 1.71, -0.012], [0.0745, 0.084, 0.092], 0.03);
  E("tronc", [0, 1.725, 0.028], [0.06, 0.055, 0.058], 0.035);
  E("tronc", [0, 1.668, 0.026], [0.056, 0.076, 0.058], 0.035);
  E("tronc", [0, 1.643, 0.055], [0.036, 0.04, 0.042], 0.028);
  E("tronc", [0, 1.6, 0.062], [0.025, 0.021, 0.029], 0.028);
  C("tronc", [0.058, 1.652, -0.004], [0.049, 1.622, 0.014], 0.012, 0.012, 0.026);
  C("tronc", [0.049, 1.622, 0.014], [0.018, 1.597, 0.062], 0.012, 0.013, 0.026);
  E("tronc", [0.043, 1.672, 0.05], [0.02, 0.016, 0.02], 0.03);
  C("tronc", [0, 1.706, 0.081], [0, 1.671, 0.1015], 0.0064, 0.0098, 0.012);
  E("tronc", [0.0095, 1.669, 0.091], [0.0075, 0.007, 0.009], 0.009);
  creuser([0.03, 1.697, 0.102], [0.021, 0.011, 0.02], 0.018);
  E("tronc", [0.075, 1.684, -0.012], [0.0075, 0.024, 0.0145], 0.009);
  // Épaules et bras : volume d'athlète.
  E("bras", add(S, [0.02, 0.0, 0.004]), [0.05, 0.08, 0.054], 0.03, "epaules", selon([0.6, -1, 0], Z));
  E("bras", sur(S, L, 0.56, 0.021), [0.033, 0.085, 0.03], 0.02, "biceps", selon(d, Z));
  E("bras", sur(S, L, 0.47, -0.022, 0.004), [0.036, 0.095, 0.03], 0.02, "triceps", selon(d, Z));
  E("jambe", [0.082, 0.915, -0.036], [0.075, 0.085, 0.06], 0.035, "fessiers");
}
// Main : paume, éminences, quatre doigts à trois segments, pouce.
E("bras", sur(W, add(W, d), 0.052), [0.0145, 0.05, 0.038], 0.014, undefined, selon(d, Z));
E("bras", sur(W, add(W, d), 0.04, 0.022, -0.009), [0.013, 0.034, 0.016], 0.012, undefined, selon(d, Z));
E("bras", sur(W, add(W, d), 0.04, -0.022, -0.007), [0.011, 0.036, 0.013], 0.012, undefined, selon(d, Z));
C("bras", sur(L, W, 0.86), sur(W, add(W, d), 0.03), 0.025, 0.024, 0.02);
for (const [z, l, r] of [[0.0285, 0.168, 0.0088], [0.0098, 0.178, 0.0092], [-0.0092, 0.17, 0.0088], [-0.0272, 0.15, 0.0078]] as const) {
  const b = sur(W, add(W, d), 0.082, z * 0.94, 0.002), m = sur(W, add(W, d), lerp(0.082, l, 0.46), z, 0.001), q = sur(W, add(W, d), l, z * 1.02, -0.003);
  C("bras", b, m, r + 0.0008, r, 0.005);
  C("bras", m, q, r, r - 0.0018, 0.003);
  E("bras", b, [0.0098, 0.011, 0.0098], 0.006);
}
C("bras", sur(W, add(W, d), 0.022, 0.024, -0.004), sur(W, add(W, d), 0.062, 0.05, -0.01), 0.0135, 0.0112, 0.012);
C("bras", sur(W, add(W, d), 0.062, 0.05, -0.01), sur(W, add(W, d), 0.098, 0.058, -0.015), 0.0112, 0.0088, 0.004);
// Basket : tige, languette, avant-pied, semelle.
const A = REPOS.piedG!;
C("jambe", add(A, [0, 0.055, -0.012]), add(A, [0, -0.02, -0.018]), 0.036, 0.038, 0.02);
E("jambe", [0.1, 0.045, -0.034], [0.034, 0.045, 0.036], 0.02);
C("jambe", [0.1, 0.07, 0.012], [0.105, 0.04, 0.095], 0.034, 0.031, 0.025);
E("jambe", [0.108, 0.034, 0.125], [0.043, 0.03, 0.062], 0.022);
prims.push({ g: "jambe", k: 0.008, c: [0.103, 0.014, 0.055], r: 0.16, f: (p) => {
  // Semelle : contour de pied, épaisse de 26 mm.
  const v = clamp((p[2] + 0.07) / 0.255, 0, 1), demi = 0.033 + 0.013 * Math.sin(Math.min(1, v * 1.15) * Math.PI) * v + 0.004 * v;
  const cz = clamp(p[2], -0.07 + demi, 0.185 - demi);
  const plan = Math.hypot(p[0] - 0.1 - 0.008 * v, p[2] - cz) - demi, haut = Math.abs(p[1] - 0.013) - 0.013;
  return Math.min(Math.max(plan, haut), 0) + Math.hypot(Math.max(plan, 0), Math.max(haut, 0)) - 0.003;
} });

/** Raccord entre bras, tronc et jambes. */
const FONDU = 0.022;
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
function groupe(p: V, g: Groupe | null, marge = 0.09) {
  let r = 1;
  const m: V = [Math.abs(p[0]), p[1], p[2]];
  for (const [n, c] of Object.entries(champs)) if (!g || n === g) r = smin(r, c(m), g ? 0.004 : FONDU);
  for (const q of prims) {
    if (g && q.g !== g) continue;
    if (len(sub(m, q.c)) - q.r > marge) continue;
    r = q.creux ? -smin(-r, q.f(m), q.k) : smin(r, q.f(m), q.k);
  }
  return r;
}
// Le bord exact du short et des chaussures est tracé au pixel par le moteur.
const enShort = (p: V) => lisse(1.034, 1.026, p[1]) * lisse(0.712, 0.72, p[1]);
const enChaussure = (p: V) => lisse(0.094, 0.086, p[1] - p[2] * 0.06);
/** La peau, plus l'épaisseur du short et des chaussures : le bord est net. */
function corps(p: V) {
  let r = groupe(p, null);
  // Près de l'axe, le miroir crée une arête : la moitié opposée adoucit la jonction.
  if (Math.abs(p[0]) < 0.02) {
    const m = groupe([0.02, p[1], p[2]], null);
    // Dans le dos et sur la nuque, les vertèbres feraient une crête : on lisse tout à fait.
    const dos = p[2] < 0 && p[1] > 0.98 ? 0.0015 : 0.004;
    r = lerp(p[2] < 0 && p[1] > 1.4 ? m : Math.min(r, m + dos), r, lisse(0, 0.02, Math.abs(p[0])));
  }
  if (Math.abs(p[0]) < 0.3) {
    r -= enShort(p) * 0.006 + enChaussure(p) * 0.004;
  }
  // Entrejambe : les deux cuisses restent séparées sous le bassin.
  if (p[1] < 0.8) r = Math.max(r, 0.006 * lisse(0.8, 0.74, p[1]) - Math.abs(p[0]));
  return Math.max(r, -p[1]);
}

/** Surface nets : un sommet par cellule traversée, replacé sur la surface. */
function mailler(pas: number) {
  const min: V = [-0.76, -0.02, -0.17], max: V = [0.76, 1.83, 0.24];
  const n = min.map((v, i) => Math.ceil((max[i]! - v) / pas) + 1) as V;
  const id = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const val = new Float32Array(n[0] * n[1] * n[2]).fill(1);
  const bloc = 8;
  for (let k = 0; k < n[2]; k += bloc)
    for (let j = 0; j < n[1]; j += bloc)
      for (let i = 0; i < n[0]; i += bloc) {
        const c: V = [i, j, k].map((v, a) => min[a]! + (v + bloc / 2) * pas) as V;
        const dc = corps(c);
        if (Math.abs(dc) > bloc * pas * 1.5 + 0.03) {
          if (dc < 0)
            for (let z = k; z < Math.min(k + bloc, n[2]); z++)
              for (let y = j; y < Math.min(j + bloc, n[1]); y++)
                val.fill(-1, id(i, y, z), id(Math.min(i + bloc, n[0]), y, z));
          continue;
        }
        for (let z = k; z < Math.min(k + bloc, n[2]); z++)
          for (let y = j; y < Math.min(j + bloc, n[1]); y++)
            for (let x = i; x < Math.min(i + bloc, n[0]); x++)
              val[id(x, y, z)] = corps([min[0] + x * pas, min[1] + y * pas, min[2] + z * pas]);
      }
  const pos: number[] = [], idx: number[] = [];
  const som = new Int32Array(val.length).fill(-1);
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        let masque = 0;
        const v: number[] = [];
        for (let c = 0; c < 8; c++) {
          const w = val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]!;
          v.push(w);
          if (w < 0) masque |= 1 << c;
        }
        if (!masque || masque === 255) continue;
        const s: V = [0, 0, 0];
        let m = 0;
        for (let a = 0; a < 8; a++)
          for (const bit of [1, 2, 4]) {
            const b = a | bit;
            if (b === a || v[a]! < 0 === v[b]! < 0) continue;
            const t = v[a]! / (v[a]! - v[b]!);
            s[0] += lerp(a & 1, b & 1, t);
            s[1] += lerp((a >> 1) & 1, (b >> 1) & 1, t);
            s[2] += lerp(a >> 2, b >> 2, t);
            m++;
          }
        som[id(i, j, k)] = pos.length / 3;
        pos.push(min[0] + (i + s[0] / m) * pas, min[1] + (j + s[1] / m) * pas, min[2] + (k + s[2] / m) * pas);
      }
  const face = (a: number, b: number, c: number, e: number, inv: boolean) => {
    if (Math.min(a, b, c, e) < 0) return;
    if (inv) idx.push(a, c, b, a, e, c);
    else idx.push(a, b, c, a, c, e);
  };
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const o = val[id(i, j, k)]! < 0;
        if (o !== val[id(i + 1, j, k)]! < 0)
          face(som[id(i, j - 1, k - 1)]!, som[id(i, j, k - 1)]!, som[id(i, j, k)]!, som[id(i, j - 1, k)]!, !o);
        if (o !== val[id(i, j + 1, k)]! < 0)
          face(som[id(i - 1, j, k - 1)]!, som[id(i - 1, j, k)]!, som[id(i, j, k)]!, som[id(i, j, k - 1)]!, !o);
        if (o !== val[id(i, j, k + 1)]! < 0)
          face(som[id(i - 1, j - 1, k)]!, som[id(i, j - 1, k)]!, som[id(i, j, k)]!, som[id(i - 1, j, k)]!, !o);
      }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}
const gradient = (p: V): V => {
  const e = 0.0015;
  const g = (i: number) => {
    const a: V = [...p], b: V = [...p];
    a[i]! += e;
    b[i]! -= e;
    return groupe(a, null) - groupe(b, null);
  };
  return norm([g(0), g(1), g(2)]);
};

/** Répartition sur une chaîne d'os : [os, position de l'articulation, demi-largeur]. */
function chaine(u: number, os: string[], joints: [number, number, string?][]) {
  let poids = new Map<string, number>([[os[0]!, 1]]);
  joints.forEach(([j, l, milieu], i) => {
    const t = clamp((u - j) / l, -1, 1);
    if (t <= -1) return;
    const apres = os[i + 1]!;
    const s = (t + 1) / 2;
    const lis = s * s * (3 - 2 * s);
    const n = new Map<string, number>();
    const m = milieu ? 1 - Math.abs(2 * lis - 1) : 0;
    const reste = 1 - m;
    const versApres = reste * (milieu ? (lis > 0.5 ? 1 : 0) : lis);
    for (const [k, v] of poids) n.set(k, v * (reste - versApres));
    if (m) n.set(milieu!, m);
    n.set(apres, (n.get(apres) ?? 0) + versApres);
    poids = n;
  });
  return poids;
}
const melange = (a: Map<string, number>, b: Map<string, number>, t: number) => {
  const r = new Map<string, number>();
  for (const [k, v] of a) r.set(k, v * (1 - t));
  for (const [k, v] of b) r.set(k, (r.get(k) ?? 0) + v * t);
  return r;
};
function poids(p: V) {
  const c = p[0] >= 0 ? "G" : "D";
  const m: V = [Math.abs(p[0]), p[1], p[2]];
  const dT = groupe(p, "tronc", 0.3), dB = groupe(p, "bras", 0.3), dJ = groupe(p, "jambe", 0.3);
  let r = chaine(p[1], ["bassin", "lombes", "thorax", "cou", "tete"], [
    [1.05, 0.07], [1.19, 0.09], [1.485, 0.04], [1.58, 0.035],
  ]);
  const clav = lisse(0.05, 0.15, m[0]) * lisse(1.3, 1.42, p[1]);
  r = melange(r, new Map([["clav" + c, 1]]), clav);
  const u = dot(sub(m, S), d);
  const tB = lisse(-0.012, 0.03, dT - dB) * lisse(-0.07, 0.015, u + (m[1] - S[1]) * 0.35);
  if (tB > 0) {
    const lat = dot(sub(m, W), d);
    let b = chaine(u, ["epaule", "bras", "avant", "poignet", "main"].map((n) => n + c), [
      [0.045, 0.06], [0.29, 0.055, "coude" + c], [0.42, 0.075], [0.55, 0.03],
    ]);
    // Pouce : à l'écart de l'axe de la main, côté Z.
    const surPouce = lat > 0.02 && m[2] - S[2] > 0.043 - Math.max(0, 0.06 - lat) * 0.15;
    if (surPouce) b = melange(b, new Map([["pouce" + c, 1]]), lisse(0.025, 0.05, lat));
    else if (lat > 0.07)
      b = chaine(lat, ["main", "doigts", "phal"].map((n) => n + c), [[0.095, 0.014], [0.13, 0.009]]);
    r = melange(r, b, tB);
  }
  const tJ = lisse(0.99, 0.86, p[1] - p[2] * 0.25 + (m[0] - 0.09) * 0.25) * lisse(-0.05, 0.0, dT - dJ + 0.02 + lisse(0.9, 0.8, p[1]));
  if (tJ > 0) {
    let b = chaine(-p[1], ["fesse", "cuisse", "tibia", "pied"].map((n) => n + c), [
      [-0.845, 0.07], [-0.5, 0.075, "genou" + c], [-0.1, 0.03],
    ]);
    if (p[1] < 0.09) b = melange(b, new Map([["orteils" + c, 1]]), lisse(0.105, 0.15, p[2]));
    r = melange(r, b, tJ);
  }
  const tri = [...r].filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const somme = tri.reduce((s, [, v]) => s + v, 0);
  const octets = tri.map(([n, v]) => [INDICE[n]!, Math.round((v / somme) * 255)] as [number, number]);
  octets[0]![1] += 255 - octets.reduce((s, [, v]) => s + v, 0);
  while (octets.length < 4) octets.push([0, 0]);
  return octets;
}
/** Muscle le plus proche sous la peau, et zones du tronc que la source ne nomme pas. */
function zoneBrute(p: V): Zone | null {
  const m: V = [Math.abs(p[0]), p[1], p[2]];
  const dT = groupe(m, "tronc", 0.3), dB = groupe(m, "bras", 0.3), dJ = groupe(m, "jambe", 0.3);
  const g: Groupe = dB < dT && dB < dJ ? "bras" : dJ < dT ? "jambe" : "tronc";
  let z: Zone | null = null, mieux = g === "tronc" ? 0.007 : 0.004;
  // Un relief modelé prime s'il affleure vraiment.
  for (const q of prims) if (q.z && q.g === g) {
    const v = q.f(m);
    if (v < mieux) {
      mieux = v;
      z = q.z;
    }
  }
  const e = champs[g]!.etiquette(m);
  if (g !== "tronc") {
    const n = e ? ZONES[e - 1]! : z;
    return n === "quadriceps" && m[1] < 0.545 ? null : n;
  }
  if (m[1] > 1.56) return null;
  if (m[2] < -0.02 && m[1] < 1.5) {
    // Trapèze et rhomboïdes en losange, dorsaux en dessous, érecteurs de part et d'autre du sillon.
    if (m[1] > 1.18 + m[0] * 1.15) return "haut_dos";
    if (m[1] > 0.99) return m[0] < 0.05 + (1.18 - m[1]) * 0.12 && m[1] < 1.19 ? "lombaires" : "dorsaux";
  }
  if (m[1] > 1.485) return "cou";
  if (z) return z;
  if (e && ZONES[e - 1] === "pectoraux" && m[1] > 1.29) return "pectoraux";
  if (m[1] > 1.43 && m[2] < 0.03) return "haut_dos";
  return m[1] < 1.28 && m[1] > 0.98 ? "core" : null;
}
/** Lisse les zones le long de la peau : une transition nette mais jamais dentelée. */
function etalerZones(pos: Float32Array, idx: Uint32Array, tours: number) {
  const n = pos.length / 3, l = ZONES.length;
  let w = new Float32Array(n * l);
  for (let i = 0; i < n; i++) {
    const z = zoneBrute([pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!]);
    if (z) w[i * l + ZONES.indexOf(z)] = 1;
  }
  const voisins = new Uint8Array(n);
  for (let k = 0; k < idx.length; k++) voisins[idx[k]!]!++;
  for (let t = 0; t < tours; t++) {
    const s = new Float32Array(n * l);
    for (let k = 0; k < idx.length; k += 3) for (let e = 0; e < 3; e++) {
      const a = idx[k + e]! * l, b = idx[k + ((e + 1) % 3)]! * l;
      for (let q = 0; q < l; q++) s[a + q]! += w[b + q]!;
    }
    for (let i = 0; i < n; i++) for (let q = 0; q < l; q++) s[i * l + q] = 0.4 * w[i * l + q]! + (0.6 * s[i * l + q]!) / Math.max(1, voisins[i]!);
    w = s;
  }
  return (i: number) => {
    const tri = ZONES.map((_, q) => [q, lisse(0.22, 0.78, w[i * l + q]!)] as [number, number]).filter(([, v]) => v > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 2);
    while (tri.length < 2) tri.push([0, 0]);
    return tri.map(([z, v]) => [z, Math.round(v * 255)]);
  };
}

async function main() {
  const source = process.argv[2];
  if (!source) throw new Error("Usage : npx tsx src/scripts/sculpter-mannequin.ts <body.glb>");
  await construire(source);
  modeler();
  await MeshoptSimplifier.ready;
  const { pos, idx } = mailler(0.0042);
  const zones = etalerZones(pos, idx, 22);
  const attrs = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3)
    attrs.set(gradient([pos[i]!, pos[i + 1]!, pos[i + 2]!]), i);
  const [simple, erreur] = MeshoptSimplifier.simplifyWithAttributes(
    idx, pos, 3, attrs, 3, [0.35, 0.35, 0.35], null, 46000 * 3, 0.01,
  );
  const carte = new Map<number, number>(), garde: number[] = [];
  const tri = Array.from(simple, (o) => {
    let k = carte.get(o);
    if (k === undefined) {
      k = garde.length;
      carte.set(o, k);
      garde.push(o);
    }
    return k;
  });
  // Maillage léger, sur les mêmes sommets : vue filaire et vignettes.
  const [filaire] = MeshoptSimplifier.simplifyWithAttributes(
    simple, pos, 3, attrs, 3, [0.15, 0.15, 0.15], null, 7000 * 3, 0.05,
  );
  const fil = Array.from(filaire, (o) => carte.get(o)!);
  const n = garde.length;
  if (n > 65535) throw new Error(`Trop de sommets : ${n}`);
  // 24 octets par sommet : position, normale, (libre), creux, os, poids, zones.
  const buf = Buffer.alloc(12 + n * 24 + (tri.length + fil.length) * 2);
  buf.writeUInt32LE(n, 0);
  buf.writeUInt32LE(tri.length, 4);
  buf.writeUInt32LE(fil.length, 8);
  garde.forEach((o, i) => {
    const p: V = [pos[o * 3]!, pos[o * 3 + 1]!, pos[o * 3 + 2]!];
    const g = gradient(p);
    const b = 12 + i * 24;
    p.forEach((v, a) => buf.writeInt16LE(Math.round(v * 16000), b + a * 2));
    g.forEach((v, a) => buf.writeInt8(Math.round(v * 127), b + 6 + a));
    // Creux : une surface encaissée voit la matière revenir devant elle.
    const creux = (e: number) => clamp(groupe(add(p, mul(g, e)), null, e + 0.05) / e, 0, 1);
    buf.writeUInt8(Math.round(255 * (0.55 * creux(0.012) + 0.45 * creux(0.04))), b + 10);
    poids(p).forEach(([os, w], a) => {
      buf.writeUInt8(os, b + 12 + a);
      buf.writeUInt8(w, b + 16 + a);
    });
    zones(o).forEach(([z, w], a) => {
      buf.writeUInt8(z!, b + 20 + a);
      buf.writeUInt8(w!, b + 22 + a);
    });
  });
  [...tri, ...fil].forEach((v, i) => buf.writeUInt16LE(v, 12 + n * 24 + i * 2));
  await fs.writeFile("public/models/exercises-3d/mannequin.bin", buf);
  console.log({ sommets: n, triangles: tri.length / 3, filaire: fil.length / 3, octets: buf.length, erreur });
}
void main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
