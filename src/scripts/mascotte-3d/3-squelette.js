// Phase 4 — maillages légers, miroir du côté droit, squelette et contrôleurs.
import bpy from "bpy";
import { Vector, Matrix } from "mathutils";
import { B as BR, MAINS } from "./bras.js";
import { actif, modifier, appliquer, lisser, P } from "./atelier.js";
const D = bpy.data, C = bpy.context, sc = C.scene;
for (const c of ["Coach", "Leger"]) { const k = D.collections.get(c); if (k) for (const o of [...k.objects]) D.objects.remove(o); if (k) k.hide_viewport = k.hide_render = false; } { const k = D.collections.get("Haut"); if (k) k.hide_viewport = k.hide_render = false; }
const coll = (n) => { let c = D.collections.get(n); if (!c) { c = D.collections.new(n); sc.collection.children.link(c); } return c; };
const haut = coll("Haut"), bas = coll("Coach");
// pièce : [os, triangles, matière]
const PIECES = {
  poitrine: ["poitrine", 4600, "corps"], ventre: ["ventre", 5200, "corps"], bassin: ["bassin", 3000, "corps"], ame: ["*", 1200, "sombre"], cou: ["cou", 700, "sombre"],
  casque: ["tete", 2400, "casque"], cadre: ["tete", 3400, "cadre"], ecran: ["tete", 440, "ecran"], embleme: ["poitrine", 2400, "blanc"],
  jonc: ["bassin", 700, "sombre"], epaule: ["bras", 1000, "corps"], biceps: ["bras", 1300, "corps"], avantbras: ["avantbras", 1200, "corps"], manchette: ["avantbras", 1500, "corps"], poignet: ["main", 260, "sombre"], paume: ["main", 2200, "corps"], ...Object.fromEntries(Object.keys(MAINS).flatMap((n) => [[`${n}1`, [`${n}1`, 420, "corps"]], [`${n}2`, [`${n}2`, 520, "corps"]]])),
  cuisse: ["cuisse", 1500, "corps"], genou: ["genou", 380, "corps"], tibia: ["tibia", 1500, "corps"], cheville: ["pied", 260, "sombre"], pied: ["pied", 1100, "corps"], talon: ["pied", 560, "corps"], semelle: ["pied", 1000, "corps"],
  oreille: ["tete", 700, "sombre"], oreille_claire: ["tete", 900, "cadre"], tige: ["tete", 90, "sombre"], socle: ["tete", 700, "sombre"], boule: ["tete", 420, "noir"],
};
const CENTRE = new Set(["poitrine", "ventre", "bassin", "ame", "cou", "casque", "cadre", "ecran", "embleme"]);
const { X, F, EP, CO, PO: W } = BR;

// --- Matières : couleurs relevées sur les planches.
const lin = (h) => [0, 2, 4].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const MAT = { corps: ["444549", 0, 0.40], sombre: ["2b2c30", 0.3, 0.36], casque: ["7d7e85", 0.35, 0.38], cadre: ["b4b5bd", 0.60, 0.30], ecran: ["030304", 0, 0.14], noir: ["050506", 0, 0.08], blanc: ["f0f1f4", 0, 0.42], lumiere: ["ffe500", 0, 0.5] };
const mats = {}; for (const [n, [h, me, ru]] of Object.entries(MAT)) { const vieux = D.materials.get(n); if (vieux) D.materials.remove(vieux); const m = D.materials.new(n); m.use_nodes = true; const b = [...m.node_tree.nodes].find((k) => k.type === "BSDF_PRINCIPLED"); b.inputs.get("Base Color").default_value = [...lin(h), 1]; b.inputs.get("Metallic").default_value = me; b.inputs.get("Roughness").default_value = ru; if (n === "corps") { b.inputs.get("Coat Weight").default_value = 0.15; b.inputs.get("Coat Roughness").default_value = 0.4; } if (n === "lumiere") { b.inputs.get("Emission Color").default_value = [...lin(h), 1]; b.inputs.get("Emission Strength").default_value = 1.4; b.inputs.get("Base Color").default_value = [0, 0, 0, 1]; } mats[n] = m; }

