import { bancDossier, rackCouche,
  anneau, banc, barre, barreCable, barreEZ, barresParalleles, boite, boule, caisson, disque, disqueSeul, haltere, kettlebell, montants, poignee, portique, pose, sacADos,
  pupitre, siege, smith as rails, tapis, tube, type Piece, type Placement,
} from "../accessoires";
import { add, euler, lerp, lerpV, mul, norm, qAxe, qRot, RAD, sub, type V } from "../maths";
import type { Charge, Erreur, Mouvement, Tenue } from "../mouvement";
import {
  allerRetour, ASSISE, assembler, cables, caler, CHARGES, debout, DEBOUT, deux, EP, equilibrer, etapes, HALT, jambes, leviers, levier, milieuEpaules,
  neg, pendre, pieds, RELACHE, rot, sangles, surHanche, surPointe, TENU2, X, Y, Zv,
} from "../gestes";
import { CHEVILLE, dirThorax, surThorax, type Bras, type Jambe, type Spec } from "../squelette";

/** Ce que tiennent les mains. */
export type Outil = "barre" | "ez" | "halteres" | "kettlebells" | "un-haltere" | "machine" | "aucun" | "disque";
const outil = (o: Outil, charge?: Partial<Charge>, rack = false): Partial<Mouvement> => {
  const c = (x: Charge) => ({ ...x, ...charge });
  switch (o) {
    case "barre": return { mobile: { barre }, tenu: { barre: "GD" }, charge: c(CHARGES.barre) };
    case "ez": return { mobile: { barre: barreEZ }, tenu: { barre: "GD" }, charge: c(CHARGES.ez) };
    case "halteres": return { mobile: HALT, tenu: TENU2, charge: c(CHARGES.halteres) };
    case "un-haltere": return { mobile: { hg: haltere }, tenu: { hg: "G" }, charge: c(CHARGES.halteres) };
    case "kettlebells": return { mobile: { hg: kettlebell, hd: kettlebell }, tenu: rack ? { hg: "RG", hd: "RD" } : { hg: "KG", hd: "KD" }, charge: c(CHARGES.kettlebell) };
    case "disque": return { mobile: { dq: disqueSeul }, tenu: { dq: "GD" }, charge: c({ ...CHARGES.lest, min: 2.5, max: 25 }) };
    case "machine": return { mobile: { pg: poignee(), pd: poignee() }, tenu: { pg: "G", pd: "D" }, charge: c(CHARGES.pile) };
    default: return {};
  }
};
/** Ne garde que le bras gauche en mouvement ; l'autre prend `repos`. */
const unBras = (s: Spec, repos: Bras): Spec => ({ ...s, bd: repos });

// --- Couché ----------------------------------------------------------------------
/** Allongé sur un banc incliné de `deg` (0 plat, négatif décliné) ou au sol. */
export const allonge = (deg: number, o: { sol?: boolean; h?: number; leve?: boolean } = {}): Spec => {
  const h = o.sol ? 0.0 : o.h ?? ASSISE;
  // À plat sur un banc, tout le dos est posé.
  const plat = deg === 0 && !o.sol;
  const n: V = [0, Math.cos(deg * RAD), Math.sin(deg * RAD)], l: V = [0, Math.sin(deg * RAD), -Math.cos(deg * RAD)];
  const bassin = add([0, h, deg > 0 ? 0 : -0.12], add(mul(n, 0.118), mul(l, deg > 0 ? 0.09 : 0)));
  return debout({
    bassin, r: [deg - 90, 0, 0], dos: [plat ? -2 : deg > 0 ? -3 : -6, 0, 0], cou: [o.sol ? 0 : 4, 0, 0],
    ...(o.sol ? jambes({ a: [0.16, CHEVILLE, bassin[2] + 0.45], cap: 6, genou: [0.05, 1, 0.1] })
      : deg < 0 ? jambes({ a: [0.12, bassin[1] - 0.1, bassin[2] + 0.72], cap: 0, pointe: 10, genou: [0, 1, 0.2] })
      : o.leve ? jambes({ a: [0.12, h + 0.32, 0.42], cap: 0, genou: [0, 1, 0.1] })
      : jambes({ a: [plat ? 0.29 : 0.26, CHEVILLE, deg > 0 ? 0.5 : 0.3], cap: 12, genou: [0.28, 0.9, 0.6] })),
  });
};
const decorBanc = (deg: number, o: { sol?: boolean; h?: number }): Piece[] => {
  if (o.sol) return tapis(-0.35);
  if (deg >= 0) return banc(deg, o.h);
  const q = euler([deg, 0, 0]);
  return [
    boite(add([0, ASSISE, -0.12], qRot(q, [0, -0.035, -0.32])), [0.28, 0.07, 1.2], "coussin", q), tube([0, 0.42, 0], [0, 0.03, 0], 0.03), tube([0, 0.2, -0.75], [0, 0.03, -0.75], 0.03),
    tube([-0.24, 0.03, 0], [0.24, 0.03, 0], 0.026), tube([-0.24, 0.03, -0.75], [0.24, 0.03, -0.75], 0.026), tube([-0.2, 0.5, 0.52], [0.2, 0.5, 0.52], 0.045, "coussin"), tube([0, 0.42, 0], [0, 0.5, 0.52], 0.026),
  ];
};
export interface OCouche {
  deg?: number; sol?: boolean; prise?: number; outil?: Outil; neutre?: boolean; supination?: boolean; smith?: boolean; une?: boolean; alterne?: boolean; machine?: boolean; cable?: boolean;
  coude?: number; erreurs?: Erreur[]; torsion?: boolean; serre?: boolean;
}
export const developpe = (o: OCouche = {}): Mouvement => {
  const deg = o.deg ?? 0;
  const ou = o.outil ?? "barre";
  const barreLongue = ou === "barre" || ou === "ez";
  const w = o.prise ?? (barreLongue ? 0.4 : 0.34);
  const spec = (u: number): Spec => {
    const s = allonge(deg, o);
    const m = milieuEpaules(s);
    const v = 1 - u;
    const largeur = barreLongue ? w : lerp(w + 0.06, o.serre ? 0.09 : 0.2, v);
    const haut = Math.sqrt(0.62 ** 2 - (largeur - EP[0]) ** 2);
    const poitrine = surThorax(s, [0, deg > 25 ? 1.38 : o.neutre || o.serre ? 1.3 : 1.33, barreLongue ? 0.128 : 0.09]);
    const c = lerpV(poitrine, add(m, mul([0, 1, 0], haut)), v);
    // Au sol, c'est le coude qui touche : la barre s'arrête plus haut.
    if (o.sol) c[1] = Math.max(c[1], lerp(0.4, m[1] + haut, v));
    const versPieds = dirThorax(s, [0, -1, 0]);
    const ouvert = o.coude ?? (w < 0.28 || o.neutre || o.serre ? 0.35 : 1);
    const coude: V = add([ouvert, -0.55, 0], mul(versPieds, 0.55));
    const pouce: V = o.neutre || o.serre ? neg(versPieds) : o.torsion ? norm(add(mul(neg(versPieds), u), mul(X, -v))) : o.supination ? X : neg(X);
    const b = deux({ a: add(c, [largeur, 0, 0]), pouce, coude });
    if (o.une) return unBras({ ...s, ...b }, { a: add(surThorax(s, [-0.2, 0.98, 0.06]), [0, 0, 0]), pouce: neg(versPieds), coude: [-1, -0.3, 0], poing: 0.3 });
    return { ...s, ...b };
  };
  const vue = -34;
  if (o.cable) return assembler(spec, cables([{ p: [1.0, 0.2, -0.45], dir: X, main: "G" }, { p: [-1.0, 0.2, -0.45], dir: neg(X), main: "D" }], "poignees", { decor: decorBanc(deg, o) }), { vue: 30, erreurs: ["coudes", "amplitude"] });
  return assembler(spec, outil(o.une ? "un-haltere" : ou, {}, true), {
    vue, haut: 26, erreurs: o.erreurs ?? (o.neutre ? ["amplitude", "cambre"] : ["coudes", "amplitude", "cambre"]),
    fixe: [...(barreLongue && !o.sol && !o.smith && deg === 0 ? decorBanc(deg, o).slice(0, 1) : decorBanc(deg, o)), ...(o.smith ? rails(allonge(deg).bassin[2] - (deg > 0 ? 0.42 : 0.36) + (deg > 0 ? 0.0 : 0)) : barreLongue && !o.sol && deg === 0 ? rackCouche(0.56, milieuEpaules(allonge(deg, o))[2] - 0.2, 0.92, 0.3) : barreLongue && !o.sol ? montants(0.58, milieuEpaules(allonge(deg, o))[2] - 0.2, deg > 0 ? 1.28 : 1.0) : [])],
  });
};
/** Développé assis sur machine : poignées sur un bras articulé devant ou au-dessus. */
export const machinePousse = (o: { sens?: "devant" | "haut" | "decline" | "incline"; neutre?: boolean; une?: boolean; disques?: boolean } = {}): Mouvement => {
  const sens = o.sens ?? "devant";
  const d: V = sens === "haut" ? [0, 1, 0.05] : sens === "incline" ? norm([0, 0.62, 0.8]) : sens === "decline" ? norm([0, -0.42, 0.9]) : [0, 0.05, 1];
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, 0.6, 0], r: [-10, 0, 0], dos: [2, 0, 0], ...pieds(0.2, 0.44, 12) });
    const m = milieuEpaules(s);
    const dep = add(m, sens === "haut" ? [0, 0.02, 0.09] : sens === "decline" ? [0, -0.17, 0.14] : sens === "incline" ? [0, -0.02, 0.15] : [0, -0.1, 0.15]);
    const w = lerp(0.34, sens === "haut" ? 0.27 : 0.25, u);
    const fin = add(m, mul(norm(d), sens === "haut" ? 0.6 : 0.585));
    const b = deux({ a: add(lerpV(dep, fin, u), [w, 0, 0]), pouce: o.neutre ? Y : sens === "haut" ? neg(X) : neg(X), coude: sens === "haut" ? [0.7, -1, 0] : [0.9, -0.75, -0.4] });
    return o.une ? unBras({ ...s, ...b }, { a: add(dep, [-0.34, 0, 0]), pouce: X, coude: [-1, -0.7, -0.4] }) : { ...s, ...b };
  };
  const sg = siegeDossier(0.48, -10);
  return assembler(spec, outil("machine", o.disques ? { ...CHARGES.disques, defaut: 40 } : {}), {
    vue: 48, erreurs: ["epaules", "amplitude"], fixe: [...sg, ...[-1, 1].map((k) => tube([k * 0.42, 0.03, -0.5], [k * 0.42, 1.75, -0.5], 0.03)), tube([-0.42, 1.75, -0.5], [0.42, 1.75, -0.5], 0.03), tube([-0.42, 0.03, -0.5], [0.42, 0.03, -0.5], 0.03), ...(o.disques ? [] : [boite([0, 0.62, -0.62], [0.34, 1.1, 0.16], "fonte")])],
    suite: (p) => ({
      c: (["G", "D"] as const).flatMap((c) => {
        const k = c === "G" ? 1 : -1, h = p.pts["prise" + c]!;
        const ext: V = add(h, [k * 0.09, 0, 0]);
        const coude: V = [k * 0.42, sens === "haut" ? h[1] - 0.05 : Math.min(1.7, h[1] + 0.32), sens === "haut" ? -0.2 : (h[2] - 0.5) / 2];
        return [{ pts: [h, ext, coude, [k * 0.42, sens === "haut" ? 1.1 : 1.66, -0.5] as V], r: 0.02, m: "cadre" as const }];
      }),
    }),
  });
};
const siegeDossier = (h: number, r: number): Piece[] => {
  const q = euler([r, 0, 0]);
  return [
    boite([0, h - 0.035, 0.08], [0.4, 0.07, 0.42], "coussin"), boite(add([0, h + 0.115, 0], qRot(q, [0, 0.33, -0.165])), [0.32, 0.74, 0.07], "coussin", q),
    tube([0, h - 0.06, 0.05], [0, 0.03, 0.05], 0.045), tube([0, h - 0.06, -0.05], add([0, h + 0.115, 0], qRot(q, [0, 0.3, -0.22])), 0.03), tube([0, 0.03, -0.5], [0, 0.03, 0.35], 0.035), tube([-0.25, 0.03, 0.3], [0.25, 0.03, 0.3], 0.03),
  ];
};
/** Écartés couchés : les bras décrivent un arc, coude à peine fléchi. */
export const ecarte = (o: { deg?: number; cable?: boolean; torsion?: boolean } = {}): Mouvement => {
  const deg = o.deg ?? 0;
  const spec = (u: number): Spec => {
    const s = allonge(deg);
    const a = lerp(83, 2, u);
    return { ...s, ...leviers(s, [Math.cos(a * RAD), 0, Math.sin(a * RAD)], rot([0, 0, 1], Y, -(90 - a) * 0 - 90 + a), lerp(12, 22, u), [0, 1, 0]) };
  };
  if (o.cable) return assembler(spec, cables([{ p: [1.15, 0.25, -0.5], dir: X, main: "G" }, { p: [-1.15, 0.25, -0.5], dir: neg(X), main: "D" }], "poignees", { decor: banc(deg), charge: { defaut: 10 } }), { vue: 25, haut: 18, erreurs: ["amplitude", "cambre"] });
  return assembler(spec, outil("halteres", { defaut: 10 }), { fixe: decorBanc(deg, {}), vue: 35, haut: 20, erreurs: ["amplitude", "cambre"] });
};
export const pullover = (o: { barre?: boolean } = {}): Mouvement => assembler((u) => {
  const s = allonge(0);
  const m = milieuEpaules(s);
  const a = lerp(86, -8, u) * RAD;
  const L = 0.6;
  return { ...s, ...deux({ a: [o.barre ? 0.22 : 0.045, m[1] + Math.sin(a) * L, m[2] - Math.cos(a) * L], pouce: o.barre ? neg(X) : rot([-0.4, 0, -1], X, 90 - a / RAD), coude: [0.8, 0.5, -0.2], poing: o.barre ? 1 : 0.5 }) };
}, {
  fixe: banc(0), vue: 62, erreurs: ["cambre", "amplitude"], ...(o.barre ? outil("barre", { defaut: 25 }) : {
    mobile: { hg: haltere }, charge: CHARGES.halteres,
    suite: (p, u) => ({ o: { hg: pose(add(mul(add(p.pts.priseG!, p.pts.priseD!), 0.5), mul([0, Math.sin(lerp(86, -8, u) * RAD), -Math.cos(lerp(86, -8, u) * RAD)], 0.06)), euler([lerp(86, -8, u) - 0, 90, 0].map((v, i) => (i === 0 ? 0 : i === 1 ? 90 : 90 - lerp(86, -8, u) + 90)) as V)) } }),
  }),
});
/** Extension des triceps allongé, bras fixes. */
export const barreFront = (o: { outil?: Outil; deg?: number; tate?: boolean; jm?: boolean } = {}): Mouvement => {
  const deg = o.deg ?? 0;
  const ou = o.outil ?? "barre";
  return assembler((u) => {
    const s = allonge(deg);
    const incl = o.jm ? lerp(0, -22, u) : 12;
    const dir: V = [ou === "halteres" ? 0.02 : -0.08, Math.sin(incl * RAD), Math.cos(incl * RAD)];
    if (o.tate) return { ...s, ...leviers(s, [0.12, -0.05, 1], [-1, -0.2, 0], lerp(4, 118, u), [0, 0.2, 1]) };
    return { ...s, ...leviers(s, dir, [0, 1, 0.1], lerp(4, o.jm ? 112 : 108, u), [-1, 0, 0]) };
  }, outil(ou, { defaut: ou === "halteres" ? 8 : 25 }), { fixe: decorBanc(deg, {}), vue: -76, haut: 4, erreurs: ["amplitude", "cambre"] });
};

