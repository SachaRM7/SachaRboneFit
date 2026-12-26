// Le bras gauche, objet à part entière : boule d'épaule, barillet du biceps, rotule, coque d'avant-bras, main à doigts emboîtés.
import bpy from "bpy";
import { Matrix, Vector } from "mathutils";
import { actif, masse, boite, cylindre, joindre, fondre, couper, modifier, appliquer, emboiter, detacher, centre, finir, copier, couture, tour, sculpter, lisser, P } from "./atelier.js";
const D = bpy.data;
export const B = { X: 0.196, F: -0.008, EP: 0.660, CO: 0.500, PO: 0.345 };
export const POUCE_LEVE = [[0.97, 0.16, -0.10], [0.99, 0.05, 0.10]];
export const MAINS = {
  // doigt : [écart, hauteur sous le poignet, éventail au repos, longueur 1, longueur 2, rayon]
  index: [0.0570, 0.124, 5, 0.045, 0.067, 0.0292], majeur: [-0.0025, 0.130, 0, 0.048, 0.070, 0.0298], auriculaire: [-0.0615, 0.117, -7, 0.041, 0.062, 0.0282], pouce: [0.070, 0.064, 44, 0.042, 0.060, 0.0312],
};
/** Un doigt : un cylindre droit, chaque bout étant soit rond, soit tranché net avec une arête adoucie. */
function tube(nom, r, haut, bas, rondHaut, rondBas) {
  const H = rondHaut ? haut : haut + 2 * r, L = rondBas ? bas : bas - 2 * r, o = cylindre(nom, [0, 0, (H + L) / 2], r, H - L, "h", 0, 48);
  modifier(o, "BEVEL", { width: r * 0.985, segments: 14, limit_method: "ANGLE", angle_limit: 0.9 }); appliquer(o);
  if (!rondHaut) couper(o, boite("c", [0, 0, haut + 0.15], [0.3, 0.3, 0.3], 0.001, 0)); if (!rondBas) couper(o, boite("c", [0, 0, bas - 0.15], [0.3, 0.3, 0.3], 0.001, 0));
  modifier(o, "BEVEL", { width: 0.0032, segments: 3, limit_method: "ANGLE", angle_limit: 0.9 }); return appliquer(o);
}
export async function faireBras() {
  const { X, F, EP, CO, PO } = B; const r = [];
  // --- Épaule : une boule un peu haute, avec sa couture oblique.
  const epaule = fondre("epaule", [masse("a", [X + 0.004, F, EP], [0.075, 0.074, 0.080], 0.97, [0, -8, 0])], 0.0019, 4);
  // --- Coude : une rotule. Le haut de l'avant-bras est une sphère centrée sur l'articulation, et le biceps la coiffe :
  // le jeu entre les deux reste le même à tous les angles.
  const RC = 0.0700, rotule = masse("rotule", [X, F, CO], [RC, RC, RC], 1);
  const biceps = fondre("biceps", [masse("a", [X + 0.001, F, 0.588], [0.0680, 0.0690, 0.070], 0.80), masse("b", [X, F + 0.012, 0.592], [0.058, 0.061, 0.058], 0.94)], 0.0028, 14); emboiter(biceps, epaule, 0.0032); emboiter(biceps, rotule, 0.0034); finir(biceps, 0.0018, 8);
  // --- Avant-bras : une grosse coque pleine, un col, un puits pour la main, et le coussinet du coude serti au dos.
  const coque = fondre("avantbras", [rotule, masse("a", [X + 0.001, F, 0.446], [0.0860, 0.0855, 0.090], 0.96), masse("b", [X, F, 0.398], [0.0690, 0.0680, 0.056], 0.76)], 0.0030, 22);
  couper(coque, boite("bas", [X, 0, 0.262], [0.4, 0.4, 0.190], 0.01, 0));                                             // le col
  couper(coque, fondre("puits", [masse("a", [X, F, 0.342], [0.0585, 0.0575, 0.046], 0.80)], 0.0030, 4));              // le puits où s'enfiche la main
  const coussin = fondre("coussin", [masse("a", [X, F - 0.045, CO - 0.014], [0.037, 0.033, 0.041], 1)], 0.0019, 3); emboiter(coque, coussin, 0.0024);
  // Le col est une bague à part ; le coussinet du coude aussi.
  couper(coque, boite("bague", [X, 0, 0.394], [0.4, 0.4, 0.0030], 0.01, 0));
  const morceaux = detacher(coque, 200).sort((a, b) => b.data.vertices.length - a.data.vertices.length); for (const x of morceaux) finir(x, 0.0018, 7);
  const par = morceaux.sort((a, b) => centre(b)[2] - centre(a)[2]); r.push(...par.map((x) => centre(x).map((v) => +v.toFixed(3))));
  const manchette = par[par.length - 1]; manchette.name = "manchette"; const av = joindre("avantbras", [...par.slice(0, -1), coussin]);
  await sculpter(av, [couture(av, "gauche", [[0.006, 0.535], [0.010, 0.47], [0.004, 0.396]], 0.0062, 0.0030)]);
  await sculpter(biceps, [couture(biceps, "devant", [[X + 0.012, 0.65], [X + 0.018, 0.59], [X + 0.012, 0.53]], 0.0060, 0.0028), couture(biceps, "dos", [[X, 0.65], [X + 0.006, 0.59], [X, 0.53]], 0.0060, 0.0028)]);
  await sculpter(epaule, [tour(epaule, [X, F], (a) => 0.628 - 0.018 * Math.sin(a) + 0.006 * Math.cos(2 * a), 0.0062, 0.0030)]);
  // --- La main. La paume est un bloc : dos bombé, talon rond, base du pouce fondue dedans.
  fondre("poignet", [masse("a", [X, F, PO + 0.004], [0.045, 0.042, 0.040], 0.95)], 0.0022, 3);
  const paume = fondre("paume", [
    masse("a", [X - 0.002, F, PO - 0.074], [0.0850, 0.0450, 0.062], 0.66), masse("b", [X, F, PO - 0.018], [0.0600, 0.0500, 0.058], 0.90), masse("c", [X - 0.002, F - 0.004, PO - 0.056], [0.0800, 0.0480, 0.066], 0.90),
    masse("d", [X + 0.040, F + 0.014, PO - 0.050], [0.042, 0.038, 0.050], 1, [0, -26, 0]),
  ], 0.0028, 22);
  const doigts = {};
  for (const [n, [dx, dh, , l1, l2, ry]] of Object.entries(MAINS)) {
    // Chaque doigt est modelé debout, articulation à l'origine, puis posé à sa place.
    const a = tube(`${n}1`, ry, ry, -l1 + 0.0011, true, false), b = tube(`${n}2`, ry * 1.01, -0.0011, -l2, false, true); const g = masse("g", [0, 0, 0], [ry * 0.93, ry * 0.93, ry * 0.93], 1, [0, 0, 0], 4); joindre(`${n}2`, [b, g]);   // l'articulation : une boule cachée, qui affleure quand le doigt plie
    doigts[n] = [a, D.objects.get(`${n}2`)];
  }
  const placer = (o, n, d = 0) => { const [dx, dh, ev] = MAINS[n], t = (ev * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); const f = n === "pouce" ? 0.012 : 0; o.data.transform(Matrix([[c, 0, -s, X + dx + s * d], [0, 1, 0, -(F + f)], [s, 0, c, PO - dh - c * d], [0, 0, 0, 1]])); };
  for (const [n, [a, b]] of Object.entries(doigts)) { placer(a, n); placer(b, n, MAINS[n][3]); emboiter(paume, a, 0.0022); }
  finir(paume, 0.0017, 7);
  await sculpter(paume, [couture(paume, "devant", [[X - 0.090, PO - 0.076], [X - 0.045, PO - 0.082], [X - 0.005, PO - 0.098], [X + 0.035, PO - 0.102], [X + 0.066, PO - 0.106]], 0.0066, 0.0032)]);
  for (const x of [...D.objects]) if (x.type === "MESH") lisser(x); return r;
}

/** Le pouce du poing : la première phalange part vers l'avant, la seconde se couche en travers des doigts. [dehors, avant, haut] */
export const POUCE_FERME = [[0.12, 0.80, -0.58], [-0.82, 0.38, -0.42]];
