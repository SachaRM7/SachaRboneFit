/**
 * Sculpte le mannequin 3D : npx tsx src/scripts/sculpter-mannequin.ts <body.glb>
 *
 * Les muscles et les os viennent de BodyParts3D (voir ATTRIBUTION.txt). Le script les
 * lève en pose de repos, les étoffe, tend une peau par-dessus (`peau.ts`), puis modèle
 * ce que la source n'a pas : abdominaux, tête ovale, mains, pieds, short. Il calcule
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
const largeur = table([[0.8, 1.04], [0.95, 1.05], [1.08, 0.96], [1.2, 1.02], [1.32, 1.08], [1.42, 1.08], [1.48, 0.98], [1.54, 0.86], [1.75, 0.86]]);
const profondeur = table([[0.8, 1.02], [0.95, 1.0], [1.08, 0.86], [1.2, 0.9], [1.32, 0.93], [1.4, 1.02], [1.44, 1.08], [1.5, 1.06], [1.56, 1.0], [1.75, 1.03]]);
const ecartJambe = table([[0, 0.025], [0.063, 0.025], [0.443, 0.018], [0.8, 0.016], [0.95, 0.006], [1.1, 0]]);
const axeJambe = table([[0, 0.075], [0.063, 0.075], [0.443, 0.082], [0.903, 0.085]]);
const versTronc = (p: V): V => {
  const z = p[2] + 0.012;
  // Ventre rentré : la source a une posture relâchée.
  const ventre = z > 0 ? 1 - 0.2 * lisse(0.86, 1.0, p[1]) * lisse(1.24, 1.1, p[1]) : 1;
  return [p[0] * largeur(p[1]) + (p[0] > 0.02 ? ecartJambe(p[1]) * lisse(0.95, 0.85, p[1]) : 0), hauteurY(p[1]), z * profondeur(p[1]) * ventre];
};
const versJambe = (p: V): V => {
  const y = Math.min(p[1], 0.95), gros = 1.05;
  const ax = axeJambe(y), t = versTronc(p);
  const k = lisse(1.0, 0.86, p[1]);
  const j: V = [ax + ecartJambe(p[1]) + (p[0] - ax) * gros * (p[0] < ax ? 1 - 0.08 * lisse(0.45, 0.72, p[1]) : 1), hauteurY(p[1]), (p[2] + 0.008) * gros + 0.002];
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
const GALBE_BRAS = table([[-0.1, 1.08], [0.05, 1.12], [0.18, 1.2], [0.29, 1.14], [0.38, 1.24], [0.5, 1.08], [0.56, 1.0]]);
/** Le grand pectoral, le dorsal et les ronds s'accrochent à l'humérus : leur bout suit le bras. */
const suitLeBras = (p: V) => {
  const ax = SRC.ep[0] + ((SRC.ep[1] - p[1]) / 0.28) * 0.047;
  return lisse(0.075, 0.012, Math.hypot(p[0] - ax, p[2] - SRC.ep[2])) * lisse(1.12, 1.2, p[1]) * lisse(1.47, 1.42, p[1]);
};
const EPAISSEUR: Record<string, number> = { pecs: 0.0065, deltoids: 0.006, biceps: 0.007, triceps: 0.007, quads: 0.0075, hamstrings: 0.0065, calves: 0.007, glutes: 0.007, tendons: 0.003, bones: 0.0035, other: 0.005 };
const MUSCLE: Record<string, Zone> = { pecs: "pectoraux", biceps: "biceps", triceps: "triceps", quads: "quadriceps", hamstrings: "ischios", calves: "mollets", glutes: "fessiers" };
const champs: Partial<Record<Groupe, Champ>> = {};
async function construire(source: string) {
  const lots: Record<Groupe, Triangle[]> = { tronc: [], bras: [], jambe: [] };
  let numero = 0;
  for (const c of await lirePieces(source)) {
    const [cx, cy, cz] = c.centre;
    // La droite est le miroir de la gauche : ses adducteurs combleraient l'entrejambe.
    if (c.max[0] < -0.03 || cx < -0.012) continue;
    // Plancher pelvien : inutile sous un short, et il pend entre les jambes.
    if (c.groupe === "other" && cy < 0.93 && c.max[0] < 0.075 && c.min[1] > 0.7) continue;
    const bras = c.groupe === "deltoids" || c.groupe === "biceps" || c.groupe === "triceps" || (c.min[0] > 0.12 && (cx > 0.175 || c.max[0] > 0.2) && cy > 0.6 && cy < 1.36);
    const jambe = !bras && (["quads", "hamstrings", "calves", "glutes"].includes(c.groupe) || cy < 0.78 || (cy < 0.9 && c.min[1] < 0.6));
    const g: Groupe = bras ? "bras" : jambe ? "jambe" : "tronc";
    let z: Zone | null = MUSCLE[c.groupe] ?? null;
    if (c.groupe === "deltoids") z = cz < -0.028 ? "deltoide_posterieur" : "epaules";
    else if (!z && g === "bras" && cy < 1.1) z = "avant_bras";
    else if (!z && g === "jambe" && c.groupe === "other") z = cy > 0.52 ? "adducteurs" : cz > -0.005 && cx > 0.085 ? "tibial" : null;
    // Une pièce de moins de 6 cm (vertèbre, cartilage) ne trace pas de sillon visible.
    const n = Math.max(...c.max.map((v, i) => v - c.min[i]!)) > 0.06 ? ++numero : 0;
    for (const t of c.tris) {
      const my = (t[0][1] + t[1][1] + t[2][1]) / 3;
      // Le crâne et la mâchoire sont remodelés : le mannequin n'a pas de visage.
      if (g === "tronc" && (my > 1.525 || (my > 1.45 && Math.max(t[0][2], t[1][2], t[2][2]) > 0.018))) continue;
      // Mains et pieds sont modelés à part ; la source les a trop simplifiés.
      if ((g === "bras" && my < 0.9) || (g === "jambe" && my < 0.05)) continue;
      const v = t.map((p) => (g === "bras" ? versBras(p) : g === "jambe" ? versJambe(p) : lerpV(versTronc(p), versBras(p), suitLeBras(p)))) as [V, V, V];
      lots[g].push({ a: v[0], b: v[1], c: v[2], e: EPAISSEUR[c.groupe]!, z: z ? ZONES.indexOf(z) + 1 : 0, n });
    }
  }
  const dans = (c: V, r: V) => (p: V) => ((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2 < 1;
  const noyaux = [dans([0, 1.28, 0], [0.13, 0.19, 0.085]), dans([0, 1.1, 0], [0.105, 0.16, 0.062]), dans([0, 0.96, -0.005], [0.12, 0.1, 0.07]), dans([0, 1.52, -0.008], [0.042, 0.12, 0.042])];
  champs.tronc = envelopper(lots.tronc, { pas: 0.004, pont: 0.018, lissage: 1.7, noyau: (p) => noyaux.some((f) => f(p)) });
  champs.bras = envelopper(lots.bras, { pas: 0.0035, pont: 0.016, lissage: 2.6 });
  champs.jambe = envelopper(lots.jambe, { pas: 0.004, pont: 0.014, lissage: 1.6 });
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
  C("tronc", [0.03, 1.542, -0.026], [0.19, 1.468, -0.014], 0.034, 0.034, 0.05, "haut_dos");
  E("tronc", [0.095, 1.14, 0.01], [0.042, 0.1, 0.07], 0.035, "core");
  // Pectoraux : le haut se fond sous la clavicule, le bas et le sillon central sont nets.
  E("tronc", [0.07, 1.41, 0.036], [0.088, 0.046, 0.044], 0.045, "pectoraux", selon([-0.2, 1, 0], Z));
  E("tronc", [0.145, 1.392, 0.034], [0.06, 0.042, 0.034], 0.04, "pectoraux", selon([-0.35, 1, 0], Z));
  relief(0.08, 1.35, [0.085, 0.07, 0.026], 0.045, 0.04, "pectoraux", selon([-0.22, 1, 0], Z));
  C("tronc", [0, 1.47, -0.018], [0, 1.63, -0.004], 0.056, 0.05, 0.014, "cou");
  // Creux au-dessus de la clavicule, comblé ; la clavicule affleure.
  E("tronc", [0.1, 1.452, 0.012], [0.075, 0.026, 0.034], 0.03);
  C("tronc", [0.02, 1.449, 0.047], [0.088, 1.457, 0.044], 0.006, 0.006, 0.016);
  C("tronc", [0.088, 1.457, 0.044], [0.168, 1.468, 0.006], 0.006, 0.009, 0.018);
  // Grands droits, par paires, de plus en plus longs vers le bas.
  for (const [y, h] of [[1.224, 0.028], [1.168, 0.029], [1.11, 0.03], [1.045, 0.038]] as const) relief(0.031, y, [0.031, h, 0.02], 0.014, 0.3, "core");
  // Obliques : les côtes de la source suffisent à suggérer les dentelés.
  relief(0.094, 1.1, [0.03, 0.065, 0.03], 0.03, 0.14, "core", selon([0.25, 1, 0], Z));
  E("tronc", [0.11, 1.225, 0.045], [0.04, 0.07, 0.045], 0.03, "core");
  // Dentelés : quatre digitations sur les côtes, entre pectoral et dorsal.
  for (const [x, y, z] of [[0.143, 1.283, 0.052], [0.142, 1.249, 0.056], [0.136, 1.215, 0.057], [0.127, 1.182, 0.057]] as const) {
    const v: V = [x, y, z], n = norm([x, 0, z * 1.5] as V);
    let k = 0.05;
    while (k > -0.06 && groupe(add(v, mul(n, k)), "tronc", 0.3) > 0.0004) k -= 0.001;
    E("tronc", add(v, mul(n, k - 0.0076)), [0.012, 0.034, 0.0095], 0.011, undefined, selon(norm([0.35, 0.62, -0.75]), n));
  }
  // Érecteurs et omoplate.
  relief(0.032, 1.1, [0.024, 0.13, 0.026], 0.026, 0.2, "lombaires", undefined, -1);
  relief(0.084, 1.372, [0.048, 0.056, 0.03], 0.02, 0.27, undefined, undefined, -1);
  // Bord du trapèze et nappe du dorsal.
  relief(0.05, 1.12, [0.055, 0.1, 0.03], 0.05, 0.05, undefined, undefined, -1);
  relief(0.05, 1.27, [0.036, 0.11, 0.03], 0.03, 0.12, undefined, selon([0.3, 1, 0], Z), -1);
  relief(0.112, 1.255, [0.036, 0.135, 0.03], 0.045, 0.1, undefined, selon([0.35, 1, 0], Z), -1);
  // Tête de mannequin : un ovale sans visage, crâne en arrière, menton fin.
  E("tronc", [0, 1.692, -0.002], [0.069, 0.08, 0.088], 0.03);
  E("tronc", [0, 1.657, 0.023], [0.0595, 0.085, 0.069], 0.04);
  // Épaules et bras : des volumes pleins, mesurés sur un bras d'athlète (11 cm au biceps,
  // 9 cm sous le coude, 5 cm au poignet). La source ne fait que les marquer.
  E("bras", add(S, [0.014, -0.012, 0.004]), [0.052, 0.086, 0.056], 0.03, "epaules", selon([0.6, -1, 0], Z));
  C("bras", sur(S, L, 0.2), sur(S, L, 1), 0.04, 0.033, 0.026);
  E("bras", sur(S, L, 0.55, 0.022, -0.002), [0.036, 0.086, 0.036], 0.013, "biceps", selon(d, Z));
  E("bras", sur(S, L, 0.46, -0.023, 0.006), [0.041, 0.1, 0.035], 0.014, "triceps", selon(d, Z));
  C("bras", sur(S, L, 0.8, 0.012, 0.012), sur(L, W, 0.5, 0.017, 0.004), 0.025, 0.021, 0.03, "avant_bras");
  E("bras", sur(L, W, 0.26, -0.004, 0.014), [0.029, 0.094, 0.031], 0.026, "avant_bras", selon(d, Z));
  E("bras", sur(L, W, 0.24, 0.0, -0.016), [0.03, 0.098, 0.035], 0.026, "avant_bras", selon(d, Z));
  for (const z of [-0.009, 0.009]) C("bras", sur(L, W, 0.3, z), sur(L, W, 1.02, z), 0.031, 0.0178, 0.03, "avant_bras");
  // Olécrane : la pointe du coude.
  E("bras", sur(S, L, 0.99, -0.028, 0.004), [0.017, 0.02, 0.016], 0.02);
  E("jambe", [0.082, 0.915, -0.036], [0.075, 0.085, 0.06], 0.035, "fessiers");
}
// Main. `lat` : distance au poignet ; `z` : côté pouce ; `h` : côté dos.
const paume = (lat: number, z: number, h = 0) => sur(W, add(W, d), lat, z, h);
const DOIGTS = [[0.0295, 0.171, 0.0102], [0.0098, 0.18, 0.0106], [-0.0098, 0.173, 0.0102], [-0.0282, 0.154, 0.0091]] as const;
for (const [z, bout, r] of DOIGTS) {
  // Métacarpien, puis trois phalanges qui se touchent presque.
  C("bras", paume(0.004, z * 0.5, 0.001), paume(0.09, z, 0.002), 0.0155, 0.0128, 0.014);
  C("bras", paume(0.088, z, 0.0015), paume(0.13, z * 1.06), r * 1.1, r * 1.02, 0.006);
  C("bras", paume(0.13, z * 1.06), paume(0.155, z * 1.11, -0.001), r * 1.02, r * 0.95, 0.004);
  C("bras", paume(0.153, z * 1.11, -0.001), paume(bout - r * 0.85, z * 1.15, -0.002), r * 0.95, r * 0.85, 0.004);
}
E("bras", paume(0.05, 0.004, -0.007), [0.0125, 0.045, 0.034], 0.014, undefined, selon(d, Z));
E("bras", paume(0.038, 0.025, -0.0085), [0.0155, 0.034, 0.0175], 0.014, undefined, selon(d, Z));
E("bras", paume(0.045, -0.026, -0.008), [0.0135, 0.038, 0.0135], 0.014, undefined, selon(d, Z));
C("bras", paume(0.02, 0.022, -0.004), paume(0.054, 0.0475, -0.008), 0.0155, 0.0132, 0.014);
C("bras", paume(0.054, 0.0475, -0.008), paume(0.08, 0.0565, -0.011), 0.0132, 0.0118, 0.005);
C("bras", paume(0.08, 0.0565, -0.011), paume(0.1, 0.0595, -0.013), 0.0118, 0.0098, 0.004);
// Pied nu : talon, malléoles, cou-de-pied, voûte, cinq orteils.
E("jambe", [0.099, 0.034, -0.03], [0.028, 0.036, 0.034], 0.03);
C("jambe", [0.1, 0.17, -0.03], [0.1, 0.05, -0.036], 0.018, 0.022, 0.035);
E("jambe", [0.071, 0.088, 0.0], [0.011, 0.014, 0.013], 0.014);
E("jambe", [0.129, 0.079, -0.006], [0.011, 0.014, 0.012], 0.014);
C("jambe", [0.1, 0.095, 0.004], [0.098, 0.05, 0.062], 0.034, 0.025, 0.03);
C("jambe", [0.095, 0.05, 0.055], [0.092, 0.024, 0.122], 0.025, 0.0165, 0.024);
C("jambe", [0.113, 0.034, 0.04], [0.122, 0.019, 0.112], 0.021, 0.0145, 0.024);
E("jambe", [0.106, 0.019, 0.112], [0.043, 0.0155, 0.03], 0.014);
for (const [x0, x1, z1, ra] of [[0.0785, 0.0775, 0.188, 0.0128], [0.0985, 0.1, 0.19, 0.0093], [0.1145, 0.117, 0.18, 0.0089], [0.129, 0.1325, 0.167, 0.0085], [0.1415, 0.146, 0.151, 0.0082]] as const) {
  const ph: V = [lerp(x0, x1, 0.55), ra + 0.007, lerp(0.128, z1, 0.55)];
  C("jambe", [x0, 0.018, x0 > 0.13 ? 0.108 : 0.122], ph, ra * 1.02, ra * 0.92, 0.005);
  C("jambe", ph, [x1, ra + 0.001, z1 - ra], ra * 0.92, ra, 0.0025);
}

/** Raccord entre bras, tronc et jambes. */
const FONDU = 0.03;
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
    r = smin(r, q.f(m), q.k);
  }
  return r;
}
/**
 * Relief du pectoral, en épaisseur ajoutée devant : un éventail dont le bord inférieur
 * et le sillon central sont nets, et dont le haut meurt sous la clavicule.
 */
