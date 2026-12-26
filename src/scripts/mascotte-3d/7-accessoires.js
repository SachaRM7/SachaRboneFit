// Les accessoires, fabriqués à part eux aussi, puis confiés à l'os qui les tient dans la pose de leur état.
import bpy from "bpy";
import { Matrix, Vector } from "mathutils";
import { actif, boite, cylindre, masse, joindre, modifier, appliquer, lisser, P } from "./atelier.js";
import { poser } from "./poser.js"; import { POSES } from "./poses.js"; import { MAINS } from "./bras.js";
const D = bpy.data, C = bpy.context, rig = D.objects.get("Rig"), Coll = D.collections.get("Coach"); for (const o of [...D.objects]) if (/^acc_/.test(o.name)) D.objects.remove(o);
const lin = (h) => [0, 2, 4].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mat = (n, h, me, ru, em = 0) => { const v = D.materials.get(n); if (v) D.materials.remove(v); const m = D.materials.new(n); m.use_nodes = true; const b = [...m.node_tree.nodes].find((k) => k.type === "BSDF_PRINCIPLED"); b.inputs.get("Base Color").default_value = [...lin(h), 1]; b.inputs.get("Metallic").default_value = me; b.inputs.get("Roughness").default_value = ru; if (em) { b.inputs.get("Emission Color").default_value = [...lin(h), 1]; b.inputs.get("Emission Strength").default_value = em; } return m; };
const M = { jaune: mat("a_jaune", "ffd900", 0, 0.5, 0.85), papier: mat("a_papier", "e6e7ea", 0, 0.55), encre: mat("a_encre", "2a2b2e", 0, 0.5), gris: mat("a_gris", "a9abb1", 0, 0.5), clair: mat("a_clair", "cfd1d6", 0, 0.5), fonte: mat("a_fonte", "232427", 0.2, 0.42), acier: mat("a_acier", "b9babf", 0.8, 0.28) };
const teinte = (o, m) => { o.data.materials.clear(); o.data.materials.append(M[m]); return o; };
let k = 0; const B = (x, f, h, w, p, t, r, m, ch = 0.0015) => teinte(boite(`q${k++}`, [x, f, h], [w, p, t], Math.min(r, w * 0.48, t * 0.48), ch, 3, 2), m), Y = (x, f, h, r, e, m, axe = "f", ch = 0.0015, n = 26) => teinte(cylindre(`q${k++}`, [x, f, h], r, e, axe, ch, n), m);
const tourner = (o, a, [x, h]) => { const t = (a * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); o.data.transform(Matrix([[c, 0, s, x - c * x - s * h], [0, 1, 0, 0], [-s, 0, c, h + s * x - c * h], [0, 0, 0, 1]])); return o; };   // dans le plan de face, sens horaire
/** Une barre de dessin entre deux points de face. */
const trait = (a, b, e, f, m, ep = 0.003) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), o = B((a[0] + b[0]) / 2, f, (a[1] + b[1]) / 2, l + e, ep, e, e * 0.46, m, 0); return tourner(o, (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); };
const fleche = (x, h, s, t, f, m) => [trait([x, h - s * t / 2], [x, h + s * t / 2], 0.013, f, m), trait([x, h + s * t / 2], [x - 0.014, h + s * (t / 2 - 0.016)], 0.010, f, m), trait([x, h + s * t / 2], [x + 0.014, h + s * (t / 2 - 0.016)], 0.010, f, m)];
const haltere2D = (x, h, e, f, m) => [B(x - 0.030 * e, f, h, 0.014 * e, 0.003, 0.042 * e, 0.003 * e, m, 0), B(x + 0.030 * e, f, h, 0.014 * e, 0.003, 0.042 * e, 0.003 * e, m, 0), B(x - 0.044 * e, f, h, 0.009 * e, 0.003, 0.026 * e, 0.002 * e, m, 0), B(x + 0.044 * e, f, h, 0.009 * e, 0.003, 0.026 * e, 0.002 * e, m, 0), B(x, f, h, 0.052 * e, 0.003, 0.009 * e, 0.001, m, 0)];
const coche = (x, h, e, f, m, ep) => [trait([x - 0.010 * e, h], [x - 0.002 * e, h - 0.009 * e], ep, f, m), trait([x - 0.002 * e, h - 0.009 * e], [x + 0.013 * e, h + 0.010 * e], ep, f, m)];
const pivoter = (o, m) => { o.data.transform(m); return o; };
/** Un éclat : le trait jaune en coin des planches. a : direction vers laquelle il part, en degrés depuis le haut. */
const eclat = (x, h, L, a, m = "jaune", f = 0.16) => { const o = B(x, f, h, 0.030, 0.010, L, 0.006, m, 0.003); const v = o.data.vertices, n = v.length, co = new Float32Array(n * 3); v.foreach_get("co", co); for (let i = 0; i < n; i++) { const t = (co[i * 3 + 2] - (h - L / 2)) / L; co[i * 3] = x + (co[i * 3] - x) * (0.62 + 0.62 * t); } v.foreach_set("co", co); o.data.update(); return tourner(o, a, [x, h]); };

