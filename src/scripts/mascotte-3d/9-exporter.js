// Phase 7 — livraison : une maille par matière, un squelette, seize animations, un visage en clés de forme.
import { actif, joindre } from "./atelier.js";
const D = bpy.data, C = bpy.context, sc = C.scene, rig = D.objects.get("Rig"), Coll = D.collections.get("Coach"); rig.animation_data.action = null;
for (const b of rig.pose.bones) { b.location = [0, 0, 0]; b.rotation_quaternion = [1, 0, 0, 0]; } C.view_layer.update();
const temp = [], groupes = {};
for (const o of [...Coll.objects]) { if (o.type !== "MESH") continue; if (/^(oeil|bouche)/.test(o.name) || o.name.startsWith("acc_")) continue; const m = o.data.materials[0].name; const c = o.copy(); c.data = o.data.copy(); sc.collection.objects.link(c); (groupes[m] ??= []).push(c); }
for (const [m, l] of Object.entries(groupes)) temp.push(joindre(`corps_${m}`, l));
for (const o of [...Coll.objects]) if (o.type === "MESH" && /^(oeil|bouche|acc_)/.test(o.name)) { o.hide_render = false; temp.push(o); }
// Au web, les matières sont refaites par le lecteur : ici, une couleur simple suffit.
const simples = {}; for (const o of temp) for (let i = 0; i < o.data.materials.length; i++) { const n = o.data.materials[i].name; if (n.startsWith("s_")) continue; let s = simples[n]; if (!s) { s = D.materials.get("s_" + n) ?? D.materials.new("s_" + n); s.use_nodes = true; const src = [...D.materials.get(n).node_tree.nodes].find((k) => k.type === "BSDF_PRINCIPLED"), dst = [...s.node_tree.nodes].find((k) => k.type === "BSDF_PRINCIPLED"); for (const e of ["Metallic", "Roughness"]) dst.inputs.get(e).default_value = src.inputs.get(e).default_value; const bc = src.inputs.get("Base Color"); if (!bc.is_linked) dst.inputs.get("Base Color").default_value = [...bc.default_value]; simples[n] = s; } }
const garde = temp.map((o) => [...o.data.materials]); temp.forEach((o) => { for (let i = 0; i < o.data.materials.length; i++) o.data.materials[i] = simples[o.data.materials[i].name] ?? o.data.materials[i]; });
for (const o of [...D.objects]) o.select_set(false); rig.select_set(true); for (const o of temp) o.select_set(true); C.view_layer.objects.active = rig;
const opt = { filepath: params.sortie, export_format: "GLB", use_selection: true, export_yup: true, export_apply: false, export_skins: true, export_animations: true, export_animation_mode: "ACTIONS", export_force_sampling: true, export_frame_step: 2, export_optimize_animation_size: true, export_morph: true, export_morph_animation: false, export_texcoords: true, export_normals: true, export_vertex_color: "ACTIVE", export_all_vertex_colors: false, export_materials: "EXPORT", export_image_format: "NONE", export_influence_nb: 4, export_anim_slide_to_zero: true };
bpy.ops.export_scene.gltf(opt);
temp.forEach((o, i) => garde[i].forEach((m, j) => { o.data.materials[j] = m; })); for (const o of temp) if (o.name.startsWith("corps_")) D.objects.remove(o); 
temp.length;
