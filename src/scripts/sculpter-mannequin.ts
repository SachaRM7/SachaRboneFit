/**
 * Sculpte le mannequin 3D : npx tsx src/scripts/sculpter-mannequin.ts
 *
 * Modèle original, sans source tierce. Le corps est une surface implicite faite de
 * muscles (ellipsoïdes et capsules fondus entre eux) ; on la maille, on la simplifie,
 * puis on calcule les poids d'articulation et la zone de chaque muscle.
 */
import fs from "node:fs/promises";
import { MeshoptSimplifier } from "meshoptimizer";
import { INDICE, REPOS } from "../lib/exercises-3d/squelette";
import {
  add, clamp, cross, dot, len, lerp, lerpV, lisse, mul, norm, sub, type V,
} from "../lib/exercises-3d/maths";
import { ZONES, type Zone } from "../lib/exercises-3d/zones";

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

// Tronc
E("tronc", [0, 1.29, -0.005], [0.16, 0.2, 0.105], 0.03);
E("tronc", [0, 1.1, 0.002], [0.12, 0.17, 0.083], 0.05, "core");
E("tronc", [0, 0.955, -0.002], [0.15, 0.115, 0.095], 0.05);
C("tronc", [0, 1.45, -0.02], [0, 1.58, 0], 0.068, 0.06, 0.035, "cou");
C("tronc", [0.02, 1.53, -0.022], [0.165, 1.458, -0.018], 0.042, 0.033, 0.04, "haut_dos");
E("tronc", [0.075, 1.36, -0.072], [0.075, 0.095, 0.036], 0.03, "haut_dos");
E("tronc", [0.076, 1.352, 0.066], [0.09, 0.07, 0.03], 0.028, "pectoraux", selon([-0.12, 1, 0.1], Z));
E("tronc", [0.07, 1.318, 0.075], [0.07, 0.036, 0.024], 0.022, "pectoraux");
E("tronc", [0.135, 1.385, 0.042], [0.06, 0.042, 0.034], 0.03, "pectoraux", selon([-0.3, 1, 0], Z));
E("tronc", [0.126, 1.25, -0.038], [0.05, 0.15, 0.068], 0.03, "dorsaux", selon([0.22, 1, 0], Z));
E("tronc", [0.108, 1.14, 0.035], [0.03, 0.09, 0.05], 0.03, "core");
C("tronc", [0.034, 1.0, -0.072], [0.038, 1.24, -0.082], 0.031, 0.024, 0.02, "lombaires");
for (const [y, r] of [[1.215, 0.03], [1.15, 0.032], [1.085, 0.033], [1.01, 0.04]] as const)
  E("tronc", [0.032, y, 0.074 - (1.21 - y) * 0.03], [0.034, r, 0.018], 0.01, "core");
// Tête lisse de mannequin
E("tronc", [0, 1.692, -0.008], [0.072, 0.088, 0.089], 0.03);
E("tronc", [0, 1.628, 0.02], [0.052, 0.058, 0.06], 0.045);
E("tronc", [0, 1.665, 0.074], [0.012, 0.026, 0.016], 0.02);

// Bras
E("bras", add(S, [0.012, 0.004, 0]), [0.062, 0.084, 0.064], 0.024, "epaules",
  selon([0.45, -1, 0], Z));
E("bras", add(S, [0.004, -0.006, -0.032]), [0.04, 0.062, 0.036], 0.018, "deltoide_posterieur",
  selon([0.45, -1, 0], Z));
C("bras", S, L, 0.04, 0.034, 0.02);
E("bras", sur(S, L, 0.58, 0.02), [0.039, 0.095, 0.036], 0.012, "biceps", selon(d, Z));
E("bras", sur(S, L, 0.5, -0.02, 0.006), [0.044, 0.108, 0.038], 0.012, "triceps", selon(d, Z));
C("bras", L, W, 0.034, 0.023, 0.02, "avant_bras");
E("bras", sur(L, W, 0.27, 0.01, 0.008), [0.041, 0.09, 0.039], 0.018, "avant_bras", selon(d, Z));
// Main
E("bras", sur(W, add(W, d), 0.05), [0.017, 0.056, 0.04], 0.014, undefined, selon(d, Z));
for (const [z, l, r] of [[0.029, 0.17, 0.0094], [0.01, 0.18, 0.0098], [-0.009, 0.173, 0.0094], [-0.027, 0.152, 0.0084]] as const)
  C("bras", sur(W, add(W, d), 0.075, z * 0.92), sur(W, add(W, d), l, z), r + 0.0015, r - 0.001, 0.004);
