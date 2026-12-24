const { root, taille, ao } = params;
for (const o of [...D.objects]) D.objects.remove(o);
const importer = (nom) => {
  const avant = new Set([...D.objects].map((o) => o.name));
  bpy.ops.wm.obj_import({ filepath: `${root}/${nom}.obj`, forward_axis: "Y", up_axis: "Z" });
  const o = [...D.objects].find((x) => !avant.has(x.name));
  o.name = nom;
  for (const p of o.data.polygons) p.use_smooth = true;
  return o;
};
const hi = importer("hi"), lo = importer("lo");
const sc = C.scene;
sc.render.engine = "CYCLES";
sc.cycles.device = "CPU";
const mat = D.materials.new("Cuisson");
mat.use_nodes = true;
lo.data.materials.clear();
lo.data.materials.append(mat);
const n = mat.node_tree.nodes.new("ShaderNodeTexImage");
mat.node_tree.nodes.active = n;
for (const o of [...D.objects]) o.select_set(false);
hi.select_set(true);
lo.select_set(true);
C.view_layer.objects.active = lo;
const cuire = (type, samples, fichier, taille) => {
  const im = D.images.new(fichier, taille, taille, { alpha: false, float_buffer: false });
  im.colorspace_settings.name = "Non-Color";
  n.image = im;
  sc.cycles.samples = samples;
  bpy.ops.object.bake({ type, use_selected_to_active: true, cage_extrusion: 0.012, max_ray_distance: 0.03, margin: 12, normal_space: "TANGENT" });
  im.pack();
};
if (ao) {
  sc.world ??= D.worlds.new("Monde");
  sc.world.light_settings.distance = 0.12;
  cuire("AO", ao, "ao", 1024);
} else cuire("NORMAL", 1, "normale", taille);
({ hi: hi.data.vertices.length, lo: lo.data.vertices.length });
