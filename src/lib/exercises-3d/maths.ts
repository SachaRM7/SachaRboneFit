/** Vecteurs et quaternions minimaux : le solveur tourne sans WebGL, donc en test. */
export type V = [number, number, number];
export type Q = [number, number, number, number];
export const RAD = Math.PI / 180;
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: V, b: V) => len(sub(a, b));
export const norm = (a: V): V => {
  const l = len(a);
  return l < 1e-9 ? [0, 0, 0] : mul(a, 1 / l);
};
export const clamp = (x: number, a: number, b: number) =>
  Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpV = (a: V, b: V, t: number): V => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const lisse = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Composante de `a` orthogonale à `axe`, normalisée ; `repli` si elle est nulle. */
export const ortho = (a: V, axe: V, repli: V): V => {
  const r = sub(a, mul(axe, dot(a, axe)));
  if (len(r) > 1e-4) return norm(r);
  const s = sub(repli, mul(axe, dot(repli, axe)));
  return norm(len(s) > 1e-4 ? s : cross(axe, [0.3, 0.5, 0.8]));
};
export const QI: Q = [0, 0, 0, 1];
export const qAxe = (axe: V, angle: number): Q => {
  const s = Math.sin(angle / 2);
  return [axe[0] * s, axe[1] * s, axe[2] * s, Math.cos(angle / 2)];
};
export const qMul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qInv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
export const qRot = (q: Q, v: V): V => {
  const u: V = [q[0], q[1], q[2]];
  const t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[3])), cross(u, t));
};
/** Quaternion de la base orthonormée directe (x, y, z). */
export const qBase = (x: V, y: V, z: V): Q => {
  const tr = x[0] + y[1] + z[2];
  let q: Q;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  } else if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  } else if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  } else {
    const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
    q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
  }
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
export const slerp = (a: Q, b: Q, t: number): Q => {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = c < 0 ? -1 : 1;
  c = Math.abs(c);
  let u = 1 - t,
    v = t;
  if (c < 0.9995) {
    const o = Math.acos(c),
      n = Math.sin(o);
    u = Math.sin(u * o) / n;
    v = Math.sin(v * o) / n;
  }
  v *= s;
  const q: Q = [
    a[0] * u + b[0] * v,
    a[1] * u + b[1] * v,
    a[2] * u + b[2] * v,
    a[3] * u + b[3] * v,
  ];
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
/** [penché vers l'avant, tourné vers la gauche, incliné vers la gauche], en degrés. */
export const euler = ([tangage, lacet, roulis]: V): Q =>
  qMul(
    qAxe([0, 1, 0], lacet * RAD),
    qMul(qAxe([1, 0, 0], tangage * RAD), qAxe([0, 0, 1], -roulis * RAD)),
  );
/** Part de la rotation `q` qui tourne autour de `axe`. */
export const vrille = (q: Q, axe: V): Q => {
  const p = q[0] * axe[0] + q[1] * axe[1] + q[2] * axe[2];
  const l = Math.hypot(p, q[3]);
  return l < 1e-6
    ? QI
    : [(axe[0] * p) / l, (axe[1] * p) / l, (axe[2] * p) / l, q[3] / l];
};
