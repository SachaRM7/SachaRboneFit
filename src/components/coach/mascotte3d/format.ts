/** Lit `public/coach-mascot/3d/coach.bin`, écrit par `src/scripts/mascotte-3d/empaqueter.py`. */
export type Tableau = Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array | Float32Array;
type Zone = [debut: number, taille: number, type: string];
interface Maille { n: string; m: string; p: Zone; i: Zone; os: Zone; po: Zone; no?: Zone; uv?: Zone; a?: Zone; cles?: Record<string, Zone> }
interface Entete { os: { n: string; p: number; t: number[]; q: number[] }[]; mailles: Maille[]; boite: [number[], number[]]; clips: Record<string, { d: number; nb: number; r: Record<string, Zone>; b: Zone | null }> }
export interface MailleLue { nom: string; matiere: string; positions: Float32Array; index: Tableau; os: Uint8Array; poids: Uint8Array; normales?: Tableau; uv?: Tableau; alpha?: Tableau; cles?: Record<string, Float32Array> }
export interface Clip { duree: number; images: number; rotations: Map<number, Int16Array>; bassin: Float32Array | null }
export interface Paquet { os: Entete["os"]; mailles: MailleLue[]; clips: Record<string, Clip> }

const TYPES: Record<string, new (b: ArrayBuffer, o: number, n: number) => Tableau> = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array };

export function lirePaquet(brut: ArrayBuffer): Paquet {
  const n = new DataView(brut).getUint32(0, true);
  const e = JSON.parse(new TextDecoder().decode(new Uint8Array(brut, 4, n))) as Entete;
  const zone = ([debut, taille, type]: Zone) => new TYPES[type]!(brut, 4 + n + debut, taille);
  const [mini, maxi] = e.boite;
  const etaler = (z: Zone) => { const q = zone(z), r = new Float32Array(q.length); for (let i = 0; i < q.length; i++) r[i] = mini[i % 3]! + (q[i]! / 65535) * (maxi[i % 3]! - mini[i % 3]!); return r; };
  const ecart = (z: Zone) => { const q = zone(z), r = new Float32Array(q.length); for (let i = 0; i < q.length; i++) r[i] = q[i]! / 100000; return r; };
  return {
    os: e.os,
    mailles: e.mailles.map((m) => ({
      nom: m.n, matiere: m.m, positions: etaler(m.p), index: zone(m.i), os: zone(m.os) as Uint8Array, poids: zone(m.po) as Uint8Array,
      normales: m.no && zone(m.no), uv: m.uv && zone(m.uv), alpha: m.a && zone(m.a), cles: m.cles && Object.fromEntries(Object.entries(m.cles).map(([k, z]) => [k, ecart(z)])),
    })),
    clips: Object.fromEntries(Object.entries(e.clips).map(([k, c]) => [k, { duree: c.d, images: c.nb, bassin: c.b && (zone(c.b) as Float32Array), rotations: new Map(Object.entries(c.r).map(([o, z]) => [Number(o), zone(z) as Int16Array])) }])),
  };
}