const basPec = (x: number) => 1.303 + 0.016 * lisse(0.045, 0, x) + 11 * Math.max(0, x - 0.072) ** 2;
function pectoral(p: V) {
  const x = Math.abs(p[0]);
  if (p[2] < 0.01 || x > 0.2 || p[1] < 1.27 || p[1] > 1.46) return 0;
  const h = p[1] - basPec(x);
  return 0.0115 * lisse(-0.008, 0.02, h) * lisse(0.15, 0.03, h) * lerp(0.35, 1, lisse(0.0, 0.02, x)) * lisse(0.19, 0.12, x) * lisse(1.455, 1.41, p[1]) * lisse(0.01, 0.045, p[2]);
}
// Le bord exact du short est tracé au pixel par le moteur (`moteur.ts`).
const TAILLE = 1.032, OURLET = 0.714;
const enShort = (p: V) => lisse(TAILLE + 0.004, TAILLE - 0.002, p[1]) * lisse(OURLET - 0.002, OURLET + 0.004, p[1]);
/** Le short : une toile tendue sur le bassin, qui tombe droit sur les cuisses. */
const cuisses = cone([0.09, 0.9, -0.006], [0.101, 0.7, 0.004], 0.094, 0.0885);
const bassin = ell([0, 0.955, -0.012], [0.166, 0.12, 0.108]);
function toile(p: V, peau: number) {
  const m: V = [Math.abs(p[0]), p[1], p[2]];
  const ample = smin(smin(cuisses(m), bassin(m), 0.05), peau - 0.004, 0.03);
  return lerp(ample, peau - 0.006, lisse(0.985, 1.02, p[1]));
}
/** La peau, vêtue du short. */
function corps(p: V) {
  let r = groupe(p, null);
  // Près de l'axe, le miroir crée une arête : la moitié opposée adoucit la jonction.
  if (Math.abs(p[0]) < 0.02) {
    const m = groupe([0.02, p[1], p[2]], null);
    // Dans le dos et sur la nuque, les vertèbres feraient une crête : on lisse tout à fait.
    const dos = p[2] < 0 && p[1] > 0.98 ? 0.0015 : 0.002;
    const nuque = lisse(p[2] < 0 ? 1.38 : 1.42, p[2] < 0 ? 1.42 : 1.45, p[1]) * lisse(1.6, 1.54, p[1]);
    r = lerp(lerp(Math.min(r, m + dos), m, nuque), r, lisse(0, 0.02, Math.abs(p[0])));
  }
  r -= pectoral(p);
  if (Math.abs(p[0]) < 0.3) {
    const s = enShort(p);
    if (s > 0) r = lerp(r, toile(p, r), s);
  }
  // Entrejambe : les deux cuisses restent séparées sous le bassin.
  if (p[1] < 0.785) r = Math.max(r, 0.006 * lisse(0.785, 0.7, p[1]) - Math.abs(p[0]));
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
  const aretes = new Map<string, [number, number]>();
  const face = (a: number, b: number, c: number, e: number, inv: boolean) => {
    if (Math.min(a, b, c, e) < 0) return;
    for (const [u, v] of [[a, b], [b, c], [c, e], [e, a]] as const) aretes.set(u < v ? `${u}-${v}` : `${v}-${u}`, [u, v]);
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
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), aretes: [...aretes.values()].flat() };
}
const pente = (p: V): V => {
  const e = 0.002;
  const g = (i: number) => {
    const a: V = [...p], b: V = [...p];
    a[i]! += e;
    b[i]! -= e;
    return corps(a) - corps(b);
  };
  return norm([g(0), g(1), g(2)]);
};
/** Relief fin ajouté le long de la normale : fibres, tendons. En mètres. */
function fibres(p: V, n: V) {
  const m: V = [Math.abs(p[0]), p[1], p[2]];
  let h = 0;
  // Pectoral : faisceaux en éventail depuis l'aisselle.
  const pec = pectoral(m) / 0.0115;
  if (pec > 0) {
    const a = Math.atan2(m[1] - 1.395, 0.215 - m[0]), r = Math.hypot(m[1] - 1.395, 0.215 - m[0]);
    h += 0.00018 * pec * (Math.sin(a * 41 + 9 * r) + 0.6 * Math.sin(a * 67 - 14 * r));
  }
  // Grand dorsal : faisceaux qui convergent vers le bras.
  if (m[2] < -0.02 && m[1] > 1.03 && m[1] < 1.36 && m[0] > 0.045)
    h += 0.0004 * lisse(1.03, 1.1, m[1]) * lisse(1.36, 1.3, m[1]) * (Math.sin(Math.atan2(1.44 - m[1], 0.24 - m[0]) * 33) + 0.6 * Math.sin(Math.atan2(1.44 - m[1], 0.24 - m[0]) * 57));
  // Tendons du dos du pied, en éventail vers les orteils.
  if (m[1] < 0.1 && m[2] > 0.02 && m[2] < 0.135 && n[1] > 0.2) {
    const v = (m[2] - 0.02) / 0.115, c = lerp(0.1, 0.1105, v), demi = lerp(0.013, 0.033, v);
    h += 0.0011 * lisse(0, 0.25, v) * lisse(1.03, 0.8, v) * lisse(0.2, 0.6, n[1]) * Math.cos(((m[0] - c) / demi) * 2 * Math.PI);
  }
  return h;
}
/**
 * Grave la frontière entre muscles voisins : chaque pièce de la source diffuse sur la
 * peau, et là où deux d'entre elles s'équilibrent passe un sillon.
 */
