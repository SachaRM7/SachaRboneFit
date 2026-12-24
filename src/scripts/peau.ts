/**
 * De l'anatomie à la peau : des muscles et des os (maillages ouverts, disjoints) à un
 * volume plein et lisse, sous forme de champ de distance échantillonnable.
 */
import fs from "node:fs/promises";
import { clamp, lerp, type V } from "../lib/exercises-3d/maths";

export interface Triangle {
  a: V;
  b: V;
  c: V;
  /** Épaisseur ajoutée autour de la surface, en mètres. */
  e: number;
  /** Étiquette du muscle, 0 si aucune. */
  z: number;
  /** Pièce anatomique, 0 si elle est trop petite pour marquer la peau. */
  n: number;
}
export interface Composante {
  groupe: string;
  tris: [V, V, V][];
  min: V;
  max: V;
  centre: V;
}

/** Lit un GLB et sépare chaque pièce anatomique (composante connexe). */
export async function lirePieces(chemin: string): Promise<Composante[]> {
  const d = await fs.readFile(chemin);
  const taille = d.readUInt32LE(12);
  const j = JSON.parse(d.subarray(20, 20 + taille).toString());
  const bin = d.subarray(28 + taille);
  const lire = (i: number) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView];
    const n = a.type === "VEC3" ? 3 : 1, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count * n }, (_, k) =>
      a.componentType === 5126 ? bin.readFloatLE(o + k * 4) : a.componentType === 5125 ? bin.readUInt32LE(o + k * 4) : bin.readUInt16LE(o + k * 2));
  };
  const pieces: Composante[] = [];
  for (const noeud of j.nodes) {
    if (noeud.mesh === undefined) continue;
    const prim = j.meshes[noeud.mesh].primitives[0];
    const p = lire(prim.attributes.POSITION), idx = lire(prim.indices);
    const n = p.length / 3, chef = Int32Array.from({ length: n }, (_, i) => i);
    const trouver = (x: number) => {
      while (chef[x] !== x) x = chef[x] = chef[chef[x]!]!;
      return x;
    };
    const vus = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const cle = [0, 1, 2].map((k) => Math.round(p[i * 3 + k]! * 1e5)).join();
      const deja = vus.get(cle);
      if (deja === undefined) vus.set(cle, i);
      else chef[trouver(i)] = trouver(deja);
    }
    for (let i = 0; i < idx.length; i += 3) {
      chef[trouver(idx[i]!)] = trouver(idx[i + 1]!);
      chef[trouver(idx[i + 1]!)] = trouver(idx[i + 2]!);
    }
    const pt = (i: number): V => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
    const par = new Map<number, Composante>();
    for (let i = 0; i < idx.length; i += 3) {
      const r = trouver(idx[i]!);
      let c = par.get(r);
      if (!c) par.set(r, (c = { groupe: noeud.name, tris: [], min: [9, 9, 9], max: [-9, -9, -9], centre: [0, 0, 0] }));
      const t: [V, V, V] = [pt(idx[i]!), pt(idx[i + 1]!), pt(idx[i + 2]!)];
      c.tris.push(t);
      for (const q of t) for (let k = 0; k < 3; k++) {
        c.min[k] = Math.min(c.min[k]!, q[k]!);
        c.max[k] = Math.max(c.max[k]!, q[k]!);
        c.centre[k]! += q[k]!;
      }
    }
    for (const c of par.values()) {
      c.centre = c.centre.map((v) => v / (c.tris.length * 3)) as V;
      pieces.push(c);
    }
  }
  return pieces;
}

/** Distance au carré d'un point à un triangle (Ericson). */
function dist2(px: number, py: number, pz: number, { a, b, c }: Triangle) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  const apx = px - a[0], apy = py - a[1], apz = pz - a[2];
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let v = 0, w = 0;
  if (!(d1 <= 0 && d2 <= 0)) {
    const bpx = px - b[0], bpy = py - b[1], bpz = pz - b[2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = px - c[0], cpy = py - c[1], cpz = pz - c[2];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) v = 1;
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3);
    else if (d6 >= 0 && d5 <= d6) w = 1;
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      v = 1 - w;
    } else {
      const s = 1 / (va + vb + vc || 1e-12);
      v = vb * s;
      w = vc * s;
    }
  }
  const x = apx - abx * v - acx * w, y = apy - aby * v - acy * w, z = apz - abz * v - acz * w;
  return x * x + y * y + z * z;
}

