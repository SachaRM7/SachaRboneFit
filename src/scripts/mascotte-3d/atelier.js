// Les outils de l'atelier, appliqués à la scène ouverte dans Baku.
// Repère : x vers la gauche du Coach, `f` vers l'avant, `h` vers le haut ; 1 unité = 1 000 px des planches.
import bpy from "bpy";
import { Vector, Matrix } from "mathutils";
const D = bpy.data, C = bpy.context;
export const P = ([x, f, h]) => [x, -f, h];
export const actif = (o) => { for (const x of [...D.objects]) x.select_set(false); o.select_set(true); C.view_layer.objects.active = o; return o; };
export const appliquer = (o) => { actif(o); for (const m of [...o.modifiers]) bpy.ops.object.modifier_apply({ modifier: m.name }); return o; };
const mod = (o, type, r = {}) => { const m = o.modifiers.new(type, type); for (const [k, v] of Object.entries(r)) m[k] = v; return m; };
export const modifier = mod;
const figer = (o) => { actif(o); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true }); return o; };

/** Un volume de départ : un cube lissé, plus ou moins tiré vers la sphère (1 = œuf, 0,6 = coussin). */
export function masse(nom, c, r, rond = 1, rot = [0, 0, 0], finesse = 5) {
  bpy.ops.mesh.primitive_cube_add({ size: 2 }); const o = C.active_object; o.name = nom;
  mod(o, "SUBSURF", { levels: finesse, render_levels: finesse, subdivision_type: "SIMPLE" }); mod(o, "CAST", { cast_type: "SPHERE", factor: rond, radius: 0, use_radius_as_size: false, size: 1 });
  appliquer(o); o.scale = [r[0], r[1], r[2]]; o.rotation_euler = rot.map((a) => (a * Math.PI) / 180); o.location = P(c); return figer(o);
}
/** Une boîte aux arêtes arrondies. `coins` : rayon des quatre arêtes qui filent vers l'avant. */
export function boite(nom, c, t, coins, chanfrein = 0.004, pas = 8, pasChanfrein = 3) {
  bpy.ops.mesh.primitive_cube_add({ size: 1 }); const o = C.active_object; o.name = nom; o.scale = t; o.location = P(c); figer(o);
  const w = o.data.attributes.new("bevel_weight_edge", "FLOAT", "EDGE"); o.data.edges.forEach?.(() => 0);
  for (const e of o.data.edges) { const [a, b] = [...e.vertices].map((i) => o.data.vertices[i].co); w.data[e.index].value = Math.abs(a.y - b.y) > 1e-5 ? 1 : 0; }
  mod(o, "BEVEL", { width: coins, segments: pas, limit_method: "WEIGHT" }); appliquer(o);
  if (chanfrein) { mod(o, "BEVEL", { width: chanfrein, segments: pasChanfrein, limit_method: "ANGLE", angle_limit: 0.9 }); appliquer(o); } return o;
}
export function cylindre(nom, c, r, h, axe = "h", chanfrein = 0.004, cotes = 48) {
  bpy.ops.mesh.primitive_cylinder_add({ vertices: cotes, radius: r, depth: h }); const o = C.active_object; o.name = nom;
  o.rotation_euler = axe === "x" ? [0, Math.PI / 2, 0] : axe === "f" ? [Math.PI / 2, 0, 0] : [0, 0, 0]; o.location = P(c); figer(o);
  if (chanfrein) { mod(o, "BEVEL", { width: chanfrein, segments: 3, limit_method: "ANGLE", angle_limit: 0.9 }); appliquer(o); } return o;
}
export function joindre(nom, objs) { for (const x of [...D.objects]) x.select_set(false); for (const o of objs) o.select_set(true); C.view_layer.objects.active = objs[0]; if (objs.length > 1) bpy.ops.object.join(); const o = C.active_object; o.name = nom; o.data.name = nom; return o; }
/** Fond plusieurs volumes en une seule peau, puis adoucit les raccords. */
export function fondre(nom, objs, grain = 0.003, douceur = 12) {
  // Une vraie union, volume après volume : aucune paroi ne reste à l'intérieur, la pièce pourra être tranchée.
  let o = objs[0]; for (const x of objs.slice(1)) couper(o, x, "UNION"); o = joindre(nom, [o]); mod(o, "REMESH", { mode: "VOXEL", voxel_size: grain, use_smooth_shade: true });
  if (douceur) mod(o, "SMOOTH", { factor: 0.5, iterations: douceur }); return appliquer(o);
}
export function couper(o, outil, operation = "DIFFERENCE") { const avant = o.data.copy(); mod(o, "BOOLEAN", { operation, object: outil, solver: "MANIFOLD" }); appliquer(o); if (!o.data.vertices.length) { o.data = avant; mod(o, "BOOLEAN", { operation, object: outil, solver: "EXACT" }); appliquer(o); couper.repli = (couper.repli ?? 0) + 1; } D.objects.remove(outil); return o; }
/** Un second dégrossi : après une coupe, la peau redevient régulière et les arêtes s'adoucissent. */
export function refondre(o, grain, douceur) { mod(o, "REMESH", { mode: "VOXEL", voxel_size: grain, use_smooth_shade: true }); if (douceur) mod(o, "SMOOTH", { factor: 0.5, iterations: douceur }); return appliquer(o); }

