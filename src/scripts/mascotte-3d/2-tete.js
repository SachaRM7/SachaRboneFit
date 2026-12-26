// Phases 1 et 2 — la tête, l'emblème, et le miroir du côté droit.
import bpy from "bpy";
import { Vector } from "mathutils";
import { enTete, masse, cylindre, joindre, fondre, modifier, appliquer, actif, lisser, boite, P } from "./atelier.js";
const D = bpy.data, C = bpy.context;
for (const o of [...D.objects]) if (/^(casque|cadre|ecran|oreille|socle|boule|tige|embleme)/.test(o.name) || /\.D$/.test(o.name)) D.objects.remove(o);
const H = 0.943;

/** Le contour de la vitre : quatre points de Bézier aux longues poignées, d'où les côtés légèrement bombés. */
function contour(nom, L, Ht, kx = 0.80, ky = 0.80) {
  const c = D.curves.new(nom, "CURVE"); c.dimensions = "2D"; c.resolution_u = 14; const s = c.splines.new("BEZIER"); s.bezier_points.add(3); s.use_cyclic_u = true;
  const pts = [[L, 0, 0, -ky * Ht, 0, ky * Ht], [0, Ht, kx * L, 0, -kx * L, 0], [-L, 0, 0, ky * Ht, 0, -ky * Ht], [0, -Ht, -kx * L, 0, kx * L, 0]];
  pts.forEach(([x, y, ax, ay, bx, by], i) => { const p = s.bezier_points[i]; p.handle_left_type = p.handle_right_type = "FREE"; p.co = [x, y, 0]; p.handle_left = [x + ax, y + ay, 0]; p.handle_right = [x + bx, y + by, 0]; }); return c;
}

// Le casque : le contour de la vitre, extrudé vers l'arrière et resserré section après section.
let o = D.objects.new("casque", contour("c", 0.264, 0.190, 0.79, 0.79)); C.scene.collection.objects.link(o); actif(o); o.data.resolution_u = 9; o.data.fill_mode = "NONE"; bpy.ops.object.convert({ target: "MESH" }); o = C.active_object;
o.rotation_euler = [Math.PI / 2, 0, 0]; bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true });
{ // section : [avant, échelle x, échelle h, centre h]
  const anneau = [...o.data.vertices].map((v) => [v.co.x, v.co.z]); const n = anneau.length;
  const coupes = [[0.128, 0.90, 0.88, 0], [0.128, 1.0, 1.0, 0], [0.100, 1.040, 1.045, 0.003], [0.055, 1.072, 1.090, 0.008], [0.0, 1.085, 1.115, 0.010], [-0.060, 1.070, 1.105, 0.009], [-0.115, 1.010, 1.040, 0.005], [-0.155, 0.900, 0.920, 0.002], [-0.182, 0.720, 0.720, 0], [-0.195, 0.46, 0.44, 0], [-0.199, 0.20, 0.18, 0]];
  const pos = [], tail = [], faces = []; for (const [f, a, b2, c2] of coupes) for (const [x, z] of anneau) pos.push(x * a, -f, H + c2 + z * b2);
  for (let k = 0; k < coupes.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push(k * n + i, (k + 1) * n + i, (k + 1) * n + j, k * n + j); tail.push(4); }
  faces.push(...Array.from({ length: n }, (_, i) => (coupes.length - 1) * n + i)); tail.push(n);
  await ba.bulk.mesh_upload({ object: "casque", positions: new Float32Array(pos), face_vertices: new Int32Array(faces), face_sizes: new Int32Array(tail) });
  actif(o); bpy.ops.object.mode_set({ mode: "EDIT" }); bpy.ops.mesh.select_all({ action: "SELECT" }); bpy.ops.mesh.normals_make_consistent({ inside: false }); bpy.ops.object.mode_set({ mode: "OBJECT" }); modifier(o, "SUBSURF", { levels: 1 }); appliquer(o); lisser(o);
}
const casque = o;
const profil = D.curves.new("profil", "CURVE"); profil.dimensions = "2D"; profil.resolution_u = 5;
{ const s = profil.splines.new("BEZIER"); const p = [[-0.0215, -0.040], [-0.0215, 0.000], [-0.0165, 0.0075], [-0.002, 0.0085], [0.0125, 0.0025], [0.0205, -0.010], [0.0215, -0.034]]; s.bezier_points.add(p.length - 1); p.forEach(([x, y], i) => { const b = s.bezier_points[i]; b.co = [x, y, 0]; b.handle_left_type = b.handle_right_type = i === 0 || i === p.length - 1 ? "VECTOR" : "AUTO"; }); s.use_cyclic_u = true; }
const op = D.objects.new("profil", profil); C.scene.collection.objects.link(op);
const chemin = contour("chemin", 0.2445, 0.1705, 0.79, 0.79); chemin.bevel_mode = "OBJECT"; chemin.bevel_object = op;
o = D.objects.new("cadre", chemin); C.scene.collection.objects.link(o); o.rotation_euler = [Math.PI / 2, 0, 0]; o.location = P([0, 0.150, H]); actif(o); C.view_layer.update(); bpy.ops.object.convert({ target: "MESH" }); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true });
D.objects.remove(op); lisser(o); bpy.ops.object.mode_set({ mode: "EDIT" }); bpy.ops.mesh.select_all({ action: "SELECT" }); bpy.ops.mesh.normals_make_consistent({ inside: false }); bpy.ops.object.mode_set({ mode: "OBJECT" });