C("bras", sur(W, add(W, d), 0.025, 0.026), sur(W, add(W, d), 0.066, 0.056, -0.008), 0.0155, 0.012, 0.01);
C("bras", sur(W, add(W, d), 0.066, 0.056, -0.008), sur(W, add(W, d), 0.1, 0.062, -0.014), 0.012, 0.0095, 0.004);

// Jambe
const H = REPOS.cuisseG!, G = REPOS.tibiaG!, A = REPOS.piedG!;
E("jambe", [0.078, 0.915, -0.058], [0.082, 0.092, 0.07], 0.03, "fessiers");
E("jambe", [0.128, 0.955, -0.02], [0.038, 0.07, 0.055], 0.03, "fessiers");
C("jambe", H, G, 0.074, 0.05, 0.03);
E("jambe", [0.105, 0.735, 0.034], [0.06, 0.17, 0.05], 0.02, "quadriceps");
E("jambe", [0.148, 0.71, 0.008], [0.04, 0.165, 0.056], 0.02, "quadriceps");
E("jambe", [0.071, 0.6, 0.026], [0.033, 0.07, 0.036], 0.018, "quadriceps");
E("jambe", [0.052, 0.8, 0.0], [0.045, 0.13, 0.055], 0.025, "adducteurs");
E("jambe", [0.122, 0.7, -0.038], [0.036, 0.16, 0.036], 0.016, "ischios");
E("jambe", [0.078, 0.69, -0.04], [0.034, 0.16, 0.036], 0.016, "ischios");
E("jambe", [0.1, 0.502, 0.03], [0.034, 0.036, 0.022], 0.02);
C("jambe", G, add(A, [0, 0.03, 0]), 0.045, 0.031, 0.02);
E("jambe", [0.078, 0.375, -0.028], [0.04, 0.1, 0.04], 0.014, "mollets");
E("jambe", [0.122, 0.385, -0.024], [0.037, 0.098, 0.039], 0.014, "mollets");
E("jambe", [0.1, 0.27, -0.02], [0.034, 0.1, 0.03], 0.02, "mollets");
E("jambe", [0.112, 0.35, 0.018], [0.028, 0.12, 0.024], 0.018, "tibial");
// Pied chaussé
E("jambe", [0.1, 0.045, -0.032], [0.037, 0.05, 0.043], 0.025);
C("jambe", [0.1, 0.055, 0], [0.105, 0.03, 0.12], 0.042, 0.036, 0.03);
E("jambe", [0.106, 0.024, 0.15], [0.045, 0.03, 0.058], 0.025);

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
function groupe(p: V, g: Groupe | null, marge = 0.09) {
  let r = 1;
  const m: V = [Math.abs(p[0]), p[1], p[2]];
  for (const q of prims) {
    if (g && q.g !== g) continue;
    if (len(sub(m, q.c)) - q.r > marge) continue;
    r = smin(r, q.f(m), q.k);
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
    r = lerp(Math.min(r, m + 0.004), r, Math.abs(p[0]) / 0.02);
  }
  if (Math.abs(p[0]) < 0.3) {
    r -= enShort(p) * 0.006 + enChaussure(p) * 0.004;
  }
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
function zones(p: V) {
  const m: V = [Math.abs(p[0]), p[1], p[2]];
  const v = new Map<Zone, number>();
  for (const q of prims)
    if (q.z) {
      const w = lisse(0.019, 0.004, q.f(m));
      if (w > (v.get(q.z) ?? 0)) v.set(q.z, w);
    }
  const tri = [...v].filter(([, w]) => w > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 2);
  while (tri.length < 2) tri.push([ZONES[0]!, 0]);
  return tri.map(([z, w]) => [ZONES.indexOf(z), Math.round(w * 255)]);
}

async function main() {
  await MeshoptSimplifier.ready;
  const { pos, idx } = mailler(0.0042);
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
    zones(p).forEach(([z, w], a) => {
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