// --- Vertical --------------------------------------------------------------------
/** Assis sur un banc à dossier, dos calé. */
export const assis = (dossier = 82, o: Partial<Spec> = {}): Spec => debout({
  bassin: [0, ASSISE + 0.115, 0], r: [dossier - 90, 0, 0], ...jambes({ a: [0.23, CHEVILLE, 0.42], cap: 14 }), ...o,
});
export interface OVertical { assis?: boolean; outil?: Outil; prise?: number; neutre?: boolean; arnold?: boolean; nuque?: boolean; smith?: boolean; une?: boolean; elanJambes?: boolean; sol?: boolean; genou?: boolean; alterne?: boolean; bradford?: boolean; dossier?: boolean; cable?: boolean; elastique?: boolean }
export const militaire = (o: OVertical = {}): Mouvement => {
  const ou = o.outil ?? "barre";
  const long = ou === "barre";
  const spec = (u0: number): Spec => {
    const u = o.elanJambes ? etapes([[0, 0], [0.28, 0], [0.8, 1], [1, 1]], u0) : o.bradford ? Math.sin(Math.PI * Math.min(1, u0)) * 0.55 : u0;
    const dip = o.elanJambes ? etapes([[0, 0], [0.24, 1], [0.42, 0], [1, 0]], u0) : 0;
    const base = o.sol ? debout({ bassin: [0, 0.118, 0], r: [4, 0, 0], ...jambes({ a: [0.28, 0.06, 0.82], cap: 12, pointe: -62 }) })
      : o.genou ? debout({ bassin: [0, 0.545, 0], jg: { a: [0.12, CHEVILLE, 0.42], cap: 4 }, jd: { ...surPointe(-0.1, -0.42, 62, 2), genou: [0, -0.3, 1] } })
      : o.assis ? assis(82) : debout({ ...pieds(0.15, 0, 10), bassin: [0, DEBOUT - 0.004 - dip * 0.11, 0] });
    const m = milieuEpaules(base);
    const w = o.prise ?? (long ? 0.33 : o.neutre || o.arnold ? 0.3 : 0.44);
    const devant = o.nuque ? -0.1 : o.bradford ? lerp(0.12, -0.11, u0) : long ? 0.125 : 0.05;
    const dep: V = add(m, [w, o.nuque ? 0.09 : long ? 0.03 : w > 0.4 ? 0.2 : 0.075, devant]);
    const larg = long ? w : lerp(w, w > 0.4 ? 0.29 : 0.22, u);
    const c = lerpV(dep, add(m, [larg, 0.585, -0.02]), u);
    // La barre contourne le visage.
    if (long && !o.nuque && !o.bradford) c[2] = lerp(0.125, -0.01, Math.pow(u, 1.6)) + m[2];
    if (o.bradford) c[2] = m[2] + devant;
    const pouce: V = o.arnold ? rot([1, 0, 0], Y, -180 * u) : o.neutre ? neg(Zv) : neg(X);
    const coude: V = o.arnold ? norm(lerpV([0.15, -1, 0.9], [1, -0.6, -0.1], u)) : o.neutre ? [0.35, -1, 0.6] : [long ? 0.9 : 1.3, long ? -1 : -0.7, o.nuque ? -0.3 : long ? 0.25 : 0];
    const b = deux({ a: o.arnold ? add(c, [lerp(-0.1, 0, u), 0, lerp(0.17, 0, u)]) : c, pouce, coude });
    if (o.une) return unBras({ ...base, ...b }, surHanche(base));
    return { ...base, ...b };
  };
  const decor: Piece[] = o.sol ? tapis(0.2) : o.assis ? bancDossier(ASSISE) : [];
  const er: Partial<Mouvement> = { vue: -34, haut: 5, erreurs: o.assis ? ["epaules", "amplitude"] : ["cambre", "epaules", "amplitude"] };
  if (o.elastique) return assembler(spec, { fixe: decor }, er, { suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["avantPied" + c]!, p.pts["prise" + c]!], r: 0.009, m: "accent" as const })) }) });
  if (o.cable) return assembler(spec, cables([{ p: [0.75, 0.13, -0.1], dir: X, main: "G" }, { p: [-0.75, 0.13, -0.1], dir: neg(X), main: "D" }], "poignees"), er);
  return assembler(spec, outil(o.une ? "un-haltere" : ou, long ? { defaut: 40 } : {}, true), er, { fixe: [...decor, ...(o.smith ? rails(o.nuque ? -0.1 : 0.12) : [])] }, o.une && ou === "kettlebells" ? { mobile: { hg: kettlebell }, tenu: { hg: "RG" as Tenue }, charge: CHARGES.kettlebell } : {});
};
/** Barre calée dans un coin : poussée oblique. */
export const landmine = (type: "presse" | "presse-une" | "rowing" | "rowing-une" | "squat"): Mouvement => {
  const row = type.startsWith("rowing");
  const ancre: V = row ? [0, 0.04, -1.25] : [0, 0.04, 1.75];
  const spec = (u: number): Spec => {
    if (row) {
      const s = equilibrer(debout({ bassin: [0, 0.83, 0], r: [58, 0, 0], cou: [-20, 0, 0], ...pieds(type === "rowing" ? 0.24 : 0.2, 0, 14) }), [0, 1.43, 0], 0.26);
      const h = lerp(0.42, 0.8, u);
      if (type === "rowing") return { ...s, ...deux({ a: [0.05, h, 0.3], pouce: [0, 0, 1], coude: [0.7, 0.8, -1] }) };
      return unBras({ ...s, bg: { a: [0.12, h, 0.3], pouce: neg(X), coude: [0.6, 0.8, -1] }, bd: RELACHE }, { a: [-0.14, 0.58, 0.16], pouce: X, coude: [-1, 0.2, 0], poing: 0.3 });
    }
    const s = debout({ bassin: [0, DEBOUT - 0.02, 0], r: [lerp(4, 12, u), 0, 0], ...pieds(0.17, 0, 10) });
    const c = lerpV([0, 1.32, 0.24], [0, 1.78, 0.44], u);
    if (type === "presse") return { ...s, ...deux({ a: add(c, [0.045, 0, 0]), pouce: [0, 0.7, -0.7], coude: [0.7, -1, -0.2], poing: 0.7 }) };
    return unBras({ ...s, bg: { a: add(c, [0.15, 0, -0.03]), pouce: [-0.3, 0.4, -0.7], coude: [0.4, -1, -0.2] }, bd: RELACHE }, surHanche(s));
  };
  return assembler(spec, {
    charge: { ...CHARGES.barre, defaut: 40 }, vue: row ? 48 : 58, erreurs: row ? ["dos-rond", "elan", "amplitude"] : ["cambre", "epaules", "amplitude"],
    fixe: [boite([0, 0.03, ancre[2]], [0.3, 0.05, 0.2], "cadre"), anneau([0, 0.07, ancre[2]], X, 0.045, 0.014)],
    mobile: { barre: (kg) => [tube([0, 0, 0.12], [0, 0, -2.0], 0.015, "acier"), tube([0, 0, 0.1], [0, 0, -0.32], 0.024, "acier"), ...Array.from({ length: Math.min(5, Math.max(1, Math.round((kg - 10) / 20))) }, (_, i) => disque([0, 0, -0.1 - i * 0.042], Zv, row ? 0.17 : 0.2, 0.036)), ...(row && type === "rowing" ? [tube([-0.09, -0.0, -0.02], [0.09, 0, -0.02], 0.016, "coussin")] : [])] },
    suite: (p) => {
      const c = type.endsWith("une") ? p.pts.priseG! : mul(add(p.pts.priseG!, p.pts.priseD!), 0.5);
      const d = norm(sub(c, ancre));
      const lacet = Math.atan2(d[0], d[2]) / RAD, tangage = -Math.asin(d[1]) / RAD;
      const bout = add(ancre, mul(d, 1.95));
      const q = euler([tangage, lacet, 0]);
      return { o: { barre: pose(row ? bout : add(c, mul(d, 0.12)), q) } };
    },
  });
};