const LISTE = {
  attention: { racine: () => [eclat(-0.460, 0.950, 0.105, -24), eclat(-0.500, 0.878, 0.088, -62)] },
  ready: { racine: () => [eclat(-0.442, 0.898, 0.105, -30), eclat(-0.480, 0.832, 0.085, -68)] },
  encouragement: { racine: () => [eclat(-0.425, 0.930, 0.100, -26), eclat(-0.475, 0.862, 0.085, -62)] },
  intervention: { racine: () => [eclat(-0.445, 0.985, 0.088, -30), eclat(-0.492, 0.915, 0.080, -60), eclat(-0.497, 0.835, 0.066, -98)] },
  progres: { racine: () => [eclat(-0.500, 1.150, 0.120, -32), eclat(-0.590, 0.800, 0.098, -62), eclat(0.300, 1.175, 0.085, 16), eclat(0.430, 1.080, 0.105, 40), eclat(0.480, 0.690, 0.100, 146), eclat(-0.560, 1.080, 0.045, -60, "gris"), eclat(-0.520, 0.700, 0.055, -140, "gris"), eclat(0.350, 1.120, 0.045, 30, "gris"), eclat(0.545, 0.800, 0.045, 120, "gris")] },
  debrief: {
    racine: () => [eclat(0.345, 0.985, 0.095, 18), eclat(0.400, 0.955, 0.090, 48)],
    mainG: () => { const x = 0.275, h = 0.690, f = 0.142, z = f + 0.0065; return bloc(x, h, 0.255, 0.400, f, 9, [
      Object.assign(teinte((() => { bpy.ops.mesh.primitive_torus_add({ major_radius: 0.050, minor_radius: 0.0048, major_segments: 32, minor_segments: 6, location: [x, -z, h + 0.080], rotation: [Math.PI / 2, 0, 0] }); const o = C.active_object; actif(o); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true }); return o; })(), "jaune")),
      ...coche(x, h + 0.082, 2.6, z, "jaune", 0.0115), ...[0, 1, 2].flatMap((i) => [...coche(x - 0.075, h - 0.030 - i * 0.050, 1.2, z, "jaune", 0.0062), B(x + (0.024 - i * 0.008), z, h - 0.032 - i * 0.050, 0.125 - i * 0.016, 0.003, 0.0145, 0.007, "clair", 0)])]); },
  },
  calibration: {
    mainG: () => { const x = 0.205, h = 0.605, f = 0.212, z = f + 0.0065; return bloc(x, h, 0.225, 0.330, f, 9, [Object.assign(teinte((() => { bpy.ops.mesh.primitive_torus_add({ major_radius: 0.020, minor_radius: 0.0024, major_segments: 32, minor_segments: 6, location: [x - 0.052, -z, h + 0.095], rotation: [Math.PI / 2, 0, 0] }); const o = C.active_object; actif(o); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true }); return o; })(), "clair")), trait([x - 0.052, h + 0.068], [x - 0.052, h + 0.122], 0.0036, z, "clair"), trait([x - 0.079, h + 0.095], [x - 0.025, h + 0.095], 0.0036, z, "clair"),
      ...[["jaune", 0.066], ["gris", -0.052], ["gris", -0.030]].flatMap(([c, d], i) => { const y = h + 0.040 - i * 0.056; return [B(x, z, y, 0.165, 0.003, 0.0070, 0.0034, i ? "gris" : "jaune", 0), Y(x + (i ? d : -0.064), z, y, 0.0115, 0.006, i === 2 ? "gris" : "jaune"), ...(i ? [] : [Y(x + d, z, y, 0.0115, 0.006, "jaune")])]; })]); },
    mainD: () => stylo(),
  },
  training: { mainG: () => haltere("G"), mainD: () => haltere("D") },
  repos: { racine: () => { const x = -0.470, f = -0.02; return [Y(x, f, 0.115, 0.056, 0.230, "fonte", "h", 0.008, 32), Y(x, f, 0.205, 0.0585, 0.012, "fonte", "h", 0.004, 32), Y(x, f, 0.240, 0.0615, 0.042, "fonte", "h", 0.010, 32), teinte(masse(`q${k++}`, [x, f, 0.262], [0.052, 0.052, 0.026], 1, [0, 0, 0], 4), "fonte"), Y(x + 0.008, f, 0.292, 0.021, 0.036, "fonte", "h", 0.004, 32), Y(x + 0.008, f, 0.313, 0.026, 0.012, "fonte", "h", 0.004, 32), teinte((() => { bpy.ops.mesh.primitive_torus_add({ major_radius: 0.027, minor_radius: 0.0085, major_segments: 24, minor_segments: 8, location: [x - 0.052, -f, 0.272], rotation: [Math.PI / 2, 0, 0] }); const o = C.active_object; actif(o); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true }); return o; })(), "fonte")]; } },
  technique: {
    racine: () => { const x = 0.385, h = 0.420, w = 0.330, t = 0.460, f = 0.060, z = f + 0.0085; const l = [B(x, f, h, w, 0.016, t, 0.012, "fonte", 0.003), B(x, z - 0.001, h, w - 0.040, 0.004, t - 0.040, 0.006, "papier", 0)];
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) l.push(B(x + a * (w / 2 - 0.012), f, h + b * (t / 2 - 0.012), 0.040, 0.022, 0.040, 0.010, "encre", 0.003));
      for (const [a, g] of [[-1, 0], [1, 0], [0.6, -0.12]]) { const o = B(x + a * 0.115, f + g * 0.5, 0.115, 0.020, 0.020, 0.235, 0.004, "fonte", 0.003); l.push(tourner(o, -a * 8, [x + a * 0.115, 0.23])); }
      const m = "encre", y = z + 0.0008, X = x - 0.004; l.push(Y(X + 0.020, y, h + 0.122, 0.034, 0.003, m, "f", 0), trait([X + 0.002, h + 0.058], [X - 0.040, h - 0.004], 0.060, y, m), trait([X - 0.044, h - 0.018], [X + 0.026, h - 0.026], 0.046, y, m), trait([X + 0.028, h - 0.030], [X + 0.004, h - 0.098], 0.034, y, m), trait([X + 0.004, h - 0.106], [X + 0.036, h - 0.106], 0.026, y, m), trait([X + 0.006, h + 0.066], [X + 0.040, h + 0.030], 0.022, y, m), trait([X + 0.040, h + 0.030], [X + 0.070, h + 0.044], 0.020, y, m));
      l.push(...fleche(x - 0.112, h + 0.000, -1, 0.075, y, m), ...fleche(x + 0.112, h + 0.012, 1, 0.095, y, m)); return pencher(l, x, 0.42, 4); },
    mainD: () => { const o = Y(0.045, 0, 0, 0.0055, 0.42, "fonte", "x", 0.002, 16), b = teinte(masse(`q${k++}`, [0.258, 0, 0], [0.011, 0.011, 0.011], 1, [0, 0, 0], 3), "acier"); const j = joindre("baguette", [o, b]); viser(j, "D", [-0.05, 0.226, 0.482], [0.235, 0.115, 0.560]); return [j]; },
  },
  planification: { mainG: () => { const x = 0.345, h = 0.500, w = 0.390, t = 0.640, f = 0.150, z = f + 0.011; const l = [B(x, f, h, w, 0.020, t, 0.030, "fonte", 0.004), B(x, z, h - 0.006, w - 0.040, 0.004, t - 0.044, 0.018, "papier", 0), B(x, z + 0.004, h + t / 2 - 0.012, 0.155, 0.018, 0.115, 0.018, "fonte", 0.004)], y = z + 0.0135, c = h + t / 2 - 0.014;
      l.push(B(x, y, c, 0.060, 0.003, 0.054, 0.007, "clair", 0), B(x, y + 0.001, c - 0.006, 0.050, 0.003, 0.032, 0.003, "encre", 0), ...[-1, 0, 1].flatMap((i) => [-1, 0].map((j) => B(x + i * 0.015, y + 0.002, c - 0.012 + (j + 0.5) * 0.013, 0.008, 0.003, 0.0065, 0.001, "clair", 0))), ...[-1, 1].map((i) => B(x + i * 0.016, y, c + 0.029, 0.007, 0.003, 0.016, 0.003, "clair", 0)));
      const q = z + 0.003; [["clair", "encre", 0.150], ["encre", "jaune", -0.020], ["clair", "encre", -0.195]].forEach(([a, b, d], i) => { if (i === 1) l.push(B(x, q - 0.0006, h + d, 0.226, 0.003, 0.134, 0.020, "jaune", 0)); l.push(B(x, q, h + d, i === 1 ? 0.214 : 0.206, 0.003, i === 1 ? 0.122 : 0.114, 0.016, a, 0), ...haltere2D(x - (i ? 0 : 0.030), h + d, i === 1 ? 1.28 : 1.0, q + 0.001, b)); });
      l.push(Y(x + 0.068, q + 0.001, h + 0.150, 0.026, 0.003, "encre", "f", 0), ...coche(x + 0.067, h + 0.150, 1.15, q + 0.0025, "clair", 0.0062), ...fleche(x, h + 0.066, -1, 0.026, q, "gris"), ...fleche(x, h - 0.110, -1, 0.026, q, "gris"));
      for (const s of [-1, 1]) for (const j of [-1, 0, 1]) l.push(trait([x + s * 0.128, h - 0.020 + j * 0.036], [x + s * 0.146, h - 0.020 + j * 0.046], 0.0062, q, "jaune")); return pencher(l, x, h, 3); } },
};
function bloc(x, h, w, t, f, a, dessin) { const pince = [B(x, f + 0.004, h + t / 2 - 0.004, w * 0.42, 0.018, 0.036, 0.006, "acier", 0.003), B(x, f + 0.002, h + t / 2 + 0.020, w * 0.20, 0.010, 0.026, 0.008, "acier", 0.003)]; return pencher([B(x, f, h, w, 0.012, t, 0.014, "fonte", 0.003), ...pince, ...dessin], x, h, a); }
function pencher(l, x, h, a) { for (const o of l) tourner(o, a, [x, h]); return l; }
/** Oriente un objet couché sur l'axe x (origine au centre) de a vers b. */
function viser(o, _c, a, b) { const A = Vector(P(a)), Z = Vector(P(b)), q = Vector([1, 0, 0]).rotation_difference(Z.sub(A).normalized()); o.data.transform(q.to_matrix().to_4x4()); o.data.transform(Matrix.Translation(A.add(Z).mul(0.5))); return o; }
/** L'axe de la prise : là où les doigts se referment, entre le pouce et l'auriculaire. */
function prise(c) { const m = rig.pose.bones.get(`main${c}`).matrix, k2 = c === "G" ? 1 : -1; const l = (x, y, z) => m.matmul(Vector([x, y, z])); const c0 = l(0, 0.118, 0.040), a = l(0.1, 0.118, 0.040).sub(c0).normalized(); return [c0, a, k2]; }
function haltere(c) { const [o, a] = prise(c); const l = [Y(0, 0, 0, 0.0165, 0.230, "acier", "x", 0.002, 24)]; for (const s of [-1, 1]) for (const [d, r, e] of [[0.082, 0.030, 0.014], [0.106, 0.096, 0.032], [0.138, 0.088, 0.028], [0.155, 0.030, 0.010]]) l.push(Y(s * d, 0, 0, r, e, "fonte", "x", 0.006, 34)); const q = Vector([1, 0, 0]).rotation_difference(a); for (const x of l) { x.data.transform(q.to_matrix().to_4x4()); x.data.transform(Matrix.Translation(o)); } return l; }
function stylo() { const l = [Y(0, 0, 0, 0.0070, 0.110, "fonte", "x", 0.002, 20), Y(-0.048, 0, 0, 0.0074, 0.010, "jaune", "x", 0.001, 20), teinte(masse(`q${k++}`, [0.060, 0, 0], [0.012, 0.0055, 0.0055], 1, [0, 0, 0], 3), "acier")]; const j = joindre("stylo", l); return [viser(j, "D", [-0.010, 0.345, 0.655], [0.092, 0.248, 0.592])]; }

const bilan = {}; if (rig.animation_data) rig.animation_data.action = null;
for (const [etat, parts] of Object.entries(LISTE)) { poser(rig, POSES[etat]); C.view_layer.update();
  for (const [os, faire] of Object.entries(parts)) { const o = joindre(`acc_${etat}_${os}`, faire()); lisser(o); modifier(o, "WEIGHTED_NORMAL", { keep_sharp: false }); appliquer(o); for (const c of [...o.users_collection]) c.objects.unlink(o); Coll.objects.link(o);
    const m = rig.pose.bones.get(os).matrix.matmul(rig.data.bones.get(os).matrix_local.inverted()); o.data.transform(m.inverted()); while (o.vertex_groups.length) o.vertex_groups.remove(o.vertex_groups[0]); o.vertex_groups.new({ name: os }).add([...Array(o.data.vertices.length).keys()], 1, "REPLACE"); o.parent = rig; modifier(o, "ARMATURE", { object: rig }); o.hide_render = true; bilan[o.name] = [...o.data.polygons].reduce((s, p) => s + p.vertices.length - 2, 0); } }
bilan;