// La vitre : une grille à peine bombée, dont les coins se cachent sous le cadre.
o = D.objects.new("ecran", contour("e", 0.233, 0.159, 0.79, 0.79)); C.scene.collection.objects.link(o); o.data.resolution_u = 9; o.data.fill_mode = "NONE"; actif(o); bpy.ops.object.convert({ target: "MESH" }); o = C.active_object;
{ const anneau = [...o.data.vertices].map((v) => [v.co.x, v.co.y]), n = anneau.length, R = [1, 0.92, 0.8, 0.62, 0.42, 0.2], pos = [], faces = [], tail = [];
  for (const r of R) for (const [x, y] of anneau) pos.push(x * r, -(0.146 - 0.20 * (x * r) ** 2 - 0.30 * (y * r) ** 2), H + y * r); pos.push(0, -0.146, H);
  for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push(k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i); tail.push(4); } for (let i = 0; i < n; i++) { faces.push((R.length - 1) * n + i, (R.length - 1) * n + ((i + 1) % n), R.length * n); tail.push(3); }
  await ba.bulk.mesh_upload({ object: "ecran", positions: new Float32Array(pos), face_vertices: new Int32Array(faces), face_sizes: new Int32Array(tail) }); actif(o); bpy.ops.object.mode_set({ mode: "EDIT" }); bpy.ops.mesh.select_all({ action: "SELECT" }); bpy.ops.mesh.normals_make_consistent({ inside: false }); bpy.ops.object.mode_set({ mode: "OBJECT" }); lisser(o); }

// Les oreilles : deux disques sombres, une pastille claire à gorge, une tige.
const E = [0.262, -0.026, H - 0.004], x = (d) => [E[0] + d, E[1], E[2]];
o = joindre("oreille", [cylindre("a", x(0.014), 0.070, 0.036, "x", 0.006), cylindre("b", x(0.037), 0.0605, 0.018, "x", 0.005)]); lisser(o);
bpy.ops.mesh.primitive_torus_add({ major_radius: 0.041, minor_radius: 0.0085, major_segments: 40, minor_segments: 10, location: P(x(0.052)), rotation: [0, Math.PI / 2, 0] }); const tore = C.active_object; actif(tore); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true });
o = joindre("oreille_claire", [cylindre("a", x(0.046), 0.052, 0.014, "x", 0.005), tore, masse("c", x(0.053), [0.008, 0.027, 0.027], 1, [0, 0, 0], 3)]); lisser(o);
o = joindre("tige", [cylindre("a", [E[0] + 0.026, E[1], E[2] + 0.092], 0.0068, 0.062, "h", 0.003, 14)]); lisser(o);