// --- Tirages ---------------------------------------------------------------------
const penche = (deg: number, x = 0.15, z = 0.24): Spec => equilibrer(debout({ bassin: [0, 0.86, 0], r: [deg, 0, 0], cou: [-deg * 0.3, 0, 0], ...pieds(x, 0, 8) }), [0, 1.43, 0], z);
export interface ORowing { deg?: number; outil?: Outil; prise?: number; supination?: boolean; neutre?: boolean; une?: boolean; sol?: boolean; haut?: boolean; smith?: boolean; alterne?: boolean; elastique?: boolean; sac?: boolean }
export const rowing = (o: ORowing = {}): Mouvement => {
  const ou = o.outil ?? "barre";
  const deg = o.deg ?? 44;
  const spec = (u: number): Spec => {
    const s = penche(deg, 0.15, deg > 75 ? 0.3 : 0.24);
    const w = o.prise ?? (ou === "barre" ? 0.31 : 0.24);
    const pouce: V = o.supination ? X : o.neutre ? Zv : neg(X);
    const g = pendre(s, w, 0.02, pouce).bg.a!;
    const fin = surThorax(s, [w + (o.neutre ? 0 : 0.0), o.haut ? 1.33 : 1.12, 0.16]);
    const b = deux({ a: lerpV(g, [w, fin[1], fin[2]], u), pouce, coude: [o.haut ? 1.6 : o.neutre || o.supination ? 0.25 : 0.7, 0.8, -0.7] });
    return { ...s, ...b, scap: [0, lerp(8, -8, u)], ...(o.une ? { bd: { a: surThorax(s, [-0.2, 0.86, 0.2]), pouce: X, coude: [-1, 0.2, 0] as V, poing: 0.3 } } : {}) };
  };
  const er: Partial<Mouvement> = { vue: 33, haut: 3, erreurs: ["dos-rond", "elan", "epaules", "amplitude"] };
  if (o.elastique) return assembler(spec, er, { suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["avantPied" + c]!, p.pts["prise" + c]!], r: 0.009, m: "accent" as const })) }) });
  if (o.sac) return assembler(spec, er, { mobile: { sac: sacADos() }, charge: { ...CHARGES.lest, defaut: 10, max: 30 }, suite: (p) => ({ o: { sac: pose(add(mul(add(p.pts.priseG!, p.pts.priseD!), 0.5), [0, -0.2, 0])) } }) });
  return assembler(spec, outil(o.une ? "un-haltere" : ou, ou === "barre" ? { defaut: 50 } : { defaut: 18 }), er, o.smith ? { fixe: rails(0.27) } : {});
};
/** Rowing à un bras, genou et main en appui sur un banc. */
export const rowingBanc = (o: { kb?: boolean; cable?: boolean; meadows?: boolean; kickback?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0.04, 0.85, -0.38], r: [80, 0, 0], cou: [-22, 0, 0], jg: { a: [0.2, CHEVILLE, -0.42], cap: 8 }, jd: { a: [-0.11, 0.5, -0.78], pointe: 74, cap: 0, genou: [0, -1, 0.6] } });
    const c = surThorax(s, EP);
    const app: Bras = { a: [-0.13, ASSISE + 0.02, c[2] + 0.06], doigts: Zv, paume: neg(Y), coude: [-1, 0, -0.3], poing: 0 };
    if (o.kickback) return { ...s, bd: app, bg: levier(s, [0.05, -1, 0.02], Zv, lerp(88, 4, u), [0, 0.1, 1]) };
    return { ...s, r: [80, 0, 6 * u], scap: [0, lerp(10, -10, u)], bd: app, bg: { a: lerpV(add(c, [0.02, -0.61, 0.02]), add(surThorax(s, [0.21, 1.08, 0.06]), [0.02, 0, 0]), u), pouce: Zv, coude: [0.25, 0.9, -0.8] } };
  };
  const b: Piece[] = [boite([-0.12, ASSISE - 0.035, -0.32], [0.28, 0.07, 1.2], "coussin"), tube([-0.12, 0.38, -0.78], [-0.12, 0.03, -0.78], 0.03), tube([-0.12, 0.38, 0.14], [-0.12, 0.03, 0.14], 0.03), tube([-0.36, 0.03, -0.78], [0.12, 0.03, -0.78], 0.026), tube([-0.36, 0.03, 0.14], [0.12, 0.03, 0.14], 0.026)];
  if (o.cable) return assembler(spec, cables([{ p: [0.2, 0.3, 1.05], dir: Zv, main: "G" }], "poignee", { decor: b, charge: { defaut: 20 } }), { vue: 62, erreurs: ["dos-rond", "elan", "amplitude"] });
  return assembler(spec, o.kb ? { mobile: { hg: kettlebell }, tenu: { hg: "KG" }, charge: CHARGES.kettlebell } : outil("un-haltere", { defaut: o.kickback ? 6 : 22 }), { fixe: b, vue: 62, erreurs: ["dos-rond", "elan", "amplitude"] });
};
/** À plat ventre sur un banc incliné. */
const ventral = (deg: number): Spec => {
  const n: V = [0, Math.cos(deg * RAD), -Math.sin(deg * RAD)], l: V = [0, Math.sin(deg * RAD), Math.cos(deg * RAD)];
  const bassin = add([0, 0.62, -0.12], add(mul(n, 0.12), mul(l, 0.05)));
  return debout({ bassin, r: [90 - deg, 0, 0], cou: [-14, 0, 0], jg: surPointe(0.16, -0.62, 48, 4), jd: surPointe(-0.16, -0.62, 48, 4) });
};
const decorVentral = (deg: number): Piece[] => {
  const q = euler([-deg, 0, 0]);
  const c = add([0, 0.62, -0.12], qRot(q, [0, -0.035, 0.3]));
  return [boite(c, [0.28, 0.07, 0.82], "coussin", q), tube(c, [0, 0.03, 0.1], 0.03), tube([0, 0.03, -0.35], [0, 0.03, 0.55], 0.03), tube([-0.26, 0.03, 0.5], [0.26, 0.03, 0.5], 0.026), tube([-0.26, 0.03, -0.35], [0.26, 0.03, -0.35], 0.026), tube(c, [0, 0.03, 0.45], 0.024)];
};
export type Ventral = "rowing" | "oiseau" | "y" | "curl" | "frontale" | "plat" | "shrug" | "t-bar" | "presse";
export const surBancVentral = (g: Ventral, o: { deg?: number; outil?: Outil; neutre?: boolean; une?: boolean } = {}): Mouvement => {
  const deg = o.deg ?? (g === "curl" ? 48 : 34);
  const ou = o.outil ?? "halteres";
  const spec = (u: number): Spec => {
    const s = ventral(deg);
    const w = ou === "barre" ? 0.3 : 0.21;
    const p0: V = o.neutre ? Zv : neg(X);
    const bas = pendre(s, w, 0, p0, 0.61).bg.a!;
    let b: Pick<Spec, "bg" | "bd">;
    if (g === "rowing" || g === "plat" || g === "t-bar") b = deux({ a: lerpV(bas, add(surThorax(s, [w + 0.05, 1.12, 0.04]), [0, 0, 0]), u), pouce: p0, coude: [0.7, 0.9, -0.5] });
    else if (g === "oiseau") b = leviers(s, rot([0.04, 0, 1], Y, lerp(4, 84, u)), [0, -0.3, 1], 14, [-0.0, 1, 0]);
    else if (g === "y") b = leviers(s, norm([lerp(0.08, 0.55, u), lerp(-0.6, 0.85, u), lerp(0.8, 0.05, u)]), [0, 0.2, 1], 6, [0, 0.4, 1]);
    else if (g === "frontale") b = leviers(s, [0.05, lerp(-0.62, 0.95, u), lerp(0.8, 0.1, u)], [0, 1, 0.3], 6, neg(X));
    else if (g === "presse") b = leviers(s, [0.25, lerp(0.15, 1, u), lerp(-0.1, 0.0, u)], [0, 1, 0.2], lerp(120, 6, u), neg(X));
    else b = leviers(s, [0.03, -Math.sin((90 - deg) * RAD) * -0 - Math.sin(deg * RAD), Math.cos(deg * RAD)], [0, 1, 0.2], lerp(6, 128, u), [1, 0, 0]);
    return { ...s, ...b, ...(o.une ? { bd: { a: add(surThorax(s, [-0.2, 1.2, 0.2]), [0, 0, 0]), pouce: Zv, coude: [-1, 0, 0] as V } } : {}) };
  };
  return assembler(spec, outil(ou, { defaut: ou === "barre" ? 40 : g === "rowing" ? 18 : 7 }), { fixe: decorVentral(deg), vue: 52, erreurs: g === "curl" ? ["amplitude", "epaules"] : ["epaules", "amplitude"] });
};
/** Assis face à la machine, buste en appui, on tire vers soi. */
export const machineTire = (o: { haut?: boolean; neutre?: boolean; une?: boolean; supination?: boolean; disques?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, 0.6, 0], r: [4, 0, 0], ...pieds(0.24, 0.36, 14), scap: [0, lerp(14, -12, u)] });
    const m = milieuEpaules(s);
    const dep: V = [0.21, m[1] + (o.haut ? 0.32 : -0.06), m[2] + (o.haut ? 0.5 : 0.58)];
    const fin: V = [0.25, m[1] - (o.haut ? 0.13 : 0.24), m[2] + 0.13];
    const b = deux({ a: lerpV(dep, fin, u), pouce: o.neutre ? Y : o.supination ? X : neg(X), coude: [o.neutre || o.supination ? 0.2 : 0.7, -0.7, -1] });
    return { ...s, ...(o.une ? unBras({ ...s, ...b }, { a: [-0.2, m[1] - 0.2, 0.33], pouce: Y, coude: [-1, -0.6, 0] }) : b) };
  };
  return assembler(spec, outil("machine", o.disques ? { ...CHARGES.disques, defaut: 40 } : { defaut: 40 }), {
    vue: 118, erreurs: ["elan", "epaules", "amplitude"],
    fixe: [boite([0, 0.445, 0], [0.38, 0.07, 0.4], "coussin"), boite([0, 0.98, 0.185], [0.26, 0.4, 0.07], "coussin"), tube([0, 0.42, 0], [0, 0.03, 0], 0.04), tube([0, 0.98, 0.22], [0, 0.95, 0.55], 0.03), tube([0, 0.03, 0.62], [0, 1.95, 0.62], 0.035), tube([0, 0.03, -0.25], [0, 0.03, 0.75], 0.035), tube([-0.32, 0.03, 0.75], [0.32, 0.03, 0.75], 0.03), tube([-0.4, 1.9, 0.62], [0.4, 1.9, 0.62], 0.03), ...(o.disques ? [] : [boite([0, 0.6, 0.8], [0.34, 1.05, 0.16], "fonte" as const)])],
    suite: (p) => ({ c: (["G", "D"] as const).map((c) => { const k = c === "G" ? 1 : -1, h = p.pts["prise" + c]!; return { pts: [h, add(h, [k * 0.08, 0.02, 0.03]), [k * 0.36, 1.88, 0.62] as V], r: 0.019, m: "cadre" as const }; }) }),
  });
};
/** Assis au sol ou sur un banc bas, câble horizontal. */
export const tirageHorizontal = (o: { prise?: "triangle" | "barre" | "une" | "corde"; large?: boolean; supination?: boolean; visage?: boolean; tourne?: boolean } = {}): Mouvement => {
  const pr = o.prise ?? "triangle";
  const h = 0.46;
  // Pieds à plat sur deux appuis inclinés, plus bas que l'assise.
  const pied: V = [0.13, 0.4, 0.73], penchePied = -62;
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, h + 0.115, 0], r: [lerp(18, -4, u), 0, 0], dos: [-2, 0, 0], scap: [0, lerp(16, -12, u)], ...jambes({ a: pied, cap: 0, pointe: penchePied, genou: [0.15, 1, 0] }) });
    const m = milieuEpaules(s);
    const w = pr === "triangle" ? 0.045 : pr === "une" ? 0.14 : pr === "corde" ? 0.05 : o.large ? 0.42 : 0.24;
    const neutre = pr === "triangle" || pr === "une" || pr === "corde";
    const fin: V = o.visage ? add(m, [0.2, 0.13, 0.12]) : [w + (pr === "une" ? 0.05 : 0), m[1] - (o.large ? 0.17 : 0.24), m[2] + 0.2];
    const b = deux({ a: lerpV([w, m[1] - 0.05, m[2] + 0.58], fin, u), pouce: neutre ? Y : o.supination ? X : neg(X), coude: [o.large || o.visage ? 1.2 : 0.25, o.visage ? 0.3 : -0.6, -1] });
    return pr === "une" ? unBras({ ...s, ...b }, { a: [-0.16, 0.62, 0.34], pouce: X, coude: [-1, 0, -0.3], poing: 0.3 }) : { ...s, ...b };
  };
  const z = 1.2;
  return assembler(spec, cables([{ p: [pr === "une" ? 0.12 : 0, o.visage ? 1.0 : 0.68, z], dir: Zv, main: pr === "une" ? "G" : "GD" }], pr === "une" ? "poignee" : pr === "corde" ? "corde" : pr === "triangle" ? "triangle" : "barre", {
    largeur: pr === "triangle" ? 0.1 : o.large ? 0.5 : 0.32, charge: { defaut: 45 },
    decor: [boite([0, h - 0.035, -0.12], [0.32, 0.07, 0.86], "coussin"), tube([0, h - 0.1, -0.5], [0, h - 0.1, z], 0.032), tube([0, h - 0.1, -0.42], [0, 0.04, -0.56], 0.03, "acier"), tube([-0.24, 0.04, -0.56], [0.24, 0.04, -0.56], 0.03, "acier"), tube([-0.2, h - 0.1, 0.86], [0.2, h - 0.1, 0.86], 0.024),
      ...[-1, 1].map((k) => boite(add([k * pied[0], pied[1], pied[2]], qRot(euler([penchePied, 0, 0]), [0, -CHEVILLE - 0.014, 0.05])), [0.12, 0.028, 0.36], "cadre", euler([penchePied, 0, 0])))],
  }), { vue: 124, haut: 8, voir: [[0, 0, 1.6], [0, 1.45, 1.6]], erreurs: ["elan", "dos-rond", "epaules", "amplitude"] });
};
export const tirageVertical = (o: { prise?: "large" | "serree" | "neutre" | "supination" | "moyenne" | "une"; machine?: boolean; genoux?: boolean; elastique?: boolean } = {}): Mouvement => {
  const pr = o.prise ?? "moyenne";
  const w = { large: 0.46, serree: 0.13, neutre: 0.045, supination: 0.2, moyenne: 0.45, une: 0.16 }[pr];
  const neutre = pr === "neutre" || pr === "une";
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, o.genoux ? 0.56 : 0.575, 0], r: [lerp(-4, -14, u), 0, 0], scap: [lerp(14, -10, u), 0], cou: [-6, 0, 0],
      ...(o.genoux ? jambes({ ...surPointe(0.12, -0.42, 62, 2), genou: [0.1, -0.3, 1] }) : pieds(0.17, 0.4, 8)) });
    const m = milieuEpaules(s);
    const haut = Math.sqrt(0.63 ** 2 - (w - EP[0]) ** 2) + 0.03;
    const dep: V = [w, m[1] + haut, m[2] + 0.1];
    const fin: V = [w * (pr === "une" ? 1.4 : 1), m[1] + (pr === "large" ? 0.02 : -0.06), m[2] + 0.19];
    const b = deux({ a: lerpV(dep, fin, u), pouce: neutre ? neg(Zv) : pr === "supination" || pr === "serree" ? X : neg(X), coude: [pr === "large" || pr === "moyenne" ? 1.4 : 0.6, -1, pr === "neutre" || pr === "supination" ? 0.3 : -0.35] });
    return pr === "une" ? unBras({ ...s, ...b }, { a: [-0.15, 0.7, 0.32], pouce: X, coude: [-1, 0, -0.3], poing: 0.3 }) : { ...s, ...b };
  };
  const er: Partial<Mouvement> = { vue: 216, haut: 4, erreurs: ["elan", "epaules", "amplitude"] };
  if (o.elastique) return assembler(spec, er, { fixe: portique(2.15, 0.6, 0.12), suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [[c === "G" ? 0.12 : -0.12, 2.15, 0.12], p.pts["prise" + c]!], r: 0.009, m: "accent" as const })) }) });
  const decor: Piece[] = o.genoux ? tapis(0) : [boite([0, 0.42, -0.02], [0.38, 0.07, 0.38], "coussin"), boite([0, 0.2, 0.0], [0.11, 0.38, 0.11], "cadre"), boite([0, 0.2, 0.34], [0.09, 0.38, 0.09], "cadre"), boite([0, 0.012, 0.4], [0.56, 0.024, 1.2], "acier"), boite([0, 1.12, 1.02], [0.66, 2.24, 0.36], "colonne"), boite([-0.2, 1.12, 0.835], [0.07, 2.2, 0.02], "cadre"), boite([0.2, 1.12, 0.835], [0.07, 2.2, 0.02], "cadre"), tube([-0.24, 0.69, 0.24], [0.24, 0.69, 0.24], 0.05, "coussin"), tube([0, 0.69, 0.26], [0, 0.6, 0.62], 0.028), tube([0, 0.05, -0.2], [0, 0.05, 0.6], 0.035)];
  return assembler(spec, cables([{ p: [pr === "une" ? 0.12 : 0, 2.06, 0.32], dir: Zv, main: pr === "une" ? "G" : "GD" }], pr === "une" ? "poignee" : pr === "neutre" ? "triangle" : "barre", { largeur: pr === "neutre" ? 0.1 : pr === "large" || pr === "moyenne" ? 0.64 : 0.36, charge: { defaut: 45 }, decor }), er);
};
/** Tractions : la barre est fixe, le corps monte. */
export const traction = (o: { prise?: "pronation" | "supination" | "neutre" | "large" | "serviette"; lest?: boolean; machine?: boolean; elastique?: boolean; pied?: boolean; equerre?: boolean; scapula?: boolean; suspendu?: boolean } = {}): Mouvement => {
  const H = 2.25;
  const pr = o.prise ?? "pronation";
  const w = { pronation: 0.28, supination: 0.2, neutre: 0.2, large: 0.44, serviette: 0.17 }[pr];
  const haut = Math.sqrt(0.63 ** 2 - (w - EP[0]) ** 2);
  const spec = (u: number): Spec => {
    const v = o.scapula ? 0.0 : o.suspendu ? 0 : u;
    const sc = o.scapula ? lerp(16, -10, u) : o.suspendu ? 12 : lerp(14, -10, v);
    let s = debout({ r: [lerp(0, -12, v), 0, 0], dos: [lerp(0, -8, v), 0, 0], cou: [-8 * v, 0, 0], scap: [sc, 0],
      ...jambes(o.equerre ? { ha: [92, 2, 0], pli: 4, chev: 22 } : o.machine ? { ha: [80, 3, 0], pli: 98, chev: 20 } : { ha: [lerp(2, 5, v), 3, 0], pli: lerp(8, 11, v), chev: 35 }) });
    const e = o.scapula ? lerp(haut, haut - 0.055, u) : lerp(haut, 0.17, v);
    s = caler(s, [0, EP[1], EP[2]], [0, H - e - (sc + 10) * 0.0012, lerp(0, -0.15, v)]);
    if (o.pied) Object.assign(s, jambes({ a: [0.1, 0.85 + CHEVILLE, 0.4], pointe: 0 }));
    const pouce: V = pr === "supination" ? X : pr === "neutre" || pr === "serviette" ? neg(Zv) : neg(X);
    return { ...s, ...deux({ a: [w, H - (pr === "serviette" ? 0.24 : 0), 0], pouce, coude: [pr === "large" ? 1.3 : 0.7, -1, pr === "supination" || pr === "neutre" ? 0.5 : 0.05] }) };
  };
  return assembler(spec, {
    vue: 222, haut: 3, zoom: 0.95, erreurs: o.suspendu ? ["epaules"] : ["elan", "epaules", "amplitude"],
    fixe: [...portique(H, 0.62), ...(pr === "neutre" ? [-1, 1].map((k) => tube([k * 0.2, H, -0.12], [k * 0.2, H, 0.16], 0.017, "acier")) : []), ...(pr === "serviette" ? [-1, 1].map((k) => boite([k * 0.17, H - 0.18, 0], [0.05, 0.4, 0.03], "blanc")) : []), ...(o.pied ? caisson([0, 0.85, 0.44], [0.5, 0.85, 0.36]) : [])],
    ...(o.lest ? { charge: CHARGES.lest, mobile: { lest: (kg) => [tube([0, 0.32, 0], [0, 0, 0], 0.007, "acier"), ...Array.from({ length: Math.max(1, Math.ceil(kg / 20)) }, (_, i) => disque([0, -0.1, i * 0.034], Zv, 0.1 + Math.min(kg, 20) * 0.004, 0.03))] } } : {}),
    ...(o.machine ? { charge: { ...CHARGES.pile, defaut: 30 }, mobile: { appui: [boite([0, -0.05, 0], [0.42, 0.07, 0.3], "coussin"), tube([0, -0.08, 0], [0, -0.08, 0.5], 0.03)] } } : {}),
    suite: (p) => ({
      o: { ...(o.lest ? { lest: pose(add(p.pts.bassin!, [0, -0.34, 0.12])) } : {}), ...(o.machine ? { appui: pose(add(mul(add(p.pts.genouG!, p.pts.genouD!), 0.5), [0, -0.05, -0.08])) } : {}) },
      c: o.elastique ? [{ pts: [[0.04, H, 0], add(p.pts.genouG!, [-0.08, -0.06, 0]), [-0.04, H, 0]], r: 0.012, m: "accent" as const }] : [],
    }),
  });
};
/** Rowing inversé : corps gainé sous une barre fixe. */
export const tractionAustralienne = (o: { anneaux?: boolean; h?: number; genoux?: boolean } = {}): Mouvement => {
  const h = o.h ?? 0.92;
  const spec = (u: number): Spec => planche({ mains: [0, h, 0], ep: lerp(0.6, 0.16, u), dorsal: true }, () => deux({ a: [0.28, h, 0], pouce: o.anneaux ? [0, 0, -1] : neg(X), coude: [0.8, -1, 0.4] }));
  return assembler(spec, { vue: 60, erreurs: ["bassin", "epaules", "amplitude"], ...(o.anneaux ? sangles(2.2, 0) : { fixe: [tube([-0.75, h, 0], [0.75, h, 0], 0.018, "acier"), ...montants(0.62, -0.02, h + 0.1)] }) });
};
/**
 * Corps gainé, talons (ou pointes) au sol. `ep` : distance des épaules aux mains.
 * `dorsal` : face vers le haut, sous l'appui.
 */