const VUES = { devant: [[0, 1, 0], (a, h) => [a, -2, h]], dos: [[0, -1, 0], (a, h) => [a, 2, h]], gauche: [[-1, 0, 0], (a, h) => [2, -a, h]], dessus: [[0, 0, -1], (a, f) => [a, -f, 3]] };
/** Pose un tracé dessiné de face (ou de dos, de côté) sur la surface, comme on trace au crayon sur l'argile. */
export function projeter(o, vue, points, pas = 0.004) {
  const [dir, dep] = VUES[vue]; const r = [];
  const lisse = []; for (let i = 0; i < points.length - 1; i++) {   // Catmull-Rom entre les points donnés
    const p = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]; const n = Math.max(2, Math.ceil(Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) / pas));
    for (let k = 0; k < n; k++) { const t = k / n; lisse.push([0, 1].map((a) => 0.5 * (2 * p[1][a] + (p[2][a] - p[0][a]) * t + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t + (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t ** 3))); } }
  lisse.push(points[points.length - 1]);
  for (const [a, b] of lisse) { const [ok, lieu] = o.ray_cast(dep(a, b), dir); if (ok) r.push([lieu.x, lieu.y, lieu.z]); } return r;
}
/** Un joint qui fait le tour d'un membre, à la hauteur `h(angle)` ; l'angle 0 regarde devant, 90° regarde dehors. */
export function tour(o, [cx, cf], h, larg = 0.009, prof = 0.005) {
  const c = []; for (let k = 0; k <= 96; k++) { const a = (k / 96) * 2 * Math.PI, d = [Math.sin(a), -Math.cos(a)]; const [ok, l] = o.ray_cast([cx + d[0] * 0.3, -cf + d[1] * 0.3, h(a)], [-d[0], -d[1], 0]); if (ok) c.push([l.x, l.y, l.z]); } return { couture: true, curve: c, larg, prof };
}
/** Une couture : un sillon fin, et la matière qui s'affaisse doucement de part et d'autre. `miroir` : tracée aussi en face. */
export const couture = (o, vue, points, larg = 0.007, prof = 0.0035, miroir = false) => ({ couture: true, curve: projeter(o, vue, points, 0.003), larg, prof, ...(miroir ? { mirror: "x" } : {}) });
export async function sculpter(o, traits) {
  const strokes = []; const m = (t) => (t.mirror ? { mirror: t.mirror } : {});
  for (const t of traits) { if (!t.couture) { strokes.push(t); continue; } if (t.curve.length < 2) continue;
    strokes.push({ op: "deflate", curve: t.curve, radius: t.larg * 2.2, strength: t.prof * 0.28, falloff: "smooth", topology_aware: false, ...m(t) }, { op: "deflate", curve: t.curve, radius: Math.max(0.0046, t.larg * 0.60), strength: t.prof * 0.95, falloff: "smooth", topology_aware: false, ...m(t) }); }
  await ba.mesh.sculpt_strokes({ object: o.name, space: "object", strokes });
}
export function lisser(o) { for (const p of o.data.polygons) p.use_smooth = true; return o; }
/** Agrandissement de la main autour du poignet : les gants des planches sont plus grands que nature. */
export const MAIN = 1.13;
export const deplacer = (o, d) => { o.data.transform(Matrix.Translation(Vector(P(d)))); };
export const grandir = (o, c, k) => { const [x, y, z] = P(c); o.data.transform(Matrix([[k, 0, 0, x * (1 - k)], [0, k, 0, y * (1 - k)], [0, 0, k, z * (1 - k)], [0, 0, 0, 1]])); };
/** La tête des planches est un peu plus haute et plus grande que le premier dégrossi. */
export const enTete = (o) => { const k = 1.035, d = 0.024, h = 0.765; o.data.transform(Matrix([[k, 0, 0, 0], [0, k, 0, 0.012 * (1 - k)], [0, 0, k, h * (1 - k) + d], [0, 0, 0, 1]]), { shape_keys: true }); };
const copier = (o, nom) => { const c = D.objects.new(nom, o.data.copy()); C.scene.collection.objects.link(c); return c; };
/** Creuse dans `femelle` le logement de `male`, avec un jeu tout autour : les deux pièces s'emboîtent sans se toucher. */
export function emboiter(femelle, male, jeu = 0.0035) { const m = copier(male, "empreinte"); mod(m, "REMESH", { mode: "VOXEL", voxel_size: 0.0045 }); mod(m, "SMOOTH", { iterations: 2 }); mod(m, "DISPLACE", { strength: jeu, mid_level: 0, direction: "NORMAL" }); appliquer(m); return couper(femelle, m); }
/** Une lame : un trait dessiné de face, étiré dans la profondeur, qui tranche la pièce de part en part. */
export function lame(points, epaisseur = 0.0036, de = 0.35, a = -0.35) {
  const v = [], f = [], n = points.length; for (const [x, h] of points) v.push([x, -de, h], [x, -a, h]); for (let i = 0; i < n - 1; i++) f.push([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]);
  const me = D.meshes.new("lame"); me.from_pydata(v, [], f); me.update(); const o = D.objects.new("lame", me); C.scene.collection.objects.link(o); mod(o, "SOLIDIFY", { thickness: epaisseur, offset: 0, use_even_offset: true }); appliquer(o); actif(o); bpy.ops.object.mode_set({ mode: "EDIT" }); bpy.ops.mesh.select_all({ action: "SELECT" }); bpy.ops.mesh.normals_make_consistent({ inside: false }); bpy.ops.object.mode_set({ mode: "OBJECT" }); return o;
}
export const courbe = (p, pas = 0.012) => { const r = []; for (let i = 0; i < p.length - 1; i++) { const q = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]], n = Math.max(1, Math.round(Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) / pas)); for (let k = 0; k < n; k++) { const t = k / n; r.push([0, 1].map((a) => 0.5 * (2 * q[1][a] + (q[2][a] - q[0][a]) * t + (2 * q[0][a] - 5 * q[1][a] + 4 * q[2][a] - q[3][a]) * t * t + (3 * q[1][a] - q[0][a] - 3 * q[2][a] + q[3][a]) * t ** 3))); } } r.push(p[p.length - 1]); return r; };
/** Sépare un bloc tranché en pièces indépendantes, et jette les miettes. */
export function detacher(o, miettes = 60) { actif(o); const avant = new Set([...D.objects].map((x) => x.name)); bpy.ops.object.mode_set({ mode: "EDIT" }); bpy.ops.mesh.select_all({ action: "SELECT" }); bpy.ops.mesh.separate({ type: "LOOSE" }); bpy.ops.object.mode_set({ mode: "OBJECT" }); const r = [o, ...[...D.objects].filter((x) => !avant.has(x.name))]; const g = []; for (const x of r) if (x.data.vertices.length < miettes) D.objects.remove(x); else g.push(x); return g; }
export const centre = (o) => { const n = o.data.vertices.length, a = new Float32Array(n * 3); o.data.vertices.foreach_get("co", a); const m = [9, 9, 9], M = [-9, -9, -9]; for (let i = 0; i < a.length; i++) { m[i % 3] = Math.min(m[i % 3], a[i]); M[i % 3] = Math.max(M[i % 3], a[i]); } return [(m[0] + M[0]) / 2, -(m[1] + M[1]) / 2, (m[2] + M[2]) / 2, M[0] - m[0], M[1] - m[1], M[2] - m[2]]; };
/** La finition d'une pièce : peau régulière, arêtes rondes, léger gonflement. */
export function finir(o, grain = 0.0019, rondeur = 8, gonfle = 0) { mod(o, "REMESH", { mode: "VOXEL", voxel_size: grain, use_smooth_shade: true }); mod(o, "SMOOTH", { factor: 0.5, iterations: rondeur }); if (gonfle) mod(o, "DISPLACE", { strength: gonfle, mid_level: 0, direction: "NORMAL" }); return lisser(appliquer(o)); }
export { copier };