// Les antennes suivent la pente du casque.
C.view_layer.update();
const [ok, lieu, n] = casque.ray_cast([0.166, 0.022, 3], [0, 0, -1]); const q = new Vector([0, 0, 1]).rotation_difference(new Vector([n.x * 0.8, n.y * 0.5, n.z]));
const poser = (ob, d) => { ob.rotation_mode = "QUATERNION"; ob.rotation_quaternion = q; ob.location = [lieu.x, lieu.y, lieu.z - 0.004]; actif(ob); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true }); return lisser(ob); };
poser(joindre("socle", [cylindre("a", [0, 0, 0.010], 0.0505, 0.026, "h", 0.005), cylindre("b", [0, 0, 0.026], 0.043, 0.018, "h", 0.005), cylindre("c", [0, 0, 0.038], 0.015, 0.018, "h", 0.002, 20)]));
poser(masse("boule", [0, 0, 0.069], [0.0325, 0.0325, 0.0325], 1, [0, 0, 0], 4));

// L'emblème : un haltère en H, plaqué sur les pectoraux.
const bar = (n2, cx, l, h, r) => boite(n2, [cx, 0.13, 0.655], [l, 0.012, h], r, 0, 5);
o = joindre("embleme", [bar("a", -0.0500, 0.0285, 0.086, 0.006), bar("b", 0.0500, 0.0285, 0.086, 0.006), bar("c", -0.0750, 0.0170, 0.050, 0.005), bar("d", 0.0750, 0.0170, 0.050, 0.005), bar("e", 0, 0.080, 0.018, 0.002)]);
modifier(o, "REMESH", { mode: "VOXEL", voxel_size: 0.0010, use_smooth_shade: true }); modifier(o, "SMOOTH", { iterations: 2 }); appliquer(o);
{ // chaque point garde son épaisseur, mesurée depuis la peau du buste ; le sillon central est enjambé
  const b = D.objects.get("poitrine"), t = o.data.vertices, co = new Float32Array(t.length * 3); t.foreach_get("co", co); const cache = new Map();
  const peau = (x, h) => { const c = `${Math.round(x * 400)},${Math.round(h * 400)}`; if (!cache.has(c)) { let y = 0, n = 0; for (const [dx, dh] of [[-0.014, 0], [0.014, 0], [0, 0.012], [0, -0.012], [0, 0]]) { const u = Math.max(0.012, Math.abs(x + dx)) * (x + dx < 0 ? -1 : 1); const [k, l] = b.ray_cast([u, -2, h + dh], [0, 1, 0]); if (k) { y += l.y; n++; } } cache.set(c, y / n); } return cache.get(c); };
  const lire = (x, h) => { const a = x * 400, c = h * 400, i = Math.floor(a), k = Math.floor(c), u = a - i, v = c - k; const q = (p, r) => peau(p / 400, r / 400); return (q(i, k) * (1 - u) + q(i + 1, k) * u) * (1 - v) + (q(i, k + 1) * (1 - u) + q(i + 1, k + 1) * u) * v; };
  for (let i = 0; i < co.length; i += 3) co[i + 1] = lire(co[i], co[i + 2]) + (co[i + 1] + 0.13) * 0.9; t.foreach_set("co", co); o.data.update(); lisser(o); }
for (const n of ["casque", "cadre", "ecran", "oreille", "oreille_claire", "tige", "socle", "boule"]) enTete(D.objects.get(n));
({ antenne: [lieu.x, lieu.y, lieu.z], n: [n.x, n.y, n.z], v: [...D.objects].map((k) => `${k.name}:${k.data.vertices?.length}`).join(" ") });