export function planche(o: { mains: V; ep: number; dorsal?: boolean; pieds?: number; hanches?: number; genoux?: boolean; avance?: number; dos?: number; ecartPieds?: number; un?: boolean }, bras: (s: Spec) => Pick<Spec, "bg" | "bd">): Spec {
  const L = o.genoux ? 0.94 : 1.345;
  const hp = o.pieds ?? 0;
  const yCh = o.genoux ? 0.06 : o.dorsal ? CHEVILLE + 0.0 + hp : 0.16 + hp;
  const yEp = o.dorsal ? o.mains[1] - o.ep : o.mains[1] + o.ep;
  const dz = Math.sqrt(Math.max(0.05, L * L - (yEp - yCh) ** 2));
  const a = Math.asin((yEp - yCh) / L) / RAD;
  const zEp = o.mains[2] + (o.avance ?? 0);
  if (o.dorsal) {
    // Dos vers le sol : tête vers -Z, pieds vers +Z.
    let s = debout({ r: [a - 90, 0, 0], cou: [4, 0, 0], ...jambes({ a: [0.1, yCh, zEp + dz], pointe: -28, cap: 4 }) });
    s = caler(s, [0, EP[1], EP[2]], [0, yEp, zEp]);
    return { ...s, ...bras(s) };
  }
  const hanches = o.hanches ?? 0;
  const x = o.ecartPieds ?? 0.09;
  const jambe: Jambe = o.genoux ? { a: [x, 0.13, zEp - dz - 0.36], pointe: 60, genou: [0, -1, 0.3] } : { a: [x, yCh, zEp - dz], pointe: 70, orteils: 66, cap: 2, genou: [0, -1, 0.4] };
  let s = debout({ r: [90 - a + hanches * 0.9, 0, 0], dos: [o.dos ?? 0, 0, 0], cou: [-5, 0, 0], ...jambes(jambe) });
  s = caler(s, [0, EP[1], EP[2]], [0, yEp, zEp]);
  if (o.un) s.jd = { ...s.jd, a: add(s.jd.a!, [0, 0.14, 0]) };
  return { ...s, ...bras(s) };
}
export interface OPompe { w?: number; h?: number; pieds?: number; genoux?: boolean; poignees?: boolean; pike?: boolean; archer?: boolean; une?: boolean; assistee?: boolean; explosive?: boolean; lest?: boolean; prof?: number; caissons?: boolean; murale?: boolean; ballon?: boolean; plus?: boolean; elevation?: boolean; coude?: number; equilibre?: boolean; sangles?: boolean; piedsSangles?: boolean; tuck?: boolean; dive?: boolean; halt?: boolean; supination?: boolean }
export const pompe = (o: OPompe = {}): Mouvement => {
  const h = o.murale ? 1.28 : o.h ?? (o.poignees || o.halt || o.caissons ? 0.14 : 0);
  const w = o.w ?? 0.32;
  const spec = (u0: number): Spec => {
    const u = o.explosive ? etapes([[0, 0], [0.45, 1], [0.7, 0], [0.86, 0], [1, 0]], u0) : o.plus ? 0 : u0;
    const vol = o.explosive ? Math.max(0, Math.sin(((u0 - 0.68) / 0.24) * Math.PI)) * (u0 > 0.68 && u0 < 0.92 ? 0.12 : 0) : 0;
    const bas = o.prof ?? (o.caissons ? 0.05 : 0.16);
    const dec = o.archer ? 0.17 * u : o.une ? 0.03 : 0;
    if (o.equilibre) {
      const m: V = [0.27, 0.02, 0.24];
      const s = caler(debout({ r: [180 - 6, 0, 0], cou: [-22, 0, 0], ...jambes({ ha: [-4, 3, 0], pli: 5, chev: 42 }) }), [0, EP[1], EP[2]], [0, lerp(0.62, 0.3, u), 0.27]);
      return { ...s, ...deux({ a: m, doigts: Zv, paume: neg(Y), coude: [0.7, 0, -1], poing: 0 }) };
    }
    if (o.murale) {
      const s = debout({ ...pieds(0.12, -0.72, 6) });
      const a = lerp(22, 40, u) * 0 + lerp(18, 33, u);
      const L = 1.345;
      const ep: V = [0, CHEVILLE + Math.cos(a * RAD) * L, -0.72 + Math.sin(a * RAD) * L];
      const t = caler({ ...s, r: [a, 0, 0], cou: [-8, 0, 0] }, [0, EP[1], EP[2]], ep);
      return { ...t, ...deux({ a: [0.26, h, 0.26], doigts: Y, paume: Zv, coude: [0.7, -1, -0.4], poing: 0 }) };
    }
    const poing = o.poignees || o.halt || o.sangles;
    return planche({ mains: [0, h, 0], ep: lerp(o.archer ? 0.5 : w > 0.38 ? 0.56 : 0.585, bas, u) + vol + (o.plus ? lerp(-0.045, 0.02, u0) : 0), pieds: o.pieds, genoux: o.genoux, avance: o.pike ? lerp(-0.12, 0.05, u) : lerp(0, 0.06, u), hanches: o.pike ? 42 : 0, ecartPieds: o.une || o.assistee ? 0.3 : 0.09 }, (s0) => {
      const s = s0;
      if (dec) s.bassin = add(s.bassin, [dec, 0, 0]);
      if (o.plus) s.scap = [0, lerp(-12, 24, u0)];
      const g: Bras = poing ? { a: [w, h + vol, 0], pouce: o.supination ? X : o.halt ? Zv : neg(X), coude: [o.coude ?? 0.8, 0.4, -1] }
        : { a: [o.archer ? 0.48 : w, h + 0.012 + vol, 0], doigts: norm([w < 0.12 ? -0.75 : 0.06, 0, o.supination ? -1 : 1]), paume: neg(Y), coude: [o.coude ?? (w < 0.2 ? 0.25 : 0.8), 0.4, -1], poing: 0 };
      const b = deux(g);
      if (o.archer) b.bd = { ...b.bd, a: [-0.52, h + 0.012, 0], coude: [-0.3, 1, -0.3] };
      if (o.une) { b.bg = { ...g, a: [0.1, h + 0.012, 0] }; b.bd = { ep: [-34, 14, 30], pli: 100, poing: 0.3 }; }
      if (o.assistee) { b.bg = { ...g, a: [0.13, 0.012, 0] }; b.bd = { ...b.bd, a: [-0.62, 0.21, 0], coude: [0, 1, 0] }; }
      return b;
    });
  };
  const pike = (u: number): Spec => {
    // Bassin haut : hanches à l'équerre, tête vers le sol.
    const hp = o.pieds ?? 0;
    const e = lerp(0.585, 0.2, u);
    const ep: V = [0, e, lerp(-0.1, 0.12, u)];
    const t = lerp(142, 138, u) + (hp ? 18 : 0);
    let s = debout({ r: [t, 0, 0], cou: [-8, 0, 0], ...jambes({ a: [0.1, 0.16 + hp, -0.86 + (hp ? 0.02 : 0)], pointe: 58, orteils: 54, genou: [0, 0.2, 1] }) });
    s = caler(s, [0, EP[1], EP[2]], ep);
    return { ...s, ...deux({ a: [0.27, 0.012, 0], doigts: norm([-0.15, 0, 1]), paume: neg(Y), coude: [0.8, 0.2, -1], poing: 0 }) };
  };
  const decor: Piece[] = [];
  if (o.murale) decor.push(boite([0, 1.1, 0.29], [1.7, 2.2, 0.05], "mur"));
  else if (o.sangles || o.piedsSangles) void 0;
  else if (o.caissons) decor.push(...caisson([0.3, h, 0.02], [0.28, h, 0.36]), ...caisson([-0.3, h, 0.02], [0.28, h, 0.36]));
  else if (o.poignees) decor.push(...[-1, 1].flatMap((k) => [tube([k * w - 0.07, h, 0], [k * w + 0.07, h, 0], 0.016, "coussin" as const), tube([k * w - 0.07, h, 0], [k * w - 0.07, 0.01, 0], 0.012), tube([k * w + 0.07, h, 0], [k * w + 0.07, 0.01, 0], 0.012)]));
  else if (h > 0.2) decor.push(...caisson([0, h, 0.12], [1, h, 0.42]));
  if (o.pieds && !o.piedsSangles) decor.push(...(o.ballon ? [boule([0, o.pieds - 0.27, -1.28], 0.28, "bleu") as Piece] : caisson([0, o.pieds, o.pike ? -0.9 : -1.3], [0.6, o.pieds, 0.4])));
  if (o.equilibre) decor.push(boite([0, 1.1, -0.3], [1.5, 2.2, 0.05], "mur"));
  if (o.assistee) decor.push(boule([-0.62, 0.1, 0], 0.1, "accent"));
  return assembler(o.pike ? pike : spec, {
    fixe: decor, vue: o.murale ? 80 : 46, haut: 6, erreurs: o.pike || o.equilibre ? ["amplitude", "cambre"] : ["bassin", "coudes", "amplitude", "nuque"],
    ...(o.explosive ? { cycle: true, duree: 2.2 } : {}),
    ...(o.lest ? { charge: CHARGES.lest, mobile: { lest: (kg) => [disque([0, 0, 0], Y, 0.1 + 0.005 * Math.min(25, kg), 0.045)] }, suite: (p) => ({ o: { lest: pose(add(p.pts.thorax!, [0, 0.13, 0.08]), euler([12, 0, 0])) } }) } : {}),
    ...(o.halt ? { mobile: HALT, tenu: TENU2, charge: CHARGES.halteres } : {}),
  }, o.sangles ? sangles(2.3, -0.15) : o.piedsSangles ? sangles(2.3, -1.2, "pieds") : {});
};
export const dips = (o: { banc?: boolean; lest?: boolean; machine?: boolean; pied?: boolean; assise?: boolean; tenue?: boolean; equerre?: boolean; genoux?: "genoux" | "jambes" | "equerre" | "equerreGroupee" } = {}): Mouvement => {
  if (o.banc) return assembler((u) => {
    let s = debout({ r: [lerp(-4, 2, u), 0, 0], ...jambes({ a: [0.12, 0.05, 0.74], pointe: -58, genou: [0, 1, 0.2] }) });
    s = caler(s, [0, EP[1], EP[2]], [0, ASSISE + lerp(0.585, 0.29, u), 0.03]);
    return { ...s, ...deux({ a: [0.25, ASSISE + 0.012, -0.05], doigts: [0.1, -0.12, 1], paume: neg(Y), coude: [0.15, 0.2, -1], poing: 0.25 }) };
  }, { fixe: [boite([0, ASSISE - 0.035, -0.19], [1.15, 0.07, 0.3], "coussin"), ...[-0.42, 0.42].map((x) => tube([x, 0.02, -0.19], [x, 0.38, -0.19], 0.028))], vue: 58, erreurs: ["epaules", "amplitude"] });
  if (o.assise) return assembler((u) => {
    const s = debout({ bassin: [0, 0.6, 0], r: [8, 0, 0], ...pieds(0.16, 0.42, 8) });
    const m = milieuEpaules(s);
    return { ...s, ...deux({ a: lerpV([0.29, m[1] - 0.24, 0.12], [0.27, m[1] - 0.585, 0.1], u), pouce: Zv, coude: [0.35, 0.3, -1] }) };
  }, outil("machine", { defaut: 45 }), { fixe: siegeDossier(0.48, -2), vue: 50, erreurs: ["epaules", "amplitude"], suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["prise" + c]!, add(p.pts["prise" + c]!, [c === "G" ? 0.1 : -0.1, 0, -0.1]), [c === "G" ? 0.4 : -0.4, 1.05, -0.5] as V], r: 0.02, m: "cadre" as const })) }) });
  const H = 1.16;
  return assembler((u0) => {
    const u = o.tenue || o.genoux ? 0 : u0;
    const g = o.genoux;
    const j: Jambe = g === "genoux" ? { ha: [lerp(4, 98, u0), 3, 0], pli: lerp(16, 104, u0), chev: 28 } : g === "jambes" ? { ha: [lerp(2, 88, u0), 2, 0], pli: 4, chev: 34 } : g === "equerre" ? { ha: [88 + allerRetour(u0) * 2, 2, 0], pli: 3, chev: 36 } : g === "equerreGroupee" ? { ha: [100 + allerRetour(u0) * 2, 2, 0], pli: 108, chev: 30 } : { ha: [lerp(2, 14, u), 3, 0], pli: o.tenue ? 10 : lerp(40, 66, u), chev: 32 };
    // Lesté, c'est la version triceps : le buste reste presque droit.
    let s = debout({ r: [lerp(4, o.lest ? 12 : 24, u), 0, 0], scap: [-6, 0], cou: [-10 * u, 0, 0], dos: [g ? 6 * u0 : 0, 0, 0], ...jambes(j) });
    s = caler(s, [0, EP[1], EP[2]], [0, H + lerp(0.6, 0.3, u), lerp(0.0, 0.13, u)]);
    if (o.pied) s = { ...s, ...jambes({ a: [0.1, 0.36 + CHEVILLE, 0.38], genou: [0, 0.2, 1] }) };
    return { ...s, ...deux({ a: [0.27, H, 0], pouce: Zv, coude: [0.35, 0.3, -1] }) };
  }, {
    fixe: [...barresParalleles(H), ...(o.pied ? caisson([0, 0.36, 0.45], [0.42, 0.36, 0.3]) : [])], vue: 42, erreurs: o.genoux ? ["elan", "epaules"] : ["epaules", "amplitude"],
    ...(o.genoux === "equerre" || o.genoux === "equerreGroupee" || o.tenue ? { cycle: true, duree: 4 } : {}),
    ...(o.lest ? { charge: CHARGES.lest, mobile: { lest: (kg) => [tube([0, 0.32, 0], [0, 0, 0], 0.007, "acier"), ...Array.from({ length: Math.max(1, Math.ceil(kg / 20)) }, (_, i) => disque([0, -0.1, i * 0.034], Zv, 0.1 + Math.min(kg, 20) * 0.004, 0.03))] }, suite: (p) => ({ o: { lest: pose(add(p.pts.bassin!, [0, -0.36, 0.13])) } }) } : {}),
    ...(o.machine ? { charge: CHARGES.pile, mobile: { appui: [boite([0, -0.05, 0], [0.4, 0.07, 0.3], "coussin"), tube([0, -0.08, 0], [0, -0.08, 0.5], 0.03)] }, suite: (p) => ({ o: { appui: pose(add(mul(add(p.pts.genouG!, p.pts.genouD!), 0.5), [0, -0.05, -0.1])) } }) } : {}),
  });
};