// --- Maillages légers
const leger = {};
for (const [n, [, plein, mat]] of Object.entries(PIECES)) { const tri = Math.max(60, Math.round(plein * (params.densite ?? 0.5)));
  const h = D.objects.get(n); for (const c of [...h.users_collection]) c.objects.unlink(h); haut.objects.link(h); h.data.materials.clear(); h.data.materials.append(mats[mat]);
  const o = D.objects.new(`${n}.leger`, h.data.copy()); sc.collection.objects.link(o); const nb = [...o.data.polygons].reduce((s, p) => s + p.vertices.length - 2, 0);
  if (nb > tri) { modifier(o, "DECIMATE", { ratio: tri / nb, use_symmetry: /^(casque|cadre|ecran)$/.test(n), symmetry_axis: "X" }); appliquer(o); } lisser(o); o.name = `${n}.leger`; leger[n] = o;
}
// Un seul atlas pour toutes les pièces ; la droite et la gauche partagent le même dessin, comme les huit phalanges.
for (const x of [...D.objects]) x.select_set(false); for (const o of Object.values(leger)) { while (o.data.uv_layers.length) o.data.uv_layers.remove(o.data.uv_layers[0]); o.data.uv_layers.new({ name: "UV" }); o.select_set(true); C.view_layer.objects.active = o; }
bpy.ops.object.mode_set({ mode: "EDIT" }); bpy.ops.mesh.select_all({ action: "SELECT" }); bpy.ops.uv.smart_project({ angle_limit: 1.36, island_margin: 0.004, area_weight: 0.6 }); bpy.ops.uv.select_all({ action: "SELECT" }); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set({ mode: "OBJECT" });
// Les surfaces lisses n'ont presque rien à raconter : on leur donne peu de place, au profit des coutures.
for (const [n, k] of Object.entries({ casque: 0.4, cadre: 0.35, ecran: 0.15, semelle: 0.5, boule: 0.4,  cheville: 0.6, tige: 0.6, ame: 0.2, cou: 0.6, jonc: 0.5, manchette: 0.8, talon: 0.8 })) { const u = leger[n].data.uv_layers[0].data, a = new Float32Array(u.length * 2); u.foreach_get("uv", a); for (let i = 0; i < a.length; i++) a[i] *= k; u.foreach_set("uv", a); }
bpy.ops.object.mode_set({ mode: "EDIT" }); bpy.ops.mesh.select_all({ action: "SELECT" }); bpy.ops.uv.select_all({ action: "SELECT" }); bpy.ops.uv.pack_islands({ margin: 0.004, rotate: true }); bpy.ops.object.mode_set({ mode: "OBJECT" });
for (const [n, o] of Object.entries(leger)) { const c = coll("Leger"); for (const k of [...o.users_collection]) k.objects.unlink(o); c.objects.link(o); leger[n] = o.data; }
D.collections.get("Leger").hide_render = true; D.collections.get("Leger").hide_viewport = true;
const pose = (nom, src, os, deplace = null, miroir = false) => {
  const o = D.objects.new(nom, src.copy()); o.data.name = nom; bas.objects.link(o); if (deplace) o.data.transform(deplace);
  if (miroir) { o.data.transform(Matrix.Scale(-1, 4, [1, 0, 0])); o.data.flip_normals(); } lisser(o);
  if (os !== "*") o.vertex_groups.new({ name: os }).add([...Array(o.data.vertices.length).keys()], 1, "REPLACE");
  else { // L'âme est souple : elle passe en douceur d'un os du tronc au suivant.
    const G = ["bassin", "ventre", "poitrine"].map((n) => o.vertex_groups.new({ name: n })), pl = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a))); for (const v of o.data.vertices) { const h = v.co.z, a = pl(0.43, 0.50, h), b = pl(0.54, 0.61, h); [1 - a, a * (1 - b), a * b].forEach((w, i) => { if (w > 0) G[i].add([v.index], w, "REPLACE"); }); } } o["source"] = src.name; return o;
};
// --- Squelette
const a = D.armatures.new("Squelette"), rig = D.objects.new("Rig", a); bas.objects.link(rig); actif(rig); bpy.ops.object.mode_set({ mode: "EDIT" });
const os = (n, par, tete, queue, vers = [0, -1, 0], deforme = true) => { const b = a.edit_bones.new(n); b.head = P(tete); b.tail = P(queue); b.align_roll(vers); b.use_deform = deforme; if (par) b.parent = a.edit_bones.get(par); return b; };
os("racine", null, [0, 0, 0], [0, 0, 0.08]); os("bassin", "racine", [0, 0, 0.460], [0, 0, 0.515]); os("ventre", "bassin", [0, 0, 0.515], [0, 0, 0.550]); os("poitrine", "ventre", [0, 0, 0.550], [0, 0, 0.745]);
os("cou", "poitrine", [0, -0.012, 0.745], [0, -0.012, 0.775]); os("tete", "cou", [0, -0.012, 0.775], [0, -0.012, 0.975]);
for (const [c, k] of [["G", 1], ["D", -1]]) {
  os(`bras${c}`, "poitrine", [k * X, F, EP], [k * X, F - 0.001, CO]); os(`avantbras${c}`, `bras${c}`, [k * X, F - 0.001, CO], [k * X, F, W]).use_connect = true; os(`main${c}`, `avantbras${c}`, [k * X, F, W], [k * X, F, W - 0.1]);
  for (const [n, [dx, dh, ev, l1, l2]] of Object.entries(MAINS)) { const t = (ev * Math.PI) / 180, d = [k * Math.sin(t), 0, -Math.cos(t)], p = [k * (X + dx), F + (n === "pouce" ? 0.012 : 0), W - dh], q = p.map((v, i) => v + d[i] * l1); os(`${n}1${c}`, `main${c}`, p, q); os(`${n}2${c}`, `${n}1${c}`, q, q.map((v, i) => v + d[i] * l2)); }
  const J = k * 0.098; os(`cuisse${c}`, "bassin", [J, 0, 0.452], [J, 0.003, 0.245]); os(`tibia${c}`, `cuisse${c}`, [J, 0.003, 0.245], [J, 0, 0.105]).use_connect = true; os(`pied${c}`, `tibia${c}`, [J, 0, 0.105], [J, 0.10, 0.105], [0, 0, 1]); os(`genou${c}`, `cuisse${c}`, [J, 0, 0.245], [J, 0.05, 0.245], [0, 0, 1]);
  // Contrôleurs : la main et le coude suivent le buste ; le pied et le genou restent au sol.
  os(`IK.main${c}`, "poitrine", [k * X, F, W], [k * X, F, W - 0.1], [0, -1, 0], false); os(`IK.coude${c}`, "poitrine", [k * X, -0.4, CO], [k * X, -0.4, CO + 0.04], [0, -1, 0], false);
  os(`IK.pied${c}`, "racine", [J, 0, 0.105], [J, 0.10, 0.105], [0, 0, 1], false); os(`IK.genou${c}`, `IK.pied${c}`, [J, 0.5, 0.25], [J, 0.5, 0.29], [0, -1, 0], false);
}
bpy.ops.object.mode_set({ mode: "POSE" });
for (const c of ["G", "D"]) {
  const ik = (o, cible, pole, angle) => { const k = rig.pose.bones.get(o).constraints.new("IK"); k.target = rig; k.subtarget = cible; k.pole_target = rig; k.pole_subtarget = pole; k.pole_angle = angle; k.chain_count = 2; k.use_stretch = false; };
  ik(`avantbras${c}`, `IK.main${c}`, `IK.coude${c}`, -Math.PI / 2); ik(`tibia${c}`, `IK.pied${c}`, `IK.genou${c}`, Math.PI / 2);
  for (const [o, s] of [[`main${c}`, `IK.main${c}`], [`pied${c}`, `IK.pied${c}`]]) { const k = rig.pose.bones.get(o).constraints.new("COPY_ROTATION"); k.target = rig; k.subtarget = s; }
  const k = rig.pose.bones.get(`genou${c}`).constraints.new("COPY_ROTATION"); k.target = rig; k.subtarget = `tibia${c}`; k.target_space = "LOCAL"; k.owner_space = "LOCAL"; k.influence = 0.35;
}
for (const b of rig.pose.bones) b.rotation_mode = "QUATERNION";
bpy.ops.object.mode_set({ mode: "OBJECT" });

// --- Montage
const lies = []; const T = (v) => Matrix.Translation(new Vector(P(v)));
for (const [n, [o, ,]] of Object.entries(PIECES)) { if (CENTRE.has(n)) { lies.push(pose(n, leger[n], o)); continue; } for (const c of ["G", "D"]) lies.push(pose(`${n}.${c}`, leger[n], ["tete", "bassin"].includes(o) ? o : o + c, null, c === "D")); }
for (const o of lies) { o.parent = rig; modifier(o, "ARMATURE", { object: rig }); }
haut.hide_render = true; haut.hide_viewport = true;
({ triangles: lies.reduce((s, o) => s + [...o.data.polygons].reduce((x, p) => x + p.vertices.length - 2, 0), 0), pieces: lies.length, os: a.bones.length });