function graver(pos: Float32Array, idx: Uint32Array) {
  const n = pos.length / 3, K = 4;
  let ids = new Uint16Array(n * K), w = new Float32Array(n * K);
  for (let i = 0; i < n; i++) {
    const m: V = [Math.abs(pos[i * 3]!), pos[i * 3 + 1]!, pos[i * 3 + 2]!];
    // Ni la tête, ni les mains, ni les pieds, ni le short ne viennent de la source.
    if (m[1] > 1.5 || m[1] < 0.11 || (m[1] < TAILLE && m[1] > OURLET && m[0] < 0.3) || dot(sub(m, W), d) > -0.01) continue;
    const g = (["tronc", "bras", "jambe"] as const).reduce((a, b) => (champs[b]!(m) < champs[a]!(m) ? b : a));
    // Le tronc de la source est trop sommaire : il compte pour une seule pièce, on le modèle.
    ids[i * K] = g === "tronc" ? 9999 : champs[g]!.piece(m);
    w[i * K] = 1;
  }
  const tour = () => {
    const ids2 = new Uint16Array(n * K), w2 = new Float32Array(n * K), dep = new Uint32Array(n + 1);
    for (let k = 0; k < idx.length; k++) dep[idx[k]! + 1]!++;
    for (let i = 0; i < n; i++) dep[i + 1]! += dep[i]!;
    const voisin = new Uint32Array(idx.length), c = dep.slice();
    for (let k = 0; k < idx.length; k += 3) for (let e = 0; e < 3; e++) voisin[c[idx[k + e]!]!++] = idx[k + ((e + 1) % 3)]!;
    return () => {
      const somme = new Map<number, number>();
      for (let i = 0; i < n; i++) {
        somme.clear();
        const nb = dep[i + 1]! - dep[i]!;
        const verser = (j: number, f: number) => {
          for (let q = 0; q < K; q++) if (w[j * K + q]!) somme.set(ids[j * K + q]!, (somme.get(ids[j * K + q]!) ?? 0) + f * w[j * K + q]!);
        };
        verser(i, 0.35);
        for (let v = dep[i]!; v < dep[i + 1]!; v++) verser(voisin[v]!, 0.65 / nb);
        const tri = [...somme].sort((a, b) => b[1] - a[1]);
        for (let q = 0; q < K; q++) {
          ids2[i * K + q] = tri[q]?.[0] ?? 0;
          w2[i * K + q] = tri[q]?.[1] ?? 0;
        }
      }
      [ids, w] = [ids2.slice(), w2.slice()];
    };
  };
  const passe = tour();
  for (let t = 0; t < 24; t++) passe();
  const sillon = new Float32Array(n), nor = normales(pos, idx);
  for (let i = 0; i < n; i++) {
    const a = w[i * K]!, b = w[i * K + 1]!;
    if (ids[i * K]! && ids[i * K + 1]!) sillon[i] = lisse(0.25, 1, (2 * b) / (a + b || 1)) * lisse(0.45, 0.85, a + b);
    const v: V = [nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!];
    const p: V = [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!];
    const h = fibres(p, v) - 0.0019 * (sillon[i]! *= Math.abs(p[0]) > 0.24 ? 0.6 : p[1] < 0.8 ? 0.5 : 0.8);
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = p[k]! + v[k]! * h;
  }
  return sillon;
}
/** Normales des sommets, pondérées par l'aire des faces. */
function normales(pos: Float32Array, idx: Uint32Array) {
  const r = new Float32Array(pos.length);
  const pt = (i: number): V => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!];
  for (let k = 0; k < idx.length; k += 3) {
    const a = pt(idx[k]!), f = cross(sub(pt(idx[k + 1]!), a), sub(pt(idx[k + 2]!), a));
    for (let e = 0; e < 3; e++) for (let q = 0; q < 3; q++) r[idx[k + e]! * 3 + q]! += f[q]!;
  }
  for (let i = 0; i < r.length; i += 3) r.set(norm([r[i]!, r[i + 1]!, r[i + 2]!]), i);
  return r;
}
/** Normale repliée sur un octaèdre : deux entiers de 16 bits, sans facettes visibles. */
const replier = (n: V): [number, number] => {
  const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]);
  const x = n[0] / s, y = n[1] / s;
  if (n[2] >= 0) return [x, y];
  return [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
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
    [1.05, 0.07], [1.19, 0.09], [1.485, 0.06], [1.58, 0.035],
  ]);
  const clav = lisse(0.03, 0.16, m[0]) * lisse(1.25, 1.44, p[1]) * lisse(1.565, 1.51, p[1]);
  r = melange(r, new Map([["clav" + c, 1]]), clav);
  const u = dot(sub(m, S), d);
  const tB = lisse(-0.012, 0.03, dT - dB) * lisse(-0.07, 0.015, u + (m[1] - S[1]) * 0.35);
  if (tB > 0) {
    const lat = dot(sub(m, W), d);
    let b = chaine(u, ["epaule", "bras", "avant", "poignet", "main"].map((n) => n + c), [
      [0.045, 0.06], [0.29, 0.055, "coude" + c], [0.42, 0.075], [0.55, 0.03],
    ]);
    // Pouce : à l'écart de l'axe de la main, côté Z.
    const surPouce = lat > 0.02 && lat < 0.115 && m[2] - S[2] > (lat > 0.082 ? 0.0465 : 0.0415 - Math.max(0, 0.062 - lat) * 0.35);
    if (surPouce) b = melange(b, new Map([["pouce" + c, 1]]), lisse(0.025, 0.05, lat));
    else if (lat > 0.07)
      b = chaine(lat, ["main", "doigts", "phal", "bout"].map((n) => n + c), [[0.092, 0.013], [0.131, 0.009], [0.156, 0.007]]);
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
  // Fessiers : peints sur le short, d'un seul tenant.
  if (m[1] < TAILLE && m[1] > 0.8 && m[2] < -0.02 && ((m[0] - 0.062) / 0.076) ** 4 + ((m[1] - 0.918) / 0.068) ** 4 < 1) return "fessiers";
  // Pectoral : exactement l'éventail modelé, sillon central exclu.
  if (m[0] > 0.004 && pectoral(m) > 0.0024 && dT < dB + 0.012) return "pectoraux";
  if (g !== "tronc") {
    // Sur les bras, le modelé déborde la source : à défaut d'étiquette, le volume le plus proche.
    if (g === "bras" && !z && !e) {
      let loin = 0.03;
      for (const q of prims) if (q.z && q.g === g && q.f(m) < loin) {
        loin = q.f(m);
        z = q.z;
      }
      if (dot(sub(m, W), d) > 0) z = null;
    }
    const n = e ? ZONES[e - 1]! : z;
    if (n === "fessiers") return null;
    if ((n === "tibial" && m[1] < 0.13) || (n === "mollets" && m[1] < 0.19)) return null;
    return n === "quadriceps" && m[1] < 0.545 ? null : n;
  }
  if (m[1] > 1.56) return null;
  if (m[2] < -0.02 && m[1] < 1.52) {
    const y = m[1];
    // Trapèze en losange, dorsaux en V, érecteurs en deux bandes le long du sillon.
    if (y > 1.02 && y < 1.3 && m[0] < 0.04) return m[0] > 0.01 ? "lombaires" : null;
    if (y > 1.2 && m[0] < (y < 1.4 ? 0.012 + (y - 1.2) * 0.3 : 0.072 + (y - 1.4) * 1.9)) return "haut_dos";
    if (y > 1.045 && y < 1.36 && m[0] < 0.05 + (y - 1.045) * 0.62) return "dorsaux";
    return null;
  }
  if (m[1] > 1.475 && m[0] < 0.062) return "cou";
  if (m[1] > 1.46) return m[2] < 0.01 ? "haut_dos" : null;
  if (z === "pectoraux" || z === "cou") z = null;
  if (z && z !== "core") return z;
  if (m[1] > 1.43 && m[2] < 0.03) return "haut_dos";
  // Abdominaux et obliques : le haut suit les côtes.
  return m[1] < 1.272 - Math.max(0, m[0] - 0.055) * 0.9 && m[1] > 0.98 && m[2] > 0 ? "core" : null;
}
/** Lisse les zones le long de la peau ; le moteur trace ensuite un bord net au pixel. */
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
    const tri = ZONES.map((_, q) => [q, w[i * l + q]!] as [number, number]).filter(([, v]) => v > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 2);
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
  const { pos, idx } = mailler(Number(process.argv[3] ?? 0.0036));
  const zones = etalerZones(pos, idx, 26);
  const sillon = graver(pos, idx);
  const attrs = normales(pos, idx);
  const [simple, erreur] = MeshoptSimplifier.simplifyWithAttributes(
    idx, pos, 3, attrs, 3, [0.35, 0.35, 0.35], null, 90000 * 3, 0.01,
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
  // Vue filaire : une grille régulière à part, dont on ne garde que les arêtes.
  const grille = mailler(0.017);
  const n = garde.length, total = n + grille.pos.length / 3;
  if (total > 65535) throw new Error(`Trop de sommets : ${total}`);
  const fil = grille.aretes.map((i) => i + n);
  // 24 octets par sommet : position, normale, creux, (libre), os, poids, zones.
  const buf = Buffer.alloc(12 + total * 24 + (tri.length + fil.length) * 2);
  buf.writeUInt32LE(total, 0);
  buf.writeUInt32LE(tri.length, 4);
  buf.writeUInt32LE(fil.length, 8);
  const ecrire = (i: number, p: V, g: V, creux: number, z: number[][]) => {
    const b = 12 + i * 24;
    p.forEach((v, a) => buf.writeInt16LE(Math.round(v * 16000), b + a * 2));
    replier(g).forEach((v, a) => buf.writeInt16LE(Math.round(v * 32767), b + 6 + a * 2));
    buf.writeUInt8(Math.round(255 * creux), b + 10);
    poids(p).forEach(([os, w], a) => {
      buf.writeUInt8(os, b + 12 + a);
      buf.writeUInt8(w, b + 16 + a);
    });
    z.forEach(([q, w], a) => {
      buf.writeUInt8(q!, b + 20 + a);
      buf.writeUInt8(w!, b + 22 + a);
    });
  };
  garde.forEach((o, i) => {
    const p: V = [pos[o * 3]!, pos[o * 3 + 1]!, pos[o * 3 + 2]!];
    const g: V = [attrs[o * 3]!, attrs[o * 3 + 1]!, attrs[o * 3 + 2]!];
    // Creux : une surface encaissée voit la matière revenir devant elle.
    const libre = (e: number) => clamp(corps(add(p, mul(g, e))) / e, 0, 1);
    ecrire(i, p, g, (0.55 * libre(0.012) + 0.45 * libre(0.04)) * (1 - 0.24 * sillon[o]!), zones(o));
  });
  for (let i = 0; i < total - n; i++) {
    const p: V = [grille.pos[i * 3]!, grille.pos[i * 3 + 1]!, grille.pos[i * 3 + 2]!];
    ecrire(n + i, p, pente(p), 1, [[0, 0], [0, 0]]);
  }
  [...tri, ...fil].forEach((v, i) => buf.writeUInt16LE(v, 12 + total * 24 + i * 2));
  await fs.writeFile("public/models/exercises-3d/mannequin.bin", buf);
  console.log({ sommets: n, triangles: tri.length / 3, filaire: fil.length / 2, octets: buf.length, erreur });
}
void main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
