// Phase 5 — le visage : deux yeux et une bouche de lumière posés sur la vitre, avec une clé de forme par expression.
import { EXPRESSIONS, N } from "./expressions.js";
import { enTete, lisser, modifier } from "./atelier.js";
const rig = D.objects.get("Rig"), bas = D.collections.get("Coach"), H = 0.943, ECART = 0.1045, TAILLE = 0.94, BOUCHE = -0.079, HALO = [0, 0.0014, 0.005, 0.012], ALPHA = [1, 0.22, 0.07, 0];
for (const n of ["oeilD", "oeilG", "bouche"]) { const o = D.objects.get(n); if (o) D.objects.remove(o); }
const vitre = (x, y) => 0.1475 - 0.20 * x * x - 0.30 * y * y;
let m = D.materials.get("lumiere"); m.blend_method = "BLEND"; { const nt = m.node_tree, b = [...nt.nodes].find((k) => k.type === "BSDF_PRINCIPLED"); if (![...nt.nodes].some((k) => k.type === "VERTEX_COLOR")) { const v = nt.nodes.new("ShaderNodeVertexColor"); v.layer_name = "Halo"; nt.links.new(v.outputs.get("Alpha"), b.inputs.get("Alpha")); } }
// L'œil « d » des planches est à droite de l'image : c'est l'œil gauche du Coach.
for (const [nom, cle, dec, cx, cy] of [["oeilD", "g", "pg", -ECART, 0.006], ["oeilG", "d", "pd", ECART, 0.006], ["bouche", "b", "pb", 0, BOUCHE]]) {
  const forme = (e, ferme = 0) => {
    const [dx, dy] = e[dec] ?? [0, 0]; let c = e[cle].map(([x, y]) => [(x + dx) * TAILLE, (y + dy) * TAILLE]);
    if (ferme) c = c.map(([x], i) => { const t = 2 * i / N, u = i <= N / 2; const s = Math.abs(x) / 0.05; return [x, (u ? 1 : -1) * 0.0062 * Math.sqrt(Math.max(0, 1 - Math.min(1, s) ** 4)) - 0.006]; });
    const nor = c.map((_, i) => { const a = c[(i + N - 1) % N], b = c[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const p = []; HALO.forEach((h, k) => c.forEach(([x, y], i) => { const X = cx + x + nor[i][0] * h, Y = cy + y + nor[i][1] * h; p.push(X, -(vitre(X, Y) + (k ? 0.0002 : 0.0006)), H + Y); })); return new Float32Array(p);
  };
  const faces = [], t = [];
  for (let i = 0; i < N / 2 - 1; i++) { const a = i, b = i + 1, c = (N - i - 1) % N, d = (N - i) % N; if (d === a) { faces.push(a, c, b); t.push(3); } else { faces.push(a, d, c, b); t.push(4); } } faces.push(N / 2 - 1, N / 2 + 1, N / 2); t.push(3);
  for (let k = 0; k < HALO.length - 1; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; faces.push(k * N + i, k * N + j, (k + 1) * N + j, (k + 1) * N + i); t.push(4); }
  const me = D.meshes.new(nom), o = D.objects.new(nom, me); bas.objects.link(o); await ba.bulk.mesh_upload({ object: nom, positions: forme(EXPRESSIONS.neutre), face_vertices: new Int32Array(faces), face_sizes: new Int32Array(t) });
  const col = o.data.color_attributes.new({ name: "Halo", type: "FLOAT_COLOR", domain: "POINT" }), al = new Float32Array(HALO.length * N * 4); HALO.forEach((_, k) => { for (let i = 0; i < N; i++) al.set([1, 1, 1, ALPHA[k]], (k * N + i) * 4); }); col.data.foreach_set("color", al);
  o.data.materials.append(m); o.shape_key_add({ name: "Basis" });
  const cles = { ...EXPRESSIONS }; for (const [n, e] of Object.entries(cles)) { if (n === "neutre") continue; const k = o.shape_key_add({ name: n, from_mix: false }); k.data.foreach_set("co", forme(e)); }
  if (nom !== "bouche") { const k = o.shape_key_add({ name: "clignement", from_mix: false }); k.data.foreach_set("co", forme(EXPRESSIONS.neutre, 1)); }
  enTete(o);
  o.vertex_groups.new({ name: "tete" }).add([...Array(HALO.length * N).keys()], 1, "REPLACE"); lisser(o); o.parent = rig; modifier(o, "ARMATURE", { object: rig });
}
[...D.objects.get("oeilG").data.shape_keys.key_blocks].map((k) => k.name).join(" ");
