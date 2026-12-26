// Poser le Coach : on place les contrôleurs, la cinématique inverse de Blender plie bras et jambes.
// Lieux : [x vers sa gauche, vers l'avant, vers le haut]. Angles en degrés : [pencher en avant, tourner vers sa gauche, incliner].
import { B as BR, MAINS, POUCE_FERME, POUCE_LEVE } from "./bras.js";
import { Vector, Matrix, Quaternion } from "mathutils";
const R = Math.PI / 180, V = ([x, f, h]) => Vector([x, -f, h]);
export const quat = ([a, b, c]) => { const q = (axe, t) => Quaternion(axe, t * R); return q([0, 1, 0], b).matmul(q([1, 0, 0], a)).matmul(q([0, 0, 1], c)); };
const repere = (d, n) => { const y = V(d).normalized(), z0 = V(n), z = z0.sub(y.mul(z0.dot(y))).normalized(), x = y.cross(z); return [x, y, z]; };
const matrice = ([x, y, z], p) => Matrix([[x[0], y[0], z[0], p[0]], [x[1], y[1], z[1], p[1]], [x[2], y[2], z[2], p[2]], [0, 0, 0, 1]]);
/** Main : p poignet, c vers où pointe le coude, d les doigts, n la paume, f fermeture [index, majeur, auriculaire, pouce], e écart. */
export function poser(rig, p, image = null) {
  const b = (n) => rig.pose.bones.get(n);
  // Une rotation a deux écritures : on garde la plus proche de la précédente, sinon le membre ferait un tour entre deux clés.
  const proche = (o, q) => { const a = o.rotation_quaternion; o.rotation_quaternion = a.w * q.w + a.x * q.x + a.y * q.y + a.z * q.z < 0 ? [-q.w, -q.x, -q.y, -q.z] : [q.w, q.x, q.y, q.z]; };
  const cle = (o, quoi) => { if (image !== null) for (const q of quoi) o.keyframe_insert(q, { frame: image }); };
  const tourner = (n, a) => { const o = b(n); proche(o, quat(a)); cle(o, ["rotation_quaternion"]); };
  const [bx, bf, bh] = p.bassin ?? [0, 0, 0]; const ba = b("bassin"); ba.location = [bx, bh, bf]; cle(ba, ["location"]);
  tourner("bassin", p.br ?? [0, 0, 0]); tourner("ventre", p.ventre ?? [0, 0, 0]); tourner("poitrine", p.buste ?? [0, 0, 0]); tourner("cou", p.cou ?? [0, 0, 0]); tourner("tete", p.tete ?? [0, 0, 0]);
  const placer = (n, m) => { const o = b(n), local = rig.data.bones.get(n).matrix_local.inverted().matmul(m); const [l, q] = local.decompose(); o.location = l; proche(o, q); cle(o, ["location", "rotation_quaternion"]); };
  for (const [c, k] of [["G", 1], ["D", -1]]) {
    const m = p[`m${c}`], w = V(m.p); placer(`IK.main${c}`, matrice(repere(m.d, m.n), w));
    const ep = Vector([k * BR.X, -BR.F, BR.EP]), mil = ep.add(w).mul(0.5), co = mil.add(V(m.c).normalized().mul(0.6)); placer(`IK.coude${c}`, matrice([Vector([1, 0, 0]), Vector([0, 0, 1]), Vector([0, -1, 0])], co));
    const f = m.f ?? [0, 0, 0, 0], e = m.e ?? 1;
    ["index", "majeur", "auriculaire"].forEach((n, i) => { const x = f[i], ev = MAINS[n][2]; tourner(`${n}1${c}`, [2 + 86 * x, 0, k * ev * ((1 - x) * (e - 1) - x)]); tourner(`${n}2${c}`, [2 + 96 * x, 0, 0]); });
    // Le pouce se dirige : ouvert au repos, couché sur le poing à 1, dressé à −1.
    const x = f[3], t = MAINS.pouce[2] * R, r0 = V([k * Math.sin(t), 0, -Math.cos(t)]), but = x < 0 ? POUCE_LEVE : POUCE_FERME, tot = but.map(([a, b2, c2]) => r0.rotation_difference(r0.lerp(V([k * a, b2, c2]).normalized(), Math.abs(x)).normalized()));
    const R1 = rig.data.bones.get(`pouce1${c}`).matrix_local.to_quaternion(), R2 = rig.data.bones.get(`pouce2${c}`).matrix_local.to_quaternion();
    const o1 = b(`pouce1${c}`), o2 = b(`pouce2${c}`); proche(o1, R1.inverted().matmul(tot[0]).matmul(R1)); proche(o2, R2.inverted().matmul(tot[0].inverted()).matmul(tot[1]).matmul(R2)); cle(o1, ["rotation_quaternion"]); cle(o2, ["rotation_quaternion"]);
    const q = p[`p${c}`], cap = (q.cap ?? 0) * R, pi = (q.pointe ?? 0) * R; const y = [Math.sin(cap) * Math.cos(pi), Math.cos(cap) * Math.cos(pi), Math.sin(pi)], z = [-Math.sin(cap) * Math.sin(pi), -Math.cos(cap) * Math.sin(pi), Math.cos(pi)];
    placer(`IK.pied${c}`, matrice(repere(q.d ?? y, q.h ?? z), V(q.p))); const g = b(`IK.genou${c}`); const gm = q.genou ? V(q.genou).normalized().mul(0.7).add(V(q.p).add(Vector([k * 0.098, 0, 0.46])).mul(0.5)) : null;
    if (gm) { const m2 = matrice(repere(q.d ?? y, q.h ?? z), V(q.p)).matmul(rig.data.bones.get(`IK.pied${c}`).matrix_local.inverted()); const l = rig.data.bones.get(`IK.genou${c}`).matrix_local.inverted().matmul(m2.inverted()).matmul(gm); g.location = l; } else g.location = [0, 0, 0]; cle(g, ["location"]);
  }
}