/** Transformée de distance exacte (Felzenszwalb), en voxels au carré. */
function edt(plein: Uint8Array, n: V) {
  const [nx, ny, nz] = n;
  const f = new Float32Array(plein.length);
  for (let i = 0; i < f.length; i++) f[i] = plein[i] ? 0 : 1e9;
  const max = Math.max(nx, ny, nz);
  const g = new Float32Array(max), v = new Int32Array(max), z = new Float32Array(max + 1);
  const passe = (debut: number, pas: number, l: number) => {
    for (let i = 0; i < l; i++) g[i] = f[debut + i * pas]!;
    let k = 0;
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    for (let q = 1; q < l; q++) {
      let s = (g[q]! + q * q - (g[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) {
        k--;
        s = (g[q]! + q * q - (g[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      }
      v[++k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < l; q++) {
      while (z[k + 1]! < q) k++;
      f[debut + q * pas] = (q - v[k]!) ** 2 + g[v[k]!]!;
    }
  };
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) passe(nx * (b + ny * c), 1, nx);
  for (let c = 0; c < nz; c++) for (let a = 0; a < nx; a++) passe(a + nx * ny * c, nx, ny);
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) passe(a + nx * b, nx * ny, nz);
  return f;
}
function flouter(f: Float32Array, n: V, sigma: number) {
  const r = Math.ceil(sigma * 2.5), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const s = k.reduce((a, b) => a + b, 0);
  const [nx, ny, nz] = n, pas = [1, nx, nx * ny];
  let src: Float32Array = f;
  for (let axe = 0; axe < 3; axe++) {
    const dst = new Float32Array(src.length), p = pas[axe]!, l = n[axe]!;
    for (let c = 0, i = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++, i++) {
      const u = axe === 0 ? a : axe === 1 ? b : c;
      let v = 0;
      for (let q = -r; q <= r; q++) v += k[q + r]! * src[i + (clamp(u + q, 0, l - 1) - u) * p]!;
      dst[i] = v / s;
    }
    src = dst;
  }
  return src;
}

export interface Champ {
  (p: V): number;
  etiquette(p: V): number;
  piece(p: V): number;
}
/**
 * Enveloppe des triangles : les creux de moins de `pont` sont comblés, l'intérieur est
 * plein. `noyau` marque un volume d'office intérieur (bassin, cage thoracique).
 */
export function envelopper(tris: Triangle[], o: { pas: number; pont: number; lissage: number; noyau?: (p: V) => boolean }): Champ {
  const min: V = [9, 9, 9], max: V = [-9, -9, -9];
  for (const t of tris) for (const q of [t.a, t.b, t.c]) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k]!, q[k]!);
    max[k] = Math.max(max[k]!, q[k]!);
  }
  const marge = o.pont + 0.04;
  const m0 = min.map((v, i) => (i === 0 ? Math.max(v - marge, -0.07) : v - marge)) as V;
  const n = max.map((v, i) => Math.ceil((v + marge - m0[i]!) / o.pas) + 1) as V;
  const [nx, ny, nz] = n, N = nx * ny * nz;
  const plein = new Uint8Array(N), proche = new Float32Array(N).fill(1e9), etq = new Uint8Array(N), num = new Uint16Array(N);
  const bande = 0.014;
  for (const t of tris) {
    const lo: number[] = [], hi: number[] = [];
    for (let k = 0; k < 3; k++) {
      lo.push(Math.max(0, Math.floor((Math.min(t.a[k]!, t.b[k]!, t.c[k]!) - bande - m0[k]!) / o.pas)));
      hi.push(Math.min(n[k]! - 1, Math.ceil((Math.max(t.a[k]!, t.b[k]!, t.c[k]!) + bande - m0[k]!) / o.pas)));
    }
    for (let c = lo[2]!; c <= hi[2]!; c++) for (let b = lo[1]!; b <= hi[1]!; b++) for (let a = lo[0]!; a <= hi[0]!; a++) {
      const d = Math.sqrt(dist2(m0[0] + a * o.pas, m0[1] + b * o.pas, m0[2] + c * o.pas, t)) - t.e;
      const i = a + nx * (b + ny * c);
      if (d < proche[i]!) {
        proche[i] = d;
        etq[i] = t.z;
        num[i] = t.n;
        if (d < 0) plein[i] = 1;
      }
    }
  }
  if (o.noyau) for (let c = 0, i = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++, i++)
    if (o.noyau([m0[0] + a * o.pas, m0[1] + b * o.pas, m0[2] + c * o.pas])) plein[i] = 1;
  // Fermeture : dilater, remplir depuis l'extérieur, éroder d'autant.
  const R = o.pont / o.pas, loin = edt(plein, n), dehors = new Uint8Array(N), pile: number[] = [];
  const pousser = (i: number) => {
    if (!dehors[i] && loin[i]! > R * R) {
      dehors[i] = 1;
      pile.push(i);
    }
  };
  // La face x minimale coupe le corps en deux : on n'entre pas par là.
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) pousser(nx - 1 + nx * (b + ny * c));
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    pousser(a + nx * b);
    pousser(a + nx * (b + ny * (nz - 1)));
  }
  while (pile.length) {
    const i = pile.pop()!, a = i % nx, b = Math.floor(i / nx) % ny, c = Math.floor(i / (nx * ny));
    if (a > 0) pousser(i - 1);
    if (a < nx - 1) pousser(i + 1);
    if (b > 0) pousser(i - nx);
    if (b < ny - 1) pousser(i + nx);
    if (c > 0) pousser(i - nx * ny);
    if (c < nz - 1) pousser(i + nx * ny);
  }
  const versDehors = edt(dehors, n), corps = new Uint8Array(N), vide = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    corps[i] = versDehors[i]! > R * R ? 1 : 0;
    vide[i] = corps[i] ? 0 : 1;
  }
  const dOut = edt(corps, n), dIn = edt(vide, n);
  let champ: Float32Array = new Float32Array(N);
  for (let i = 0; i < N; i++) champ[i] = (corps[i] ? 0.5 - Math.sqrt(dIn[i]!) : Math.sqrt(dOut[i]!) - 0.5) * o.pas;
  champ = flouter(champ, n, o.lissage);
  const indice = (p: V) => {
    const u = [0, 1, 2].map((k) => (p[k]! - m0[k]!) / o.pas);
    return u;
  };
  const f = ((p: V) => {
    const u = indice(p);
    // Hors de la grille, on borne et on ajoute la distance restante.
    let reste = 0;
    const i: number[] = [], t: number[] = [];
    for (let k = 0; k < 3; k++) {
      const c = clamp(u[k]!, 0, n[k]! - 1.001);
      reste = Math.max(reste, Math.abs(u[k]! - c));
      i.push(Math.floor(c));
      t.push(c - Math.floor(c));
    }
    // Loin du corps, la valeur exacte n'importe pas.
    if (reste * o.pas > 0.05) return reste * o.pas + 0.02;
    const at = (a: number, b: number, c: number) => champ[i[0]! + a + nx * (i[1]! + b + ny * (i[2]! + c))]!;
    const x = (b: number, c: number) => lerp(at(0, b, c), at(1, b, c), t[0]!);
    return lerp(lerp(x(0, 0), x(1, 0), t[1]!), lerp(x(0, 1), x(1, 1), t[1]!), t[2]!) + reste * o.pas;
  }) as Champ;
  const chercher = (p: V, dans: Uint8Array | Uint16Array) => {
    const u = indice(p).map((v, k) => clamp(Math.round(v), 0, n[k]! - 1));
    // Au-dessus d'un creux comblé, le muscle le plus proche est à quelques voxels.
    let mieux = 0, d = 1e9;
    for (let c = -2; c <= 2; c++) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const x = u[0]! + a, y = u[1]! + b, z = u[2]! + c;
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      const i = x + nx * (y + ny * z), q = proche[i]! + Math.hypot(a, b, c) * o.pas;
      if (q < d) {
        d = q;
        mieux = dans[i]!;
      }
    }
    return mieux;
  };
  f.etiquette = (p) => chercher(p, etq);
  f.piece = (p) => chercher(p, num);
  return f;
}
