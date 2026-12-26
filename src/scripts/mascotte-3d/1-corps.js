// Phases 1 et 2 — le corps, construit comme un jouet articulé : chaque pièce est fabriquée à part, puis logée dans sa voisine.
// Les traits noirs des planches sont les jeux entre les pièces ; ils laissent voir l'âme de caoutchouc et les rotules.
import bpy from "bpy";
import { faireBras, B } from "./bras.js";
import { actif, masse, boite, cylindre, joindre, fondre, couper, refondre, modifier, appliquer, emboiter, lame, courbe, detacher, centre, finir, copier, deplacer, grandir, MAIN, couture, tour, sculpter, lisser, P } from "./atelier.js";
const D = bpy.data; for (const o of [...D.objects]) D.objects.remove(o);
for (const n of ["Haut"]) { const c = D.collections.get(n); if (c) c.hide_render = c.hide_viewport = false; }
const { X, F, EP } = B, J = 0.098, HA = 0.452, GE = 0.245;
let o;

// ---------- Le buste entier, d'un seul bloc : c'est de lui que sortent les plaques.
const bloc = fondre("bloc", [
  masse("a", [0, -0.012, 0.655], [0.162, 0.104, 0.108], 0.70), masse("b", [0.080, 0.036, 0.654], [0.092, 0.066, 0.084], 0.72, [0, -10, 0]), masse("c", [-0.080, 0.036, 0.654], [0.092, 0.066, 0.084], 0.72, [0, 10, 0]),
  masse("d", [0.108, -0.014, 0.612], [0.080, 0.080, 0.105], 0.88, [0, 16, 0]), masse("e", [-0.108, -0.014, 0.612], [0.080, 0.080, 0.105], 0.88, [0, -16, 0]), masse("f", [0, -0.020, 0.716], [0.158, 0.076, 0.040], 0.80),
  masse("g", [0, -0.006, 0.505], [0.148, 0.098, 0.115], 0.68), masse("h", [0, -0.004, 0.440], [0.142, 0.096, 0.090], 0.72), masse("i", [0, 0.004, 0.385], [0.066, 0.086, 0.066], 0.75), masse("j", [0.05, -0.045, 0.42], [0.078, 0.056, 0.078], 0.9), masse("k", [-0.05, -0.045, 0.42], [0.078, 0.056, 0.078], 0.9),
], 0.0040, 16);
couper(bloc, cylindre("col", [0, -0.012, 0.775], 0.072, 0.07));
for (const s of [1, -1]) couper(bloc, masse("hanche", [s * 0.129, 0.004, 0.352], [0.090, 0.140, 0.120], 1, [0, s * -20, 0]));
const ame = copier(bloc, "ame"); modifier(ame, "DISPLACE", { strength: -0.013, mid_level: 0, direction: "NORMAL" }); finir(ame, 0.005, 10);
for (const s of [1, -1]) couper(bloc, masse("epaule", [s * X, F, EP], [0.080, 0.080, 0.084], 1));

// ---------- Les lames. Les traits de face s'arrêtent au plan des côtés ; ceux du dos en repartent.
const m = (p) => p.map(([x, h]) => [-x, h]); const COTE = -0.030;
couper(bloc, boite("cotes", [0, COTE, 0.55], [0.6, 0.0036, 0.6], 0.0001, 0));
const front = [], dos = [];
for (const x of detacher(bloc)) (centre(x)[1] > COTE ? front : dos).push(x);
const devant = joindre("devant", front), arriere = joindre("arriere", dos);
const pec = [[0, 0.577], [0.03, 0.569], [0.07, 0.564], [0.115, 0.572], [0.15, 0.594], [0.21, 0.640]], abdo1 = [[0, 0.509], [0.05, 0.506], [0.102, 0.498]], abdo2 = [[0, 0.449], [0.05, 0.447], [0.085, 0.443]];
const oblique = [[0.128, 0.592], [0.108, 0.530], [0.092, 0.480], [0.070, 0.425]], flanc1 = [[0.096, 0.500], [0.125, 0.520], [0.20, 0.560]], flanc2 = [[0.072, 0.440], [0.11, 0.455], [0.19, 0.500]];
const tr = (o2, p, d, a, e) => { couper(o2, lame(courbe(p), e, d, a)); };
tr(devant, [[0, 0.80], [0, 0.571]], 0.35, -0.06, 0.0036);
tr(devant, [...m(pec).reverse().slice(0, -1), ...pec], 0.35, -0.06, 0.0040); tr(devant, [...m(abdo1).reverse().slice(0, -1), ...abdo1], 0.35, -0.06); tr(devant, [...m(abdo2).reverse().slice(0, -1), ...abdo2], 0.35, -0.06);
for (const s of [(p) => p, m]) { tr(devant, s(oblique), 0.35, -0.06); tr(devant, s(flanc1), 0.35, -0.06); tr(devant, s(flanc2), 0.35, -0.06); }
tr(arriere, [[0, 0.80], [0, 0.30]], 0.0, -0.35); const omo = [[0, 0.640], [0.06, 0.628], [0.12, 0.640], [0.2, 0.68], [0.26, 0.71]], rein = [[0, 0.545], [0.07, 0.552], [0.16, 0.580], [0.24, 0.615]], taille = [[0, 0.462], [0.08, 0.468], [0.17, 0.490], [0.24, 0.510]];
for (const p of [omo, rein, taille]) tr(arriere, [...m(p).reverse().slice(0, -1), ...p], 0.0, -0.35);
// Chaque plaque est reprise à la main, puis rangée avec l'os qui la porte.
const lots = { poitrine: [], ventre: [], bassin: [] }; const plaques = [];
for (const x of [...detacher(devant), ...detacher(arriere)]) { const c = centre(x); finir(x, 0.0019, 9, 0.0009); plaques.push([x.name, c.map((v) => +v.toFixed(3))]); const h = c[2]; const av = c[1] > COTE; lots[av ? (h > 0.590 ? "poitrine" : h > 0.452 ? "ventre" : "bassin") : h > 0.56 ? "poitrine" : h > 0.47 ? "ventre" : "bassin"].push(x); }
for (const [n, l] of Object.entries(lots)) joindre(n, l);
o = joindre("cou", [cylindre("a", [0, -0.012, 0.745], 0.056, 0.10), cylindre("b", [0, -0.012, 0.752], 0.063, 0.016, "h", 0.007), cylindre("c", [0, -0.012, 0.773], 0.063, 0.016, "h", 0.007)]);
// Le jonc : l'anneau de caoutchouc serti dans chaque ouverture de hanche.
bpy.ops.mesh.primitive_torus_add({ major_radius: 0.098, minor_radius: 0.0085, major_segments: 56, minor_segments: 12 }); o = bpy.context.active_object; o.name = "jonc"; o.rotation_euler = [0, (-49 * Math.PI) / 180, 0]; o.location = P([J - 0.008, 0.0, HA - 0.048]); actif(o); bpy.ops.object.transform_apply({ location: true, rotation: true, scale: true });