// --- Bras --------------------------------------------------------------------------
export interface OCurl { outil?: Outil; prise?: "supination" | "neutre" | "pronation" | "zottman"; assis?: "droit" | "incline"; une?: boolean; alterne?: boolean; croise?: boolean; pupitre?: boolean; machine?: boolean; cable?: "barre" | "corde" | "arriere"; elastique?: boolean; large?: number; drag?: boolean; concentration?: boolean; sac?: boolean; goblet?: boolean; serviette?: boolean }
export const curl = (o: OCurl = {}): Mouvement => {
  const ou = o.outil ?? "halteres";
  const lie = ou === "barre" || ou === "ez" || o.cable === "barre" || o.cable === "corde";
  const pouceDe = (u: number): V => {
    const p = o.prise ?? "supination";
    // La prise neutre garde le pouce vers le haut ; en supination il part vers l'extérieur.
    const neutre: V = [0, Math.sin(u * 2.3) * 0.9, Math.cos(u * 2.3)];
    if (p === "neutre") return neutre;
    if (p === "pronation") return neg(X);
    if (p === "zottman") return norm(add(mul(X, 1), mul(neutre, 0.15)));
    return lie ? X : norm(add(mul(X, lerp(0.75, 1, u)), mul(neutre, lerp(0.6, 0.1, u))));
  };
  const spec = (u: number): Spec => {
    if (o.concentration) {
      const s = debout({ bassin: [0, ASSISE + 0.115, 0], r: [44, 0, 0], dos: [16, 0, 0], ...jambes({ a: [0.34, CHEVILLE, 0.3], cap: 34, genou: [0.7, 0.8, 0.5] }) });
      const coude: V = [0.2, 0.6, 0.3];
      const a = lerp(8, 122, u) * RAD;
      const f: V = [-0.35 * Math.sin(a), -Math.cos(a), 0.35 * Math.sin(a) + 0.0];
      return { ...s, bg: { a: add(coude, mul(norm(f), 0.34)), pouce: [0.8, 0, 0.6], coude: [0.7, -0.4, 0.5] }, bd: { a: [-0.27, 0.6, 0.36], pouce: X, coude: [-1, 0.3, -0.3], poing: 0.3 } };
    }
    if (o.pupitre || o.machine) {
      const s = debout({ bassin: [0, 0.6, -0.06], r: [14, 0, 0], ...pieds(0.24, 0.32, 16) });
      const dir: V = [lie || o.machine ? -0.05 : 0, -0.72, 0.7];
      return { ...s, ...leviers(s, dir, [0, 1, 0.75], lerp(10, 118, u), pouceDe(u), { monde: true }), ...(o.une ? { bd: { a: [-0.2, 0.86, 0.3] as V, pouce: X, coude: [-1, 0, 0] as V, poing: 0.3 } } : {}) };
    }
    const s = o.assis === "incline" ? (() => { const t = allonge(52); return { ...t, ...jambes({ a: [0.2, CHEVILLE, 0.46], cap: 12 }) }; })() : o.assis ? assis(84) : debout({ bassin: [0, DEBOUT - 0.006, 0], ...pieds(0.13, 0, 10) });
    const av = o.cable === "arriere" ? -22 : o.assis === "incline" ? 4 : o.drag ? lerp(0, -48, u) : lerp(2, 9, u);
    const dir: V = [o.large ? (o.large - EP[0]) * 1.4 : lie ? -0.02 : 0.05, -Math.cos(av * RAD), Math.sin(av * RAD)];
    const plan: V = [o.croise ? -0.8 : 0, 0.05, 1];
    const b = leviers(s, dir, plan, o.drag ? lerp(10, 112, u) : lerp(7, 132, u), o.croise ? [0.1, 1, 0.5] : pouceDe(u), { monde: true });
    return o.une || o.croise || o.alterne ? unBras({ ...s, ...b }, o.croise || o.alterne ? levier(s, dir, plan, 7, Zv, { monde: true, droit: true }) : RELACHE) : { ...s, ...b };
  };
  const er: Partial<Mouvement> = { vue: -26, haut: 8, erreurs: o.pupitre || o.machine || o.concentration ? ["amplitude", "epaules"] : ["elan", "epaules", "amplitude"] };
  if (o.cable) return assembler(spec, cables([{ p: [o.cable === "arriere" ? 0.22 : 0, 0.13, o.cable === "arriere" ? -0.75 : 0.62], dir: o.cable === "arriere" ? neg(Zv) : Zv, main: o.cable === "arriere" ? "G" : "GD" }], o.cable === "arriere" ? "poignee" : o.cable, { largeur: 0.3, charge: { defaut: 25 } }), { ...er, vue: o.cable === "arriere" ? 40 : 62 });
  if (o.elastique) return assembler(spec, er, { suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["avantPied" + c]!, p.pts["prise" + c]!], r: 0.009, m: "accent" as const })) }) });
  if (o.sac) return assembler(spec, er, { mobile: { sac: sacADos() }, charge: { ...CHARGES.lest, defaut: 8, max: 25 }, suite: (p) => ({ o: { sac: pose(add(mul(add(p.pts.priseG!, p.pts.priseD!), 0.5), [0, -0.2, 0.02])) } }) });
  if (o.machine) return assembler(spec, outil("machine", { defaut: 25 }), er, { fixe: [...pupitre(0.84, 0.29, 44), boite([0, 0.445, -0.08], [0.36, 0.07, 0.36], "coussin"), tube([0, 0.42, -0.08], [0, 0.03, -0.08], 0.04), tube([0, 0.03, -0.2], [0, 0.03, 0.6], 0.03)], suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["prise" + c]!, [c === "G" ? 0.36 : -0.36, p.pts["prise" + c]![1], p.pts["prise" + c]![2]] as V, [c === "G" ? 0.36 : -0.36, p.pts.coudeG![1], p.pts.coudeG![2]] as V], r: 0.018, m: "cadre" as const })) }) });
  return assembler(spec, outil(o.une ? "un-haltere" : ou, ou === "barre" ? { defaut: 40 } : ou === "halteres" ? { defaut: 10 } : {}), er, {
    fixe: o.concentration ? banc(0).slice(0, 1).map((p) => (p.t === "boite" ? { ...p, c: [0, 0.415, -0.05] as V, s: [0.9, 0.07, 0.3] as V } : p)).concat([-0.35, 0.35].map((x) => tube([x, 0.02, -0.05], [x, 0.38, -0.05], 0.028)))
      : o.pupitre ? [...pupitre(0.84, 0.29, 44), boite([0, 0.445, -0.08], [0.36, 0.07, 0.36], "coussin"), tube([0, 0.42, -0.08], [0, 0.03, -0.08], 0.04)] : o.assis === "incline" ? banc(52) : o.assis ? siege() : [],
  });
};
export interface OTriceps { type: "poulie" | "nuque" | "kickback"; prise?: "barre" | "corde" | "supination" | "une" | "triangle"; outil?: Outil; assis?: boolean; bas?: boolean; croise?: boolean; elastique?: boolean; machine?: boolean }
export const triceps = (o: OTriceps): Mouvement => {
  const pr = o.prise ?? "barre";
  const er: Partial<Mouvement> = { vue: 48, erreurs: ["elan", "epaules", "amplitude"] };
  if (o.type === "poulie") {
    const spec = (u: number): Spec => {
      const s = o.machine ? assis(84) : debout({ bassin: [0, DEBOUT - 0.02, -0.02], r: [9, 0, 0], ...pieds(0.13, 0, 8) });
      const dir: V = o.croise ? [0.12, -0.96, 0.25] : [pr === "barre" || pr === "supination" ? -0.04 : 0, -1, 0.1];
      const pouce: V = pr === "corde" || pr === "triangle" ? [0, Math.cos(u * 1.3), Math.max(0.05, Math.sin(u * 1.3))] : pr === "supination" ? X : pr === "une" ? [-0.5, 0.6, 0.5] : neg(X);
      const b = leviers(s, dir, o.croise ? [-0.85, 0.1, 0.6] : [pr === "corde" ? lerp(-0.12, 0.1, u) : 0, 0.05, 1], lerp(112, 4, u), pouce, { monde: true });
      return pr === "une" || o.croise ? unBras({ ...s, ...b }, surHanche(s)) : { ...s, ...b };
    };
    return assembler(spec, cables([{ p: o.croise ? [-0.55, 1.9, 0.35] : [pr === "une" ? 0.17 : 0, 2.02, 0.42], dir: o.croise ? norm([-1, 0, 0.5]) : Zv, main: pr === "une" || o.croise ? "G" : "GD" }], pr === "une" || o.croise ? "poignee" : pr === "corde" ? "corde" : pr === "triangle" ? "triangle" : "barre", { largeur: pr === "triangle" ? 0.1 : 0.26, charge: { defaut: 25 }, decor: o.machine ? siege() : [] }), { ...er, vue: 74 });
  }
  if (o.type === "nuque") {
    const cable = pr === "corde" || pr === "barre";
    const spec = (u: number): Spec => {
      const s = cable && !o.outil ? { ...debout({ bassin: [0, 0.9, 0.05], r: [28, 0, 0], jg: { a: [0.12, CHEVILLE, 0.36], cap: 4 }, jd: surPointe(-0.12, -0.3, 34, 4) }) } : o.assis ? assis(84) : debout({ ...pieds(0.14, 0, 10) });
      const dir: V = cable && !o.outil ? [0.0, 0.5, 0.75] : [0.02, 1, 0.12];
      const b = leviers(s, dir, cable && !o.outil ? [0, 1, -0.9] : [0, 0, -1], lerp(o.outil ? 6 : 112, o.outil ? 122 : 6, u), pr === "corde" ? [0, 0.5, -1] : pr === "une" ? [-0.6, 0, -0.6] : pr === "barre" ? neg(X) : [0, 0.3, -1]);
      if (pr === "une") return unBras({ ...s, ...b }, surHanche(s));
      return { ...s, ...b };
    };
    if (o.outil === "un-haltere" && pr !== "une") return assembler((u) => {
      const s = o.assis ? assis(84) : debout();
      const b = leviers(s, [-0.1, 1, 0.14], [-0.1, 0, -1], lerp(6, 116, u), [-0.5, 0, -1], { poing: 0.5 });
      return { ...s, ...b };
    }, { fixe: o.assis ? siege(ASSISE, 0, 0.42) : [], mobile: { hg: haltere }, charge: { ...CHARGES.halteres, defaut: 16 }, suite: (p) => ({ o: { hg: pose(add(mul(add(p.pts.priseG!, p.pts.priseD!), 0.5), mul(norm(add(p.pts.mainDirG!, p.pts.mainDirD!)), 0.05)), qRotVers(norm(add(p.pts.mainDirG!, p.pts.mainDirD!)))) } }) }, er);
    if (o.outil) return assembler(spec, outil(pr === "une" ? "un-haltere" : o.outil, { defaut: 8 }), er, { fixe: o.assis ? siege(ASSISE, 0, 0.42) : [] });
    if (o.elastique) return assembler(spec, er);
    return assembler(spec, cables([{ p: o.bas ? [0, 0.13, -0.55] : [0, 1.75, -0.85], dir: neg(Zv), main: "GD" }], pr === "corde" ? "corde" : "barre", { largeur: 0.24, charge: { defaut: 20 } }), { ...er, vue: 62 });
  }
  // Kickback debout, buste penché
  const spec = (u: number): Spec => {
    const s = penche(58, 0.14, 0.2);
    const b = leviers(s, [0.03, -1, 0.02], Zv, lerp(92, 4, u), [0, 0.1, 1]);
    return pr === "une" || o.elastique === undefined && o.outil === undefined ? unBras({ ...s, ...b }, { a: surThorax(s, [-0.18, 0.84, 0.18]), pouce: X, coude: [-1, 0.2, 0], poing: 0.3 }) : { ...s, ...b };
  };
  if (o.elastique) return assembler(spec, { ...er, vue: 62 }, { suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["avantPied" + c]!, p.pts["prise" + c]!], r: 0.009, m: "accent" as const })) }) });
  if (!o.outil) return assembler(spec, cables([{ p: [0.2, 0.75, 1.0], dir: Zv, main: "G" }], "poignee", { charge: { defaut: 10 } }), { ...er, vue: 62 });
  return assembler(spec, outil(o.outil, { defaut: 6 }), { ...er, vue: 62 });
};
/** Oriente l'axe X d'un haltère dans une direction donnée. */
const qRotVers = (d: V) => {
  const y = Math.abs(d[1]) > 0.95 ? Zv : Y;
  const ang = Math.acos(Math.max(-1, Math.min(1, d[0])));
  const axe = norm([0, -d[2], d[1]] as V);
  return Math.hypot(...axe) < 0.5 ? qAxe(y, 0) : qAxe(axe, ang);
};
/** Flexion des poignets, avant-bras posés sur les cuisses. */
export const poignets = (o: { dos?: boolean; outil?: Outil; cable?: boolean; rotation?: boolean; rouleau?: boolean } = {}): Mouvement => {
  const ou = o.outil ?? "halteres";
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, ASSISE + 0.115, -0.1], r: [34, 0, 0], dos: [12, 0, 0], ...jambes({ a: [0.17, CHEVILLE, 0.3], cap: 6 }) });
    const poignet: V = [0.17, 0.66, 0.42];
    const a = lerp(-48, 46, u) * RAD;
    const d: V = [0, Math.sin(a), Math.cos(a)];
    // La paume regarde vers le haut (flexion) ou vers le bas (extension).
    const paume: V = o.dos ? [0, -Math.cos(a), Math.sin(a)] : [0, Math.cos(a), -Math.sin(a)];
    if (o.rotation) {
      const t = lerp(-85, 85, u);
      return { ...s, ...deux({ a: add(poignet, [0, 0.02, 0.09]), pouce: rot(Y, Zv, t), coude: [0.2, -0.4, -1] }) };
    }
    return { ...s, ...deux({ a: add(poignet, mul(d, 0.055)), doigts: d, paume, coude: [0.2, -0.4, -1], poing: 0.95 }) };
  };
  const m = outil(ou, { defaut: ou === "barre" ? 20 : 6 });
  // Main « à plat » mais poing fermé : l'objet se place à la prise réelle.
  return assembler(spec, { ...m, tenu: o.rotation ? m.tenu : undefined }, {
    vue: 58, erreurs: ["amplitude"], fixe: [boite([0, ASSISE - 0.035, -0.15], [0.9, 0.07, 0.32], "coussin"), ...[-0.35, 0.35].map((x) => tube([x, 0.02, -0.15], [x, 0.38, -0.15], 0.028))],
    ...(o.rotation ? {} : { suite: (p) => {
      const g = add(p.pts.poignetG!, mul(p.pts.mainDirG!, 0.09)), d = add(p.pts.poignetD!, mul(p.pts.mainDirD!, 0.09));
      const h: V = o.dos ? [0, -0.025, 0] : [0, 0.03, 0];
      const o3: Record<string, Placement> = ou === "barre" ? { barre: pose(add(mul(add(g, d), 0.5), h)) } : { hg: pose(add(g, h)), hd: pose(add(d, h)) };
      return { o: o3 };
    } }),
  });
};

