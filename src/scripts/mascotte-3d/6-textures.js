// Phase 3 — le relief des volumes sculptés et l'ombre des joints, cuits dans l'atlas des maillages légers.
import { Matrix } from "mathutils";
import { actif } from "./atelier.js";
const sc = C.scene, { T = 2048, ao = 48 } = params, H = D.collections.get("Haut"), B = D.collections.get("Coach"), L = D.collections.get("Leger");
for (const n of ["relief", "ombre"]) { const i = D.images.get(n); if (i) D.images.remove(i); }
H.hide_render = H.hide_viewport = L.hide_viewport = L.hide_render = false; B.hide_render = true;
const lum = [...D.objects].filter((o) => o.type === "LIGHT"); for (const l of lum) l.hide_render = true;
const image = (n, t) => { const i = D.images.new(n, t, t, { alpha: false, float_buffer: false }); i.colorspace_settings.name = "Non-Color"; return i; };
const relief = image("relief", T), ombre = image("ombre", T / 2); ombre.generated_color = [1, 1, 1, 1];
const cuisson = D.materials.get("cuisson") ?? D.materials.new("cuisson"); cuisson.use_nodes = true; const nt = cuisson.node_tree; const tex = [...nt.nodes].find((n) => n.type === "TEX_IMAGE") ?? nt.nodes.new("ShaderNodeTexImage"); nt.nodes.active = tex;
// Une pièce ne reçoit que l'ombre de celles qui bougent avec elle : une ombre cuite entre deux pièces mobiles ferait une tache.
const VOISINS = { poitrine: ["ame", "ventre", "embleme"], ventre: ["ame", "poitrine", "bassin"], bassin: ["ame", "ventre"], ame: ["poitrine", "ventre", "bassin"], jonc: [], cou: [], epaule: ["biceps"], biceps: ["epaule"], avantbras: ["manchette"], manchette: ["avantbras"], poignet: ["paume"], paume: [], index1: [], index2: [], majeur1: [], majeur2: [], auriculaire1: [], auriculaire2: [], pouce1: [], pouce2: [], cuisse: ["genou"], genou: ["cuisse"], tibia: [], cheville: ["pied"], pied: ["semelle", "talon"], talon: ["semelle", "pied"], semelle: ["pied", "talon"], casque: ["cadre", "oreille", "socle"], cadre: ["ecran", "casque"], ecran: ["cadre"], embleme: [], oreille: ["casque", "oreille_claire"], oreille_claire: ["oreille"], tige: ["oreille"], socle: ["casque", "boule"], boule: ["socle"] };
sc.render.engine = "CYCLES"; sc.render.bake.margin = 10; sc.world.light_settings.distance = 0.075; const noms = Object.keys(VOISINS), mats = {};
for (const n of noms) { const o = D.objects.get(`${n}.leger`); mats[n] = o.data.materials[0]; o.data.materials[0] = cuisson; o.hide_render = true; }
const montrer = (l) => { for (const o of H.objects) o.hide_render = !l.includes(o.name); };
for (const n of noms) {
  const hi = D.objects.get(n), lo = D.objects.get(`${n}.leger`); const v = VOISINS[n]; montrer([n, ...v]);
  for (const o of [...D.objects]) o.select_set(false); hi.select_set(true); lo.hide_render = false; lo.select_set(true); C.view_layer.objects.active = lo; const o = { use_selected_to_active: true, cage_extrusion: 0.008, max_ray_distance: 0.022, margin: 10, use_clear: false };
  tex.image = relief; sc.cycles.samples = 1; bpy.ops.object.bake({ type: "NORMAL", normal_space: "TANGENT", ...o }); tex.image = ombre; sc.cycles.samples = ao; bpy.ops.object.bake({ type: "AO", ...o }); lo.hide_render = true;
}
for (const n of noms) D.objects.get(`${n}.leger`).data.materials[0] = mats[n]; for (const o of H.objects) o.hide_render = false; for (const l of lum) l.hide_render = false;
H.hide_render = H.hide_viewport = L.hide_viewport = L.hide_render = true; B.hide_render = false;
relief.pack(); ombre.pack(); await ba.image.save({ image: "relief", path: `${params.sortie}/relief.png`, raw: true }); await ba.image.save({ image: "ombre", path: `${params.sortie}/ombre.png`, raw: true });
// Branchement : l'ombre teinte la couleur, le relief perturbe la normale, et chaque volume s'assombrit sur son bord — le trait des planches.
for (const n of ["corps", "sombre", "casque", "cadre", "noir", "blanc"]) { const t = D.materials.get(n).node_tree, b = [...t.nodes].find((k) => k.type === "BSDF_PRINCIPLED"), out = [...t.nodes].find((k) => k.type === "OUTPUT_MATERIAL"); const c = [...b.inputs.get("Base Color").default_value]; for (const k of [...t.nodes]) if (!["BSDF_PRINCIPLED", "OUTPUT_MATERIAL"].includes(k.type)) t.nodes.remove(k);
  const a = t.nodes.new("ShaderNodeTexImage"); a.image = ombre; const g = t.nodes.new("ShaderNodeGamma"); g.inputs.get("Gamma").default_value = 1.7; const m = t.nodes.new("ShaderNodeMix"); m.data_type = "RGBA"; m.blend_type = "MULTIPLY"; m.inputs.get("Factor").default_value = 1; m.inputs.get("B").default_value = c; t.links.new(a.outputs.get("Color"), g.inputs.get("Color")); t.links.new(g.outputs.get("Color"), m.inputs.get("A")); t.links.new(m.outputs.get("Result"), b.inputs.get("Base Color"));
  const r = t.nodes.new("ShaderNodeTexImage"); r.image = relief; const nm = t.nodes.new("ShaderNodeNormalMap"); t.links.new(r.outputs.get("Color"), nm.inputs.get("Color")); t.links.new(nm.outputs.get("Normal"), b.inputs.get("Normal"));
  const lw = t.nodes.new("ShaderNodeLayerWeight"); lw.inputs.get("Blend").default_value = 0.5; const mr = t.nodes.new("ShaderNodeMapRange"); mr.interpolation_type = "SMOOTHSTEP"; mr.inputs.get("From Min").default_value = 0.50; mr.inputs.get("From Max").default_value = 0.86; mr.inputs.get("To Min").default_value = 0; mr.inputs.get("To Max").default_value = n === "corps" ? 0.86 : 0.6; const no = t.nodes.new("ShaderNodeBsdfDiffuse"); no.inputs.get("Color").default_value = [0.002, 0.002, 0.0025, 1]; const mx = t.nodes.new("ShaderNodeMixShader");
  t.links.new(lw.outputs.get("Facing"), mr.inputs.get("Value")); t.links.new(mr.outputs.get("Result"), mx.inputs[0]); t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(no.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs.get("Surface")); }
"cuit";