// ---------- Le bras gauche : fabriqué à part, dans son propre atelier.
await faireBras();

// ---------- La jambe gauche : la rotule est une pastille sertie entre la cuisse et le tibia.
const genou = fondre("genou", [masse("a", [J, 0.066, 0.250], [0.0435, 0.040, 0.048], 0.98)], 0.0019, 3);
const cuisse = fondre("cuisse", [masse("a", [J + 0.006, 0.002, 0.356], [0.101, 0.101, 0.132], 0.92, [0, -3, 0]), masse("b", [J + 0.008, 0.028, 0.372], [0.076, 0.078, 0.094], 1)], 0.0030, 10); couper(cuisse, boite("bas", [J, 0, 0.140], [0.4, 0.4, 0.170], 0.01, 0));
const tibia = fondre("tibia", [masse("a", [J + 0.001, -0.004, 0.178], [0.101, 0.096, 0.092], 0.90), masse("b", [J + 0.003, -0.026, 0.176], [0.088, 0.078, 0.074], 1)], 0.0030, 14); emboiter(tibia, cuisse); emboiter(cuisse, genou); emboiter(tibia, genou);
const pied = fondre("pied", [masse("a", [J, 0.058, 0.050], [0.101, 0.132, 0.088], 0.93)], 0.0030, 8); couper(tibia, masse("passage", [J, 0.062, 0.044], [0.122, 0.150, 0.096], 1)); couper(tibia, boite("bas", [J, 0, -0.096], [0.5, 0.5, 0.40], 0.01, 0));
finir(cuisse, 0.0019, 8); finir(tibia, 0.0019, 8);
await sculpter(cuisse, [couture(cuisse, "devant", [[J + 0.030, 0.485], [J + 0.004, 0.42], [J - 0.010, 0.34], [J - 0.004, 0.295]], 0.007, 0.0036), couture(cuisse, "gauche", [[-0.03, 0.48], [-0.022, 0.36], [-0.03, 0.24]], 0.007, 0.0034), couture(cuisse, "dos", [[J, 0.48], [J + 0.006, 0.36], [J, 0.24]], 0.007, 0.0034)]);
await sculpter(tibia, [couture(tibia, "devant", [[J - 0.030, 0.205], [J - 0.040, 0.17], [J - 0.052, 0.13]], 0.0065, 0.0034), couture(tibia, "devant", [[J + 0.030, 0.205], [J + 0.040, 0.17], [J + 0.052, 0.13]], 0.0065, 0.0034), couture(tibia, "gauche", [[-0.03, 0.26], [-0.03, 0.10]], 0.0065, 0.003), couture(tibia, "dos", [[J, 0.26], [J, 0.10]], 0.007, 0.0034)]);
fondre("cheville", [masse("a", [J, -0.012, 0.112], [0.066, 0.062, 0.058], 0.9)], 0.0024, 3);
// Le pied : coque avant, talon, et une semelle en deux morceaux.
const talon = fondre("talon", [masse("b", [J, -0.044, 0.056], [0.076, 0.070, 0.086], 0.82)], 0.0030, 8); emboiter(talon, pied); const sol = (q, a, b) => { couper(q, boite("h", [J, 0, b + 0.2], [0.6, 0.8, 0.4], 0.01, 0)); couper(q, boite("b", [J, 0, a - 0.2], [0.6, 0.8, 0.4], 0.01, 0)); };
const s1 = fondre("semelle", [masse("a", [J, 0.058, 0.038], [0.1055, 0.1365, 0.10], 0.93)], 0.0030, 8), s2 = fondre("semelle2", [masse("b", [J, -0.044, 0.038], [0.0795, 0.0735, 0.10], 0.82)], 0.0030, 8); emboiter(s2, s1); sol(s1, 0, 0.0350); sol(s2, 0, 0.0350); sol(pied, 0.0385, 0.3); sol(talon, 0.0385, 0.3);
for (const q of [pied, talon]) finir(q, 0.0019, 6); for (const q of [s1, s2]) finir(q, 0.0018, 5); joindre("semelle", [s1, s2]);
({ repli: couper.repli ?? 0, plaques, pieces: [...D.objects].map((x) => `${x.name}:${x.data.vertices.length}`).join(" ") });