// --- Épaules ---------------------------------------------------------------------
export interface OElevation { sens?: "laterale" | "frontale" | "oiseau" | "lat-front" | "y" | "externe" | "interne" | "scarecrow"; outil?: Outil; assis?: boolean; une?: boolean; penche?: number; cable?: boolean; elastique?: boolean; machine?: boolean; allonge?: boolean; croise?: boolean; genou?: boolean }
export const elevation = (o: OElevation = {}): Mouvement => {
  const sens = o.sens ?? "laterale";
  const ou = o.outil ?? "halteres";
  const spec = (u: number): Spec => {
    let s = o.assis || o.machine ? assis(86) : sens === "oiseau" && !(o.cable && o.croise) ? penche(74, 0.14, 0.28) : debout({ bassin: [0, DEBOUT - 0.005, 0], ...pieds(0.13, 0, 10) });
    if (sens === "oiseau" && o.assis) s = { ...assis(86), r: [66, 0, 0], ...jambes({ a: [0.1, CHEVILLE, 0.34], cap: 4 }) };
    if (o.penche) s = { ...s, bassin: add(s.bassin, [0.12, -0.03, 0]), r: [0, 0, o.penche] };
    let b: Pick<Spec, "bg" | "bd">;
    if (sens === "externe" || sens === "interne") {
      const a = sens === "externe" ? lerp(-52, 52, u) : lerp(52, -52, u);
      b = leviers(s, [0.08, -1, 0], rot(Zv, Y, a), 90, Y);
    } else if (sens === "frontale") {
      const a = lerp(8, 92, u) * RAD;
      b = leviers(s, [ou === "barre" || o.cable ? -0.02 : ou === "disque" ? -0.06 : 0, -Math.cos(a), Math.sin(a)], [0, 1, 0.2], 6, ou === "disque" ? [0, 1, 0.4] : ou === "halteres" || ou === "un-haltere" ? [-0.8, 0.4, 0] : neg(X));
    } else if (sens === "oiseau" && o.cable && o.croise) {
      const a = lerp(-28, 82, u) * RAD;
      b = leviers(s, [Math.sin(a), 0, Math.cos(a)], [0, 0.1, 1], 10, Y);
    } else if (sens === "oiseau") {
      const a = lerp(6, 86, u) * RAD;
      b = leviers(s, [Math.sin(a), 0, Math.cos(a)], [0, -0.2, 1], 16, [0, 1, 0]);
    } else if (sens === "y") b = leviers(s, norm([lerp(0.1, 0.5, u), lerp(-1, 0.85, u), lerp(0.2, 0.25, u) + Math.sin(u * Math.PI) * 0.8]), [0, 0, 1], 6, [0, 0.6, 0.5]);
    else if (sens === "scarecrow") b = leviers(s, [1, -0.05, 0.1], rot([0, 0, 1], X, lerp(0, -88, u)), 90, rot([-1, 0, 0], X, 0));
    else {
      const a = lerp(9, 88, u) * RAD;
      b = leviers(s, [Math.sin(a), -Math.cos(a), 0.12], o.machine ? [0, 0.2, 1] : [0, 0.4, 1], o.machine ? 88 : 14, o.machine ? [0, 1, 0.1] : [0, -0.05, 1]);
    }
    if (o.une) return unBras({ ...s, ...b }, o.penche ? { a: [-0.42, 1.25, 0.12], pouce: Y, coude: [-1, -0.5, 0] } : o.cable ? { a: [-0.16, 1.02, 0.15], pouce: Zv, coude: [-1, 0, -0.3], poing: 0.3 } : surHanche(s));
    return { ...s, ...b };
  };
  const er: Partial<Mouvement> = { vue: sens === "frontale" ? 55 : sens === "oiseau" ? 28 : 0, haut: 4, erreurs: ["elan", "epaules", "amplitude"] };
  if (o.cable) {
    if (sens === "oiseau" && o.croise) return assembler(spec, cables([{ p: [-0.95, 1.5, 0.32], dir: neg(X), main: "G" }, { p: [0.95, 1.5, 0.32], dir: X, main: "D" }], "poignees", { charge: { defaut: 10 } }), er);
    if (sens === "oiseau") return assembler(spec, cables([{ p: [-0.95, 0.13, 0.28], dir: neg(X), main: "G" }], "poignee", { charge: { defaut: 5 } }), er);
    if (sens === "frontale") return assembler(spec, cables([{ p: [0, 0.13, -0.62], dir: neg(Zv), main: o.une ? "G" : "GD" }], o.une ? "poignee" : "barre", { largeur: 0.24, charge: { defaut: 10 } }), er);
    if (sens === "externe") return assembler(spec, cables([{ p: [-0.85, 1.12, 0.28], dir: neg(X), main: "G" }], "poignee", { charge: { defaut: 5 } }), er);
    return assembler(spec, cables([{ p: [-0.75, 0.13, 0.12], dir: neg(X), main: "G" }], "poignee", { charge: { defaut: 5 } }), er);
  }
  if (o.elastique) return assembler(spec, er, { suite: (p) => ({ c: sens === "externe" ? [{ pts: [p.pts.priseG!, p.pts.priseD!], r: 0.009, m: "accent" }] : (["G", "D"] as const).map((c) => ({ pts: [p.pts["avantPied" + c]!, p.pts["prise" + c]!], r: 0.009, m: "accent" as const })) }) });
  if (o.machine) return assembler(spec, outil("machine", { defaut: 20 }), er, { fixe: [...siege(ASSISE, 0, 0.62, 86), tube([0, 0.03, -0.4], [0, 1.35, -0.4], 0.035)], suite: (p) => ({ c: (["G", "D"] as const).flatMap((c) => { const k = c === "G" ? 1 : -1, e = p.pts["coude" + c]!; return [{ pts: [add(e, [k * 0.02, 0.0, 0]), add(e, [k * 0.055, 0, 0.12]), p.pts["prise" + c]!], r: 0.02, m: "coussin" as const }, { pts: [[k * 0.2, 1.05, -0.36] as V, add(e, [k * 0.05, 0, -0.1]), add(e, [k * 0.055, 0, 0.12])], r: 0.018, m: "cadre" as const }]; }) }) });
  if (ou === "aucun") return assembler(spec, er);
  return assembler(spec, outil(o.une ? "un-haltere" : ou, { defaut: ou === "barre" ? 20 : ou === "disque" ? 10 : 8 }), er, { fixe: o.assis ? siege(ASSISE, 0, sens === "oiseau" ? 0 : 0.62) : o.penche ? [tube([-0.42, 0, 0.12], [-0.42, 2.0, 0.12], 0.028)] : [] });
};
/** Sur le côté, au sol ou sur un banc : élévation du bras du dessus. */
export const elevationCouche = (o: { arriere?: boolean } = {}): Mouvement => assembler((u) => {
  const s = debout({ bassin: [0, 0.165, 0], r: [0, 90, 0], ...jambes({ ha: [22, 0, 0], pli: 42, chev: 20 }) });
  // Couché sur le côté droit : le haut du corps vers -X.
  const t: Spec = { ...s, r: [0, 0, -90], dos: [0, 4, 0], cou: [0, 12, 0] };
  const a = lerp(o.arriere ? 4 : 4, 82, u) * RAD;
  const dir: V = o.arriere ? [Math.sin(a), 0, Math.cos(a)] : [Math.sin(a), -Math.cos(a), 0.05];
  return { ...t, bg: levier(t, dir, [0, 0, 1], 10, o.arriere ? Y : Zv), bd: { ep: [112, 10, 0], pli: 118, poing: 0.2 } };
}, outil("un-haltere", { defaut: 5 }), { fixe: tapis(0, 0.7, 1.9), vue: 20, haut: 24, erreurs: ["elan", "amplitude"] });
export const haussement = (o: { outil?: Outil; type?: "barre" | "derriere" | "halteres" | "hexa" | "cable" | "smith" | "elastique" | "kettlebells"; assis?: boolean; maintien?: boolean } = {}): Mouvement => {
  const t = o.type ?? "halteres";
  const spec = (u: number): Spec => {
    const v = o.maintien ? 0 : u;
    const s = { ...(o.assis ? assis(88) : debout({ bassin: [0, DEBOUT - 0.005, 0], ...pieds(0.12, 0, 8) })), scap: [lerp(-4, 34, v), 0] as [number, number] };
    const lat = t === "halteres" || t === "kettlebells" || t === "hexa";
    const z = t === "derriere" ? -0.14 : t === "barre" || t === "smith" || t === "cable" ? 0.13 : 0.02;
    const y = milieuEpaules(s)[1] - 0.605 + v * 0.088;
    return { ...s, ...deux({ a: [lat ? 0.28 : 0.27, y, z], pouce: lat ? Zv : t === "derriere" ? neg(X) : neg(X), coude: [0.5, 0, t === "derriere" ? -1 : -1] }) };
  };
  const er: Partial<Mouvement> = { vue: 30, erreurs: o.maintien ? ["epaules"] : ["nuque", "elan", "amplitude"], ...(o.maintien ? { cycle: true, duree: 4 } : {}) };
  if (t === "cable") return assembler(spec, cables([{ p: [0, 0.13, 0.6], dir: Zv, main: "GD" }], "barre", { largeur: 0.36, charge: { defaut: 45 } }), { ...er, vue: 70 });
  if (t === "elastique") return assembler(spec, er, { suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["avantPied" + c]!, p.pts["prise" + c]!], r: 0.009, m: "accent" as const })) }) });
  return assembler(spec, outil(t === "halteres" ? "halteres" : t === "kettlebells" ? "kettlebells" : "barre", { defaut: t === "halteres" ? 24 : t === "kettlebells" ? 20 : 80 }), er, { fixe: [...(o.assis ? siege(ASSISE, 0, 0) : []), ...(t === "smith" ? rails(0.13) : [])] });
};
/** Tirage menton. */
export const tirageMenton = (o: { outil?: Outil; cable?: "barre" | "corde"; une?: boolean } = {}): Mouvement => {
  const ou = o.outil ?? "barre";
  const lie = ou !== "halteres";
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, DEBOUT - 0.005, 0], ...pieds(0.13, 0, 8), scap: [lerp(0, 10, u), 0] });
    const w = o.cable === "corde" ? 0.05 : lie ? 0.19 : 0.21;
    const b = deux({ a: lerpV([w, 0.815, 0.13], [w + 0.01, 1.33, 0.15], u), pouce: o.cable === "corde" ? [-0.4, 0.2, 0.8] : neg(X), coude: [1, 0.6, 0.05] });
    return o.une ? unBras({ ...s, ...b }, RELACHE) : { ...s, ...b };
  };
  const er: Partial<Mouvement> = { vue: 32, erreurs: ["elan", "epaules"] };
  if (o.cable) return assembler(spec, cables([{ p: [0, 0.13, 0.5], dir: Zv, main: "GD" }], o.cable, { largeur: 0.26, charge: { defaut: 25 } }), { ...er, vue: 70 });
  return assembler(spec, outil(o.une ? "un-haltere" : ou, { defaut: ou === "halteres" ? 12 : 30 }), er);
};
/** Tirage vers le visage, debout. */
export const visage = (o: { prise?: "corde" | "barre"; elastique?: boolean; genou?: boolean; machine?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const s = o.genou ? debout({ bassin: [0, 0.545, 0], jg: { a: [0.12, CHEVILLE, 0.42], cap: 4 }, jd: { ...surPointe(-0.1, -0.42, 62, 2), genou: [0, -0.3, 1] } }) : debout({ bassin: [0, DEBOUT - 0.03, 0], r: [-4, 0, 0], jg: { a: [0.12, CHEVILLE, 0.16], cap: 6 }, jd: { a: [-0.12, CHEVILLE, -0.18], cap: 12 } });
    const m = milieuEpaules(s);
    const w = o.prise === "barre" ? 0.22 : 0.05;
    return { ...s, scap: [0, lerp(12, -12, u)], ...deux({ a: lerpV([w, m[1] + 0.14, m[2] + 0.57], [o.prise === "barre" ? 0.24 : 0.24, m[1] + 0.19, m[2] + 0.1], u), pouce: o.prise === "barre" ? neg(X) : norm([-0.4, 0.4 + u, -0.4 * u]), coude: [1, 0.25, -0.6] }) };
  };
  const er: Partial<Mouvement> = { vue: 52, erreurs: ["elan", "epaules", "cambre"] };
  if (o.elastique) return assembler(spec, { fixe: [tube([0, 0, 1.3], [0, 2.2, 1.3], 0.03)], suite: (p) => ({ c: [{ pts: [p.pts.priseG!, [0, 1.75, 1.3], p.pts.priseD!], r: 0.009, m: "accent" }] }) }, er);
  return assembler(spec, cables([{ p: [0, 1.75, 1.05], dir: Zv, main: "GD" }], o.prise ?? "corde", { largeur: 0.3, charge: { defaut: 20 } }), er);
};
/** Écartés et tirages debout entre deux poulies. */
export const poulies = (sens: "milieu" | "haut-bas" | "bas-haut" | "presse" | "presse-une" | "fly-une"): Mouvement => {
  const y = sens === "haut-bas" ? 2.0 : sens === "bas-haut" ? 0.2 : 1.35;
  const une = sens === "presse-une" || sens === "fly-une";
  const spec = (u: number): Spec => {
    const s = debout({ r: [9, 0, 0], ...(sens.startsWith("presse") ? { bassin: [0, 0.84, -0.01] as V, jg: { a: [0.12, CHEVILLE, 0.36] as V, cap: 4 }, jd: surPointe(-0.12, -0.6, 34, 6) } : { bassin: [0, 0.925, 0.02] as V, jg: { a: [0.12, CHEVILLE, 0.24] as V, cap: 4 }, jd: surPointe(-0.12, -0.24, 26, 4) }) });
    let b;
    if (sens.startsWith("presse")) {
      const m = milieuEpaules(s);
      b = deux({ a: lerpV([0.33, m[1] - 0.08, m[2] + 0.1], [0.16, m[1] - 0.02, m[2] + 0.59], u), pouce: neg(X), coude: [1, -0.4, -0.6] });
    } else {
      const a = lerp(78, -8, u);
      const pente = sens === "haut-bas" ? lerp(0.12, -0.55, u) : sens === "bas-haut" ? lerp(-0.62, 0.22, u) : -0.05;
      const dir = rot([0, 0, 1], Y, a);
      b = leviers(s, norm([dir[0], pente, dir[2]]), rot([0, 0, 1], Y, a - 90), lerp(22, 14, u), Y, { monde: true });
    }
    return une ? unBras({ ...s, ...b }, surHanche(s)) : { ...s, ...b };
  };
  // Presse : les deux tours sont derrière, côte à côte ; écartés : elles se font face.
  const dos = sens.startsWith("presse");
  const t = dos
    ? [{ p: [0.42, y, -0.75] as V, dir: neg(Zv), main: "G" as const }, { p: [-0.42, y, -0.75] as V, dir: neg(Zv), main: "D" as const }]
    : [{ p: [1.25, y, -0.2] as V, dir: X, main: "G" as const }, { p: [-1.25, y, -0.2] as V, dir: neg(X), main: "D" as const }];
  return assembler(spec, cables(une ? t.slice(0, 1) : t, une ? "poignee" : "poignees", { charge: { defaut: 15 } }), { vue: dos ? 60 : 24, haut: 5, erreurs: ["elan", "epaules", "amplitude"] });
};
export const pecDeck = (o: { inverse?: boolean; une?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, 0.6, 0], r: [o.inverse ? 3 : -7, 0, 0], ...pieds(0.22, 0.38, 14) });
    const a = o.inverse ? lerp(6, 86, u) : lerp(80, 4, u);
    const dir = rot([0, 0, 1], Y, a);
    const b = leviers(s, norm([dir[0], -0.12, dir[2]]), rot([0, 0, 1], Y, a - 90), 14, Y, { monde: true });
    return o.une ? unBras({ ...s, ...b }, { a: [-0.2, 0.85, 0.32], pouce: Y, coude: [-1, 0, 0], poing: 0.4 }) : { ...s, ...b };
  };
  return assembler(spec, outil("machine", { defaut: 35 }), {
    vue: o.inverse ? 152 : 26, haut: 16, erreurs: ["epaules", "amplitude"],
    fixe: [...(o.inverse ? [boite([0, 0.445, 0], [0.38, 0.07, 0.38], "coussin") as Piece, boite([0, 0.98, 0.19], [0.24, 0.5, 0.07], "coussin") as Piece, tube([0, 0.42, 0], [0, 0.03, 0], 0.04), tube([0, 0.98, 0.22], [0, 1.0, 0.45], 0.03), tube([0, 0.03, -0.2], [0, 0.03, 0.55], 0.035), tube([0, 0.03, 0.45], [0, 1.95, 0.45], 0.035)] : [...siegeDossier(0.48, -7), tube([0, 0.03, -0.45], [0, 1.95, -0.45], 0.035)]), tube([0, 1.92, o.inverse ? 0.45 : -0.45], [0, 1.92, 0], 0.03)],
    suite: (p) => ({ c: (["G", "D"] as const).map((c) => { const k = c === "G" ? 1 : -1, h = p.pts["prise" + c]!; return { pts: [add(h, [0, -0.06, 0]), add(h, [0, 0.72, 0]), [k * 0.1, 1.92, 0] as V], r: 0.018, m: "cadre" as const }; }) }),
  });
};
/** Bras tendus, de haut en bas face à la poulie. */
export const pullOverPoulie = (o: { corde?: boolean; machine?: boolean; elastique?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const s = o.machine ? debout({ bassin: [0, 0.6, 0], r: [-8, 0, 0], ...pieds(0.2, 0.42, 10) }) : debout({ bassin: [0, 0.93, -0.12], r: [lerp(26, 16, u), 0, 0], ...pieds(0.14, 0, 8) });
    const a = lerp(o.machine ? 158 : 122, o.machine ? 28 : 14, u) * RAD;
    return { ...s, ...leviers(s, [o.corde ? -0.06 : 0.02, -Math.cos(a), Math.sin(a)], [0, 1, 0.3], 10, o.corde ? [0, 0.7, 0.5] : neg(X), { monde: true }) };
  };
  if (o.machine) return assembler(spec, { mobile: { prise: barreCable(0.28) }, tenu: { prise: "GD" }, charge: { ...CHARGES.pile, defaut: 35 } }, { fixe: siegeDossier(0.48, -8), vue: 60, erreurs: ["cambre", "amplitude"], suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [add(p.pts["prise" + c]!, [c === "G" ? 0.12 : -0.12, 0, 0]), [c === "G" ? 0.38 : -0.38, 1.05, -0.05] as V], r: 0.02, m: "cadre" as const })) }) });
  if (o.elastique) return assembler(spec, { fixe: [tube([0, 0, 0.85], [0, 2.2, 0.85], 0.03)], suite: (p) => ({ c: [{ pts: [p.pts.priseG!, [0, 2.05, 0.85], p.pts.priseD!], r: 0.009, m: "accent" }] }), vue: 60, erreurs: ["elan", "cambre", "amplitude"] });
  return assembler(spec, cables([{ p: [0, 2.05, 0.75], dir: Zv, main: "GD" }], o.corde ? "corde" : "barre", { largeur: 0.32, charge: { defaut: 25 } }), { vue: 60, erreurs: ["elan", "cambre", "amplitude"] });
};
/** Tirage debout à un bras ou à deux, poulie basse, haute ou élastique. */
export const tirageDebout = (o: { une?: boolean; haut?: boolean; supination?: boolean; elastique?: boolean; barre?: boolean; arriere?: boolean; penche?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, 0.9, -0.05], r: [o.penche ? 38 : 8, 0, 0], jg: { a: [0.13, CHEVILLE, o.une ? -0.2 : 0], cap: 8 }, jd: { a: [-0.13, CHEVILLE, o.une ? 0.2 : 0], cap: 8 }, scap: [0, lerp(14, -12, u)], dos: [0, 0, o.une ? lerp(-12, 10, u) : 0] });
    const m = milieuEpaules(s);
    const w = o.barre ? 0.25 : 0.19;
    const b = deux({ a: lerpV([w, m[1] + (o.haut ? 0.2 : -0.16), m[2] + 0.56], [w + 0.04, m[1] + (o.arriere ? -0.02 : -0.27), 0.16 + (o.penche ? 0.1 : 0)], u), pouce: o.barre ? neg(X) : o.supination ? [0.9, 0.4 * (1 - u), 0] : Y, coude: [o.arriere ? 1.3 : 0.2, o.arriere ? 0.2 : -0.5, -1] });
    return o.une ? unBras({ ...s, ...b }, { a: [-0.17, 0.98, 0.17], pouce: Zv, coude: [-1, 0, -0.3], poing: 0.3 }) : { ...s, ...b };
  };
  const er: Partial<Mouvement> = { vue: 56, erreurs: ["elan", "dos-rond", "epaules", "amplitude"] };
  if (o.elastique) return assembler(spec, { fixe: [tube([0, 0, 1.25], [0, 2.1, 1.25], 0.03)], suite: (p) => ({ c: [{ pts: [p.pts.priseG!, [0, 1.15, 1.25], p.pts.priseD!], r: 0.009, m: "accent" }] }) }, er);
  return assembler(spec, cables([{ p: [o.une ? 0.18 : 0, o.haut ? 1.9 : 0.75, 1.15], dir: Zv, main: o.une ? "G" : "GD" }], o.une ? "poignee" : "barre", { largeur: 0.34, charge: { defaut: 25 } }), er);
};
