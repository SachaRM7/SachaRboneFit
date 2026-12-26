import {
  banc, barre, barreCable, barreHexa as hexa, boite, boule, caisson, disque, disqueSeul, haltere, kettlebell, portique, pose, siege, tapis, tube, type Piece,
} from "../accessoires";
import { add, euler, lerp, lerpV, mul, norm, qRot, RAD, sub, type V } from "../maths";
import type { Mouvement } from "../mouvement";
import {
  allerRetour, ASSISE, assembler, cables, caler, CHARGES, debout, DEBOUT, deux, enMiroir, EP, equilibrer, etapes, HALT, jambes, levier, leviers,
  milieuEpaules, neg, onde, pieds, PORTS, RELACHE, sangles, surHanche, surPointe, TENU2, X, Y, Zv, type NomPort, type Port,
} from "../gestes";
import { CHEVILLE, dirThorax, surBassin, surThorax, type Bras, type Jambe, type Pose, type Spec } from "../squelette";
import { planche } from "./haut";

const SOL = 0.118;
/** Sur le dos, tête vers -Z. */
const dos = (o: Partial<Spec> = {}): Spec => debout({
  bassin: [0, SOL, 0], r: [-90, 0, 0], ...jambes({ a: [0.12, CHEVILLE, 0.42], cap: 4, genou: [0.05, 1, 0.1] }), bg: { ep: [6, 24, 0], pli: 8, pro: -60, poing: 0.1 }, bd: { ep: [6, 24, 0], pli: 8, pro: -60, poing: 0.1 }, ...o,
});
const ventre = (o: Partial<Spec> = {}): Spec => debout({ bassin: [0, SOL, 0], r: [90, 0, 0], cou: [-20, 0, 0], ...jambes({ ha: [0, 5, 0], pli: 2, chev: 62 }), ...o });
const paume = (x: number, z: number, y = 0.012): Bras => ({ a: [x, y, z], doigts: [0.05, 0, 1], paume: neg(Y), coude: [0.5, 0.2, -1], poing: 0 });

// --- Gainage -------------------------------------------------------------------------
export interface OGainage { mains?: boolean; genoux?: boolean; pieds?: number; bascule?: boolean; balance?: boolean; grimpeur?: boolean; sangles?: "pieds" | "mains"; toucher?: boolean; rowing?: "halteres" | "kettlebells"; ramener?: boolean; pike?: boolean; croise?: boolean; abduction?: boolean }
/** Planche ventrale et tout ce qui se fait dans cette position. */
export const gainage = (o: OGainage = {}): Mouvement => {
  const dyn = o.balance || o.grimpeur || o.rowing || o.ramener || o.pike || o.bascule;
  const h = o.rowing ? 0.13 : 0;
  const spec = (u: number): Spec => {
    const souffle = dyn ? 0 : 0.006 * onde(u);
    const av = o.balance ? 0.09 * onde(u) : 0;
    const v = o.ramener || o.pike ? u : 0;
    const s = planche({ mains: [0, h, 0], ep: o.mains || o.rowing || o.grimpeur || o.ramener || o.pike ? 0.585 + souffle : 0.31 + souffle, pieds: o.pieds, genoux: o.genoux, avance: av }, (t) => {
      if (o.mains || o.grimpeur || o.ramener || o.pike) return deux(paume(0.2, 0.0));
      if (o.rowing) {
        const g: Bras = { a: [0.2, h, 0], pouce: Zv, coude: [0.4, 0.2, -1] };
        const l = Math.max(0, onde(u)), r = Math.max(0, -onde(u));
        const tirer = (k: number, w: number): V => [k * (0.2 + 0.06 * w), h + 0.4 * w, -0.16 * w];
        return { bg: { ...g, a: tirer(1, l), coude: [0.4, 1, -1] }, bd: { ...enMiroir(g), a: tirer(-1, r), coude: [-0.4, 1, -1] } };
      }
      const e = surThorax(t, EP);
      return deux({ a: [0.12, 0.035, e[2] + 0.31 - av], pouce: Y, coude: [0.1, -1, -0.6] });
    });
    if (o.rowing) { s.jg = { ...s.jg, a: add(s.jg.a!, [0.14, 0, 0]) }; s.jd = { ...s.jd, a: add(s.jd.a!, [-0.14, 0, 0]) }; }
    if (o.grimpeur) {
      const a = (1 + onde(u)) / 2;
      const av1 = (j: Jambe, k: number): Jambe => ({ ...j, a: add(j.a!, [k > 0.02 && o.croise ? -0.12 * k * Math.sign(j.a![0]) : 0, 0.09 * Math.sin(Math.PI * k), 0.72 * k]), genou: [0, -0.3, 1], orteils: 60 });
      s.jg = av1(s.jg, a);
      s.jd = av1(s.jd, 1 - a);
    }
    if (o.ramener || o.pike) {
      const base = o.pieds ?? 0;
      const t = caler({ ...s, bassin: s.bassin, r: [lerp(s.r[0], o.pike ? 142 : 96, v), 0, 0], dos: [lerp(0, o.pike ? 10 : 34, v), 0, 0] }, [0, EP[1], EP[2]], [0, 0.585, lerp(0, -0.04, v)]);
      const pied: V = lerpV(s.jg.a!, [0.09, 0.16 + base + (o.ramener ? 0.1 : 0.06), o.pike ? -0.9 : -0.62], v);
      return { ...t, ...jambes({ a: pied, pointe: lerp(70, o.pike ? 62 : 74, v), orteils: 40, genou: o.pike ? [0, 0.1, 1] : [0, -1, 1] }), ...deux(paume(0.2, 0)) };
    }
    if (o.abduction) s.jd = { ...s.jd, a: add(s.jd.a!, [-0.2 * allerRetour(u), 0.1 * allerRetour(u), 0]) };
    return s;
  };
  return assembler(spec, {
    vue: 62, haut: 12, erreurs: ["bassin", "nuque", "epaules"], ...(o.ramener || o.pike ? {} : { cycle: true, duree: o.grimpeur ? 0.9 : o.balance ? 2.4 : o.rowing ? 3 : 4 }),
    fixe: o.pieds && o.sangles !== "pieds" ? caisson([0, o.pieds, -1.32], [0.6, o.pieds, 0.36]) : o.rowing ? [] : tapis(-0.5),
    ...(o.rowing === "halteres" ? { mobile: HALT, tenu: TENU2, charge: { ...CHARGES.halteres, defaut: 10 } } : o.rowing ? { mobile: { hg: kettlebell, hd: kettlebell }, tenu: { hg: "KG", hd: "KD" }, charge: CHARGES.kettlebell } : {}),
  }, o.sangles === "pieds" ? sangles(2.3, -1.2, "pieds") : {});
};
/** Passer des avant-bras aux mains. */
export const plancheMontante = (): Mouvement => assembler((u) => {
  const h = (d: number) => etapes([[0, 0], [d, 0], [d + 0.2, 1], [d + 0.5, 1], [Math.min(1, d + 0.7), 0], [1, 0]], u);
  const l = h(0.02), r = h(0.18);
  const s = planche({ mains: [0, 0, 0], ep: lerp(0.31, 0.585, (l + r) / 2) }, (t) => {
    const e = surThorax(t, EP);
    const b = (k: 1 | -1, v: number): Bras => ({ a: lerpV([k * 0.14, 0.035, e[2] + 0.31], [k * 0.2, 0.03, 0], v), pouce: Y, coude: [k * 0.4, -0.6, -1] });
    return { bg: b(1, l), bd: b(-1, r) };
  });
  return { ...s, dos: [0, 6 * (l - r), 0] };
}, { cycle: true, duree: 3.4, fixe: tapis(-0.5), vue: 58, erreurs: ["bassin", "epaules"] });
export const gainageLateral = (o: { main?: boolean; elevation?: boolean; hanche?: boolean; genoux?: boolean; copenhague?: boolean; sangles?: boolean } = {}): Mouvement => {
  const cyc = !o.elevation && !o.hanche;
  return assembler((u) => {
    const b = o.hanche ? lerp(0.14, 0, u) : 0.004 * onde(u);
    const hEp = o.main ? 0.585 : 0.31;
    // Sur le côté droit : la tête part vers -X, le visage regarde +Z.
    const L = 1.33;
    const pied = o.copenhague ? 0.5 : o.sangles ? 0.28 : 0.07;
    const a = Math.asin((hEp + 0.18 - pied - 0.09) / L) / RAD;
    let s = debout({ r: [0, 0, a - 90], dos: [0, b * 90, 0] });
    s = caler(s, [-EP[0], EP[1], EP[2]], [0, hEp, 0]);
    s.bassin = add(s.bassin, [0, -b, 0]);
    const hx = 0;
    const jamb: Jambe = { ha: [0, 0, 0], pli: 2, chev: 4 };
    s = { ...s, jg: jamb, jd: jamb };
    if (o.copenhague) s = { ...s, jd: { ha: [34, 0, 0], pli: 50, chev: 10 } };
    s = { ...s, bd: o.main ? { a: [hx, 0.012, 0], doigts: [-1, 0, 0.3], paume: neg(Y), coude: [0, 0, -1], poing: 0 } : { a: [hx, 0.035, 0.3], pouce: Y, coude: [0, -1, -0.3] } };
    s.bg = o.elevation ? levier(s, norm([Math.sin(lerp(6, 92, u) * RAD), -Math.cos(lerp(6, 92, u) * RAD), 0.1]), [0, 0, 1], 8, Zv) : { a: surBassin(s, [0.17, 1.02, 0.03]), pouce: dirThorax(s, neg(Zv)), coude: [0, 1, 0.3], poing: 0.4 };
    return s;
  }, {
    ...(cyc ? { cycle: true, duree: 4 } : {}), vue: 14, haut: 14, erreurs: ["bassin", "epaules"], fixe: [...tapis(0, 0.7, 2).map((p) => (p.t === "boite" ? { ...p, s: [2.1, 0.008, 0.7] as V, c: [0.6, 0.004, 0] as V } : p)), ...(o.copenhague ? [boite([1.32, 0.44, 0], [0.34, 0.07, 0.5], "coussin") as Piece, tube([1.32, 0.4, -0.18], [1.32, 0.02, -0.18], 0.026), tube([1.32, 0.4, 0.18], [1.32, 0.02, 0.18], 0.026)] : [])],
    ...(o.elevation ? { mobile: { hg: haltere }, tenu: { hg: "G" as const }, charge: { ...CHARGES.halteres, defaut: 5 } } : {}),
  }, o.sangles ? sangles(2.3, 0, "pieds") : {});
};
export const quadrupedie = (t: "oiseau-chien" | "chat" | "fire" | "donkey" | "rotation" | "ours" | "recul" | "aiguille"): Mouvement => {
  const cyc = t === "oiseau-chien" || t === "ours" || t === "chat" || t === "recul";
  return assembler((u0) => {
    const u = cyc ? allerRetour(u0) : u0;
    const recul = t === "recul" ? 0.26 * u : 0;
    const y = t === "ours" ? 0.52 : 0.55 - recul * 0.35;
    let s = debout({ bassin: [0, y, -0.42 - recul], r: [t === "recul" ? lerp(88, 80, u) : 88, 0, 0], cou: [-10, 0, 0], ...jambes({ a: [0.12, t === "ours" ? 0.16 : 0.12, t === "ours" ? -0.62 : -0.8], pointe: t === "ours" ? 66 : 76, orteils: 50, genou: [0, -1, 0.4] }) });
    if (t === "chat") s = { ...s, bassin: add(s.bassin, [0, 0, 0]), r: [lerp(76, 102, u), 0, 0], dos: [lerp(-30, 46, u), 0, 0], cou: [lerp(-34, 34, u), 0, 0] };
    // Le buste s'oriente pour garder les épaules à longueur de bras du sol.
    if (t === "chat") {
      let bas = 40, haut = 130;
      for (let i = 0; i < 18; i++) {
        const x = (bas + haut) / 2;
        if (milieuEpaules({ ...s, r: [x, 0, 0] })[1] > 0.585) bas = x;
        else haut = x;
      }
      s = { ...s, r: [bas, 0, 0] };
    }
    const m = milieuEpaules(s);
    s = { ...s, ...deux(paume(0.19, m[2] + 0.02)) };
    if (t === "oiseau-chien") {
      const g = Math.max(0, onde(u0)), d = Math.max(0, -onde(u0));
      const bras = (k: 1 | -1, v: number, b: Bras): Bras => (v > 0.001 ? { a: lerpV(b.a!, add(surThorax(s, [k * 0.2, 1.46, 0]), [0, 0.02, 0.58]), v), doigts: [0, 0, 1], paume: norm(lerpV(neg(Y), [-k, -0.2, 0], v)), coude: [k * 0.5, 0, -1], poing: 0 } : b);
      const jambe = (j: Jambe, v: number): Jambe => (v > 0.001 ? { ...j, a: lerpV(j.a!, [j.a![0], 0.58, -1.265], v), pointe: lerp(76, 88, v), orteils: 0, genou: [0, -1, 0.3 * (1 - v)] } : j);
      return { ...s, bg: bras(1, g, s.bg), bd: bras(-1, d, s.bd), jd: jambe(s.jd, g), jg: jambe(s.jg, d) };
    }
    if (t === "fire") return { ...s, jg: { ha: [88, lerp(2, 62, u), 0], pli: 90, chev: 10 } };
    if (t === "donkey") return { ...s, jg: { ha: [lerp(86, -4, u), 2, 0], pli: 90, chev: -5 } };
    if (t === "rotation" || t === "aiguille") {
      const tw = t === "rotation" ? lerp(-32, 62, u) : lerp(14, -38, u);
      const r: Spec = { ...s, dos: [0, 0, tw] };
      return { ...r, bg: t === "rotation" ? { ep: [80, 92, 0], pli: 138, poing: 0.1 } : { a: lerpV([0.4, 0.55, m[2] + 0.1], [-0.42, 0.06, m[2] + 0.02], u), doigts: norm(lerpV([0.4, 1, 0], [-1, 0, 0], u)), paume: norm(lerpV([0, 0, 1], [0, 1, 0], u)), coude: [1, 0.4, -0.4], poing: 0 } };
    }
    if (t === "ours") {
      const k = onde(u0) * 0.14, l = Math.max(0, Math.cos(u0 * 2 * Math.PI)) * 0.07, l2 = Math.max(0, -Math.cos(u0 * 2 * Math.PI)) * 0.07;
      const av = (b: Bras, d: number, h: number): Bras => ({ ...b, a: add(b.a!, [0, h, d]) });
      return { ...s, bg: av(s.bg, k, l), bd: av(s.bd, -k, l2), jd: { ...s.jd, a: add(s.jd.a!, [0, l, k]) }, jg: { ...s.jg, a: add(s.jg.a!, [0, l2, -k]) } };
    }
    return s;
  }, { ...(cyc ? { cycle: true, duree: t === "ours" ? 1.4 : 4 } : {}), fixe: tapis(-0.3), vue: t === "fire" ? 150 : 62, erreurs: t === "chat" ? [] : ["cambre", "epaules"] });
};
export const auVentre = (t: "superman" | "press-up" | "yt" | "w" | "extension-buste", o: { halt?: boolean } = {}): Mouvement => assembler((u) => {
  const l = t === "press-up" ? 0 : 1;
  const s0 = ventre({ r: [lerp(90, t === "press-up" ? 74 : 86, u), 0, 0], dos: [lerp(0, t === "press-up" ? -58 : -32, u), 0, 0], cou: [lerp(-10, -14, u), 0, 0], ...jambes({ ha: [t === "superman" ? lerp(0, -20, u) : t === "press-up" ? lerp(0, -17, u) : lerp(0, -4, u), 6, 0], pli: 2, chev: 62 }) });
  const s = { ...s0, bassin: [0, SOL + 0.005, 0] as V };
  if (t === "press-up") return { ...s, ...deux({ a: [0.26, 0.012, 0.36], doigts: Zv, paume: neg(Y), coude: [0.5, 0.3, -1], poing: 0 }) };
  if (t === "yt") {
    const v = etapes([[0, 0], [0.3, 0], [0.7, 1], [1, 1]], u), h = etapes([[0, 0.0], [0.25, 1], [1, 1]], u);
    return { ...s, ...leviers(s, norm([lerp(0.6, 1, v), lerp(0.8, 0.02, v), lerp(0.12, -0.12, h)]), [0, 0, 1], 5, [0, 0.2, -1], { poing: 0.2 }) };
  }
  if (t === "w") return { ...s, ...leviers(s, norm([0.9, -0.45, lerp(0.14, -0.22, u)]), [0, 1, 0], 92, [0, 0.1, -1], { poing: 0.2 }) };
  return { ...s, ...leviers(s, norm([0.2, 1, lerp(0.06, -0.06, u) * l]), [0, 0, 1], 5, o.halt ? neg(X) : [-1, 0, 0], { poing: o.halt ? 1 : 0.1 }) };
}, { fixe: tapis(0.1), vue: 68, erreurs: ["nuque", "amplitude"], ...(o.halt ? { mobile: { hg: haltere }, tenu: { hg: "GD" }, charge: { ...CHARGES.halteres, defaut: 3 } } : {}) });

// --- Abdominaux ------------------------------------------------------------------------
export interface OAbdos { type: "crunch" | "releve" | "v" | "teaser" | "jambes" | "genoux" | "velo" | "russe" | "creux" | "dead-bug" | "inverse" | "battements" | "press"; charge?: "haltere" | "disque" | "tete"; decline?: boolean; banc?: boolean; dragon?: boolean; ballon?: boolean }
export const abdos = (o: OAbdos): Mouvement => {
  const t = o.type;
  const cyc = t === "velo" || t === "russe" || t === "creux" || t === "dead-bug" || t === "battements";
  const deg = o.decline ? -18 : 0;
  const h = o.decline ? 0.5 : o.banc || o.dragon ? ASSISE : 0;
  const spec = (u: number): Spec => {
    const mainTete = (s: Spec): Pick<Spec, "bg" | "bd"> => { return deux({ ep: [112, 34, 0], pli: 142, poing: 0.15 }); };
    let s = dos({ bassin: [0, SOL + h, 0], r: [-90 + deg, 0, 0] });
    if (o.decline) s = { ...s, ...jambes({ a: [0.12, h + 0.02, 0.62], pointe: 10, genou: [0, 1, 0.1] }) };
    switch (t) {
      case "crunch": case "press": {
        s = { ...s, dos: [lerp(0, 46, u), 0, 0], cou: [lerp(0, 10, u), 0, 0], r: [-90 + deg + 3 * u, 0, 0] };
        if (o.charge === "disque" || o.charge === "haltere") return { ...s, ...deux({ a: surThorax(s, [0.12, 1.36, 0.17]), pouce: dirThorax(s, Y), coude: dirThorax(s, [1, -0.6, 0]) }) };
        if (o.charge === "tete") return { ...s, ...deux({ a: surThorax(s, [0.05, 1.72, -0.12]), pouce: dirThorax(s, neg(Zv)), coude: dirThorax(s, [0.7, 0.6, 0.8]), poing: 0.5 }) };
        return { ...s, ...mainTete(s) };
      }
      case "releve": {
        s = { ...s, r: [lerp(-90 + deg, -14, u), 0, 0], dos: [Math.sin(u * Math.PI) * 26 + 10 * u, 0, 0] };
        if (o.charge) return { ...s, ...(o.charge === "tete" ? leviers(s, [0.02, lerp(-0.1, 0.9, u), 0.6], [0, 1, 0.2], 10, neg(X)) : deux({ a: surThorax(s, [0.09, 1.36, 0.17]), pouce: dirThorax(s, Y), coude: dirThorax(s, [1, -0.6, 0]) })) };
        return { ...s, ...mainTete(s) };
      }
      case "v": case "teaser": {
        s = { ...s, r: [lerp(-90, -38, u), 0, 0], dos: [lerp(0, 22, u), 0, 0], ...jambes({ ha: [lerp(0, t === "teaser" ? 92 : 88, u), 2, 0], pli: 3, chev: 46 }) };
        return { ...s, ...leviers(s, [0, lerp(0.99, -0.12, u), lerp(0.05, 1, u)], [-1, 0, 0], 4, [0, 0.5, 1], { poing: 0.1 }) };
      }
      case "jambes": case "inverse": case "genoux": {
        const inv = t === "inverse";
        s = { ...s, r: [-90 + (o.dragon ? 0 : 0) - (inv ? lerp(0, 26, Math.max(0, (u - 0.35) / 0.65)) : 0), 0, 0], ...jambes({ ha: [inv ? lerp(70, 112, u) : lerp(5, 88, u), 2, 0], pli: inv ? lerp(92, 104, u) : t === "genoux" ? lerp(10, 100, u) : 3, chev: 38 }) };
        if (inv) {
          // Le bassin s'enroule, le haut du dos reste au sol.
          s = { ...s, dos: [-90 - s.r[0], 0, 0] };
          s = caler(s, [0, 1.4, -0.1], [0, h + 0.012, -0.42]);
        }
        if (o.dragon) {
          // Corps rigide en appui sur les épaules, mains agrippées derrière la tête.
          s = dos({ r: [-90 - lerp(4, 52, u), 0, 0], ...jambes({ ha: [0, 1, 0], pli: 2, chev: 46 }) });
          s = caler(s, [0, 1.42, -0.1], [0, ASSISE + 0.005, -0.42]);
          return { ...s, ...deux({ a: [0.15, ASSISE - 0.02, -0.76], pouce: [0, -0.2, -1], coude: [0.6, 1, 0] }) };
        }
        return { ...s, ...deux({ ep: [6, 20, 0], pli: 6, pro: 80, poing: 0 }) };
      }
      case "velo": {
        const a = (1 + onde(u)) / 2;
        const j = (v: number): Jambe => ({ ha: [lerp(18, 104, v), 2, 0], pli: lerp(6, 108, v), chev: 34 });
        s = { ...s, dos: [34, 0, lerp(-34, 34, 1 - a)], jg: j(a), jd: j(1 - a) };
        return { ...s, ...mainTete(s) };
      }
      case "battements": {
        const a = onde(u);
        s = { ...s, dos: [14, 0, 0], jg: { ha: [16 + 9 * a, 1, 0], pli: 3, chev: 44 }, jd: { ha: [16 - 9 * a, 1, 0], pli: 3, chev: 44 } };
        return { ...s, ...deux({ ep: [6, 20, 0], pli: 6, pro: 80, poing: 0 }) };
      }
      case "russe": {
        const a = onde(u);
        s = { ...s, r: [-42, 0, 0], dos: [14, 0, 44 * a], ...jambes({ a: [0.12, 0.2, 0.62], pointe: -10, genou: [0.05, 1, 0] }) };
        const c = surThorax(s, [0, 1.16, 0.36]);
        return { ...s, ...deux({ a: [0, 0, 0] }), bg: { a: add(c, qRot(euler([0, 44 * a, 0]), [0.055, 0, 0])), pouce: Y, coude: [1, -0.6, 0], poing: 0.8 }, bd: { a: add(c, qRot(euler([0, 44 * a, 0]), [-0.055, 0, 0])), pouce: Y, coude: [-1, -0.6, 0], poing: 0.8 } };
      }
      case "creux": {
        const k = 4 * onde(u);
        s = { ...s, r: [-90 + 4 + k, 0, 0], dos: [28, 0, 0], ...jambes({ ha: [17, 1, 0], pli: 2, chev: 46 }) };
        return { ...s, ...leviers(s, [0.03, 1, 0.12], [0, 0, 1], 5, neg(X), { poing: 0.1 }) };
      }
      default: {
        // Dead bug : bras et jambe opposés s'allongent.
        const g = Math.max(0, onde(u)), d = Math.max(0, -onde(u));
        const j = (v: number): Jambe => ({ ha: [lerp(90, 14, v), 2, 0], pli: lerp(90, 5, v), chev: 14 });
        s = { ...s, jd: j(g), jg: j(d) };
        const b = (v: number, droit: boolean) => levier(s, [0, lerp(0, 0.97, v), lerp(1, 0.2, v)], [0, 1, 0.1], 5, [0, 1, 0.1], { droit, poing: o.charge ? 1 : 0.1 });
        return { ...s, bg: b(g, false), bd: b(d, true) };
      }
    }
  };
  const halt = o.charge === "haltere" || o.charge === "tete";
  return assembler(spec, {
    vue: t === "russe" ? 38 : 62, haut: 14, erreurs: t === "crunch" || t === "releve" || t === "velo" ? ["nuque", "elan"] : t === "dead-bug" || t === "jambes" || t === "creux" ? ["cambre"] : ["nuque", "amplitude"],
    ...(cyc ? { cycle: true, duree: t === "battements" ? 0.8 : t === "creux" ? 2.4 : 3 } : {}),
    fixe: o.decline ? [boite(qRot(euler([deg, 0, 0]), [0, h - 0.0, -0.32]).map((v, i) => (i === 1 ? h - 0.035 - 0.1 : v)) as V, [0.3, 0.07, 1.25], "coussin", euler([deg, 0, 0])), tube([-0.2, h - 0.02, 0.48], [0.2, h - 0.02, 0.48], 0.05, "coussin"), tube([0, h - 0.08, 0.1], [0, 0.03, 0.2], 0.03), tube([0, 0.2, -0.7], [0, 0.03, -0.7], 0.03), tube([-0.24, 0.03, 0.2], [0.24, 0.03, 0.2], 0.026), tube([-0.24, 0.03, -0.7], [0.24, 0.03, -0.7], 0.026)] : h ? banc(0) : tapis(-0.1),
    ...(t === "dead-bug" && o.charge ? { mobile: HALT, tenu: TENU2, charge: { ...CHARGES.halteres, defaut: 3 } }
      : o.charge === "disque" ? { mobile: { dq: disqueSeul }, tenu: { dq: "GD" as const }, charge: { ...CHARGES.lest, min: 2.5, max: 25 } }
      : halt ? { mobile: { hg: haltere }, tenu: { hg: "GD" as const }, charge: { ...CHARGES.halteres, defaut: 8 } } : {}),
  });
};
export const pontFessier = (o: { une?: boolean; charge?: "barre" | "haltere" | "kettlebell" | "elastique"; banc?: boolean; pieds?: number; grenouille?: boolean; machine?: boolean; smith?: boolean; ballon?: boolean; glisse?: "curl" | "tenue"; beq?: boolean; adduction?: boolean; sangles?: boolean } = {}): Mouvement => {
  const hp = o.pieds ?? (o.ballon ? 0.5 : 0);
  const spec = (u0: number): Spec => {
    const glis = Boolean(o.glisse) || (o.ballon && o.glisse !== undefined);
    const u = glis ? 1 : u0;
    // Au banc, les omoplates pivotent sur le bord ; au sol, elles restent posées.
    const app: V = o.banc ? [0, ASSISE + 0.005, -0.42] : [0, 0.012, -0.42];
    const haut = o.banc ? -91 : -118;
    let s = debout({ r: [lerp(o.banc ? -46 : -92, haut, u), 0, 0], dos: [lerp(o.banc ? 8 : 2, o.banc ? 0 : 6, u), 0, 0], cou: [lerp(o.banc ? 26 : 4, o.banc ? 20 : 26, u), 0, 0] });
    s = caler(s, [0, 1.36, -0.112], app);
    const zp = o.banc ? 0.52 : o.ballon ? 0.4 : hp ? 0.66 : 0.46;
    const ext = glis ? lerp(0, 0.36, 1 - u0) : 0;
    s = { ...s, ...jambes(o.grenouille ? { a: [0.06, 0.08, zp - 0.02], pointe: 0, cap: 60, genou: [1, 0.5, 0.2] } : { a: [o.ballon || o.sangles ? 0.09 : o.banc ? 0.2 : 0.16, CHEVILLE + hp - (glis ? 0 : 0), zp + ext], pointe: glis || o.ballon ? -30 : 0, cap: 8, genou: [0.25, 1, 0.25] }) };
    if (glis && !o.ballon && !o.sangles) s.r = [lerp(haut, -100, 1 - u0), 0, 0];
    if (glis) s = caler(s, [0, 1.36, -0.112], app);
    if (o.une) s = { ...s, jg: { ...s.jg, a: [0.08, s.jg.a![1], s.jg.a![2]] }, jd: { ha: [o.banc ? lerp(92, 84, u) : lerp(60, 26, u), 1, 0], pli: o.banc ? 96 : 6, chev: 10 } };
    if (o.beq) s = { ...s, jd: { ...s.jd, a: add(s.jd.a!, [0, 0, 0.24]), pointe: -22 } };
    const c = surBassin(s, [0, 0.96, 0.17]);
    if (o.charge === "barre" || o.smith) return { ...s, ...deux({ a: add(c, [0.41, 0, 0]), pouce: neg(X), coude: [0.7, 0, -1] }) };
    if (o.charge && o.charge !== "elastique") return { ...s, ...deux({ a: add(c, [0.13, 0.03, 0]), pouce: neg(X), coude: [1, 0, -0.6], poing: 0.6 }) };
    if (o.banc || o.machine) return { ...s, ...deux(o.banc ? { a: [0.52, ASSISE + 0.03, -0.47], doigts: [1, 0, 0.1], paume: neg(Y), coude: [0, -0.4, 1], poing: 0.1 } : RELACHE) };
    return { ...s, ...deux({ ep: [lerp(6, -24, u), 20, 0], pli: 6, pro: 80, poing: 0 }) };
  };
  return assembler(spec, {
    vue: -37, haut: 11, erreurs: ["cambre", "amplitude"],
    fixe: [
      ...(o.banc ? [boite([0, ASSISE - 0.035, -0.56], [1.2, 0.07, 0.32], "coussin") as Piece, ...[-0.45, 0.45].map((x) => tube([x, 0.02, -0.56], [x, 0.38, -0.56], 0.028))] : tapis(-0.15)),
      ...(o.ballon ? [] : hp ? caisson([0, hp, 0.78], [0.6, hp, 0.36]) : []), ...(o.smith ? [-1, 1].flatMap((k) => [tube([k * 0.72, 0.03, -0.0], [k * 0.72, 1.9, 0], 0.016, "acier"), tube([k * 0.72, 0, -0.7], [k * 0.72, 1.95, -0.7], 0.034), tube([k * 0.72, 0.03, -0.7], [k * 0.72, 0.03, 0.4], 0.03)]) : []),
    ],
    ...(o.charge === "barre" || o.smith ? { mobile: { barre }, charge: { ...CHARGES.barre, defaut: 80 }, suite: (_p: Pose, _u: number, s: Spec) => ({ o: { barre: pose(surBassin(s, [0, 0.96, 0.17])) }, ...(o.glisse ? {} : {}) }) }
      : o.charge === "haltere" ? { mobile: { hg: haltere }, charge: { ...CHARGES.halteres, defaut: 24 }, suite: (_p: Pose, _u: number, s: Spec) => ({ o: { hg: pose(surBassin(s, [0, 0.96, 0.19])) } }) }
      : o.charge === "kettlebell" ? { mobile: { kb: kettlebell }, charge: CHARGES.kettlebell, suite: (_p: Pose, _u: number, s: Spec) => ({ o: { kb: pose(surBassin(s, [0, 1.03, 0.2]), euler([-90, 0, 0])) } }) }
      : o.charge === "elastique" ? { suite: (p: Pose) => ({ c: [{ pts: [add(p.pts.genouG!, [0.06, 0, 0.03]), add(p.pts.genouD!, [-0.06, 0, 0.03])], r: 0.016, m: "accent" as const }] }) } : {}),
    ...(o.machine ? { mobile: { appui: [tube([-0.24, 0, 0], [0.24, 0, 0], 0.06, "coussin"), tube([0.3, 0, 0], [0.3, 0, -0.9], 0.024), tube([-0.3, 0, 0], [-0.3, 0, -0.9], 0.024), tube([-0.3, 0, 0], [0.3, 0, 0], 0.022)] }, charge: { ...CHARGES.disques, defaut: 60 }, suite: (_p: Pose, _u: number, s: Spec) => ({ o: { appui: pose(surBassin(s, [0, 0.95, 0.19])) } }) } : {}),
  }, o.sangles ? sangles(2.3, 0.5, "pieds") : {}, o.ballon ? { mobile: { ballon: [boule([0, 0, 0], 0.25, "bleu")] }, suite: (p) => ({ o: { ballon: pose([0, 0.25, p.pts.chevilleG![2] + 0.02]) } }) } : {});
};
/** À genoux, chevilles bloquées : le corps descend d'un bloc. */
export const nordique = (o: { aide?: boolean } = {}): Mouvement => assembler((u) => {
  const a = lerp(2, o.aide ? 58 : 68, u);
  const g: V = [0.12, 0.06, 0];
  const dir: V = [0, Math.cos(a * RAD), Math.sin(a * RAD)];
  let s = debout({ r: [a, 0, 0], ...jambes({ a: [0.12, 0.11, -0.41], pointe: 72, orteils: 60, genou: [0, -0.2, 1] }) });
  s = { ...s, bassin: add([0, g[1] + 0.03, g[2]], mul(dir, 0.44)) };
  const m = milieuEpaules(s);
  return { ...s, ...(o.aide ? deux({ a: [0.2, Math.max(0.42, m[1] - 0.42), m[2] + 0.3], doigts: [0, 0.6, 0.8], paume: [0, -0.8, 0.6], coude: [0.6, 0, -1], poing: 0 }) : leviers(s, [0.25, -0.75, 0.2], [0, 1, 0.2], 128, [0, 0, -1], { poing: 0.1 })) };
}, { fixe: [...tapis(0.2), tube([-0.32, 0.17, -0.42], [0.32, 0.17, -0.42], 0.05, "coussin"), tube([-0.32, 0.17, -0.42], [-0.32, 0.01, -0.42], 0.022), tube([0.32, 0.17, -0.42], [0.32, 0.01, -0.42], 0.022), ...(o.aide ? caisson([0, 0.36, 1.0], [0.7, 0.36, 0.4]) : [])], vue: 66, erreurs: ["cambre", "amplitude"] });
/** Banc à lombaires à 45°. */
export const lombaires45 = (o: { charge?: "haltere"; une?: boolean; lateral?: boolean; rond?: boolean; machine?: boolean; inverse?: boolean } = {}): Mouvement => {
  if (o.machine) return assembler((u) => {
    const s = debout({ bassin: [0, 0.6, 0], r: [lerp(30, -26, u), 0, 0], dos: [lerp(22, -4, u), 0, 0], ...jambes({ a: [0.16, 0.14, 0.42], pointe: -16, cap: 6 }) });
    return { ...s, ...deux({ a: surThorax(s, [0.09, 1.3, 0.16]), pouce: dirThorax(s, Y), coude: dirThorax(s, [1, -0.6, 0]), poing: 0.4 }) };
  }, { charge: { ...CHARGES.pile, defaut: 45 }, vue: 64, erreurs: ["amplitude", "cambre"], mobile: { appui: [tube([-0.22, 0, 0], [0.22, 0, 0], 0.055, "coussin"), tube([0.28, 0, 0], [-0.28, 0, 0], 0.02)] }, fixe: [boite([0, 0.445, 0], [0.4, 0.07, 0.38], "coussin"), tube([0, 0.42, 0], [0, 0.03, 0], 0.045), boite([0, 0.62, -0.16], [0.34, 0.2, 0.07], "coussin"), boite([0, 0.05, 0.48], [0.5, 0.03, 0.26], "cadre", euler([-16, 0, 0])), tube([0, 0.03, -0.5], [0, 0.03, 0.5], 0.035), boite([0, 0.6, -0.62], [0.34, 1.05, 0.16], "fonte")],
    suite: (_p, _u, s) => { const a = surThorax(s, [0, 1.36, -0.17]); return { o: { appui: pose(a, euler([s.r[0], 0, 0])) }, c: [0.28, -0.28].map((x) => ({ pts: [add(a, [x, 0, 0]), [x, 0.6, -0.02] as V], r: 0.02, m: "cadre" as const })) }; } });
  if (o.inverse) return assembler((u) => {
    const s = debout({ bassin: [0, 1.0, 0.02], r: [88, 180, 0], cou: [-10, 0, 0], ...jambes({ ha: [lerp(82, -6, u), 2, 0], pli: 4, chev: 40 }) });
    return { ...s, bg: { a: [-0.2, 0.8, -0.5], pouce: [0, 0, -1], coude: [-1, 0, 0] }, bd: { a: [0.2, 0.8, -0.5], pouce: [0, 0, -1], coude: [1, 0, 0] } };
  }, { fixe: [boite([0, 0.85, -0.3], [0.5, 0.08, 0.72], "coussin"), ...[-0.28, 0.28].flatMap((x) => [tube([x, 0.82, -0.6], [x, 0.02, -0.75], 0.03), tube([x, 0.82, 0], [x, 0.02, 0.05], 0.03)]), tube([-0.24, 0.8, -0.5], [0.24, 0.8, -0.5], 0.016, "acier")], vue: 72, erreurs: ["elan", "cambre"] });
  const a = 45;
  const spec = (u: number): Spec => {
    const cheville: V = [0.12, 0.2, -0.42];
    const dir: V = [0, Math.sin(a * RAD), Math.cos(a * RAD)];
    const hanche = add([0, cheville[1], cheville[2]], mul(dir, 0.86));
    if (o.lateral) {
      const inc = lerp(-34, 12, u);
      // De profil : le corps est incliné de côté, hanche droite contre le coussin.
      const s = debout({ bassin: [0, 0.8, 0.18], r: [0, -90, 45], dos: [0, inc, 0], jg: { ha: [6, 0, 0], pli: 2, chev: 8 }, jd: { ha: [-6, 0, 0], pli: 2, chev: 8 } });
      return { ...s, bg: { ep: [100, 60, 0], pli: 140, poing: 0.2 }, bd: { ep: [2, 4, 0], pli: 4 } };
    }
    const flex = lerp(96, 0, u);
    let s = debout({ bassin: hanche, r: [90 - a + flex, 0, 0], dos: [o.rond ? lerp(40, 24, u) : lerp(8, 0, u), 0, 0], cou: [-6, 0, 0], ...jambes({ a: cheville, pointe: 38, cap: 4 }) });
    if (o.une) s = { ...s, jd: { ha: [flex - 6, 3, 0], pli: 14, chev: 40 } };
    if (o.charge) return { ...s, ...deux({ a: surThorax(s, [0.07, 1.33, 0.18]), pouce: dirThorax(s, Y), coude: dirThorax(s, [1, -0.6, 0]) }) };
    return { ...s, ...deux({ a: surThorax(s, [-0.1, 1.33, 0.13]), doigts: dirThorax(s, [-0.8, 0.5, 0]), paume: dirThorax(s, neg(Zv)), coude: dirThorax(s, [1, -0.7, 0.4]), poing: 0.1 }) };
  };
  const q = euler([45, 0, 0]);
  return assembler(spec, {
    vue: 66, erreurs: ["cambre", "dos-rond", "amplitude"],
    fixe: [boite(o.lateral ? [0, 0.62, 0.12] : [0, 0.6, 0.18], [0.36, 0.26, 0.08], "coussin", q), tube([0, 0.56, 0.14], [0, 0.03, 0.2], 0.035), tube([0, 0.03, -0.65], [0, 0.03, 0.4], 0.035), tube([-0.28, 0.03, 0.35], [0.28, 0.03, 0.35], 0.03), tube([-0.28, 0.03, -0.6], [0.28, 0.03, -0.6], 0.03), tube([-0.2, 0.3, -0.52], [0.2, 0.3, -0.52], 0.045, "coussin"), tube([0, 0.3, -0.52], [0, 0.03, -0.5], 0.026), boite([0, 0.12, -0.36], [0.44, 0.025, 0.24], "cadre", euler([42, 0, 0]))],
    ...(o.charge ? { mobile: { hg: haltere }, tenu: { hg: "GD" as const }, charge: { ...CHARGES.halteres, defaut: 10 } } : {}),
  });
};
/** Suspendu ou en appui : relevés de jambes. */
export const suspendu = (t: "genoux" | "jambes" | "barre" | "chaise"): Mouvement => {
  const H = 2.25;
  return assembler((u) => {
    const fl = t === "genoux" || t === "chaise" ? lerp(4, 106, u) : t === "barre" ? lerp(4, 142, u) : lerp(4, 92, u);
    let s = debout({ r: [t === "barre" ? -34 * u : t === "chaise" ? 0 : -8 * u, 0, 0], dos: [t === "barre" ? 26 * u : 14 * u, 0, 0], scap: [t === "chaise" ? 6 : 10, 0], ...jambes({ ha: [fl, 2, 0], pli: t === "genoux" || t === "chaise" ? lerp(8, 108, u) : 4, chev: 36 }) });
    if (t === "chaise") {
      s = caler(s, [0, EP[1], EP[2]], [0, 1.52, 0]);
      return { ...s, ...deux({ a: [0.25, 1.27, 0.31], pouce: Y, coude: [0.15, -1, -0.2] }) };
    }
    s = caler(s, [0, EP[1], EP[2]], [0, H - 0.62 - 0.012 + (t === "barre" ? 0.04 * u : 0), t === "barre" ? -0.1 * u : 0]);
    return { ...s, ...deux({ a: [0.25, H, 0], pouce: neg(X), coude: [0.8, -1, 0] }) };
  }, {
    fixe: t === "chaise" ? [boite([0, 1.25, -0.16], [0.34, 0.66, 0.07], "coussin"), ...[-1, 1].flatMap((k) => [boite([k * 0.25, 1.2, 0.08], [0.1, 0.05, 0.42], "coussin") as Piece, tube([k * 0.25, 1.18, 0.3], [k * 0.25, 1.36, 0.31], 0.016, "acier"), tube([k * 0.34, 0.02, -0.25], [k * 0.34, 1.6, -0.25], 0.032), tube([k * 0.34, 0.025, -0.4], [k * 0.34, 0.025, 0.4], 0.028), tube([k * 0.34, 1.18, -0.25], [k * 0.27, 1.18, 0.1], 0.024)]), tube([-0.34, 1.3, -0.25], [0.34, 1.3, -0.25], 0.028)] : portique(H, 0.62),
    vue: 55, erreurs: ["elan", "epaules", "amplitude"],
  });
};
export const roulette = (o: { sangles?: boolean; barre?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const y = o.sangles ? 0.55 : 0.11;
    const a = lerp(38, 78, u);
    const s = debout({ bassin: [0, 0.06 + 0.45 * Math.cos(lerp(4, 58, u) * RAD), 0.45 * Math.sin(lerp(4, 58, u) * RAD)], r: [a, 0, 0], dos: [lerp(22, 2, u), 0, 0], cou: [-4, 0, 0], ...jambes({ a: [0.12, 0.12, -0.42], pointe: 74, orteils: 50, genou: [0, -0.2, 1] }) });
    const m = milieuEpaules(s);
    const dy = m[1] - y;
    const dz = Math.sqrt(Math.max(0.02, 0.6 ** 2 - dy * dy));
    return { ...s, ...deux({ a: [0.11, y, m[2] + dz], pouce: neg(X), coude: [0.4, -0.3, -1] }) };
  };
  return assembler(spec, { fixe: tapis(-0.1, 1), vue: 66, erreurs: ["cambre", "bassin", "amplitude"] }, o.sangles ? sangles(2.3, 0.7) : { mobile: { roue: [disque([0, 0, 0], X, 0.105, 0.06, "coussin"), disque([0, 0, 0], X, 0.07, 0.065, "accent"), tube([-0.17, 0, 0], [0.17, 0, 0], 0.015, "acier")] }, tenu: { roue: "GD" } });
};
/** Câbles et élastiques pour le tronc. */
export const troncCable = (t: "pallof" | "bucheron" | "bucheron-bas" | "rotation" | "crunch" | "inclinaison", o: { genou?: boolean; elastique?: boolean } = {}): Mouvement => {
  if (t === "crunch") {
    const spec = (u: number): Spec => {
      const s = debout({ bassin: [0, 0.56, -0.12], r: [lerp(14, 40, u), 0, 0], dos: [lerp(4, 74, u), 0, 0], cou: [lerp(0, 16, u), 0, 0], ...jambes({ a: [0.13, 0.11, -0.5], pointe: 74, orteils: 50, genou: [0, -0.2, 1] }) });
      return { ...s, ...deux({ a: surThorax(s, [0.09, 1.62, 0.13]), pouce: dirThorax(s, [-0.2, 0.3, -1]), coude: dirThorax(s, [0.5, -1, 0.6]) }) };
    };
    return assembler(spec, cables([{ p: [0, 2.0, 0.55], dir: Zv, main: "GD" }], "corde", { decor: tapis(-0.2, 1), charge: { defaut: 35 } }), { vue: 58, erreurs: ["elan", "amplitude"] });
  }
  if (t === "inclinaison") {
    return assembler((u) => {
      const s = debout({ dos: [0, lerp(-24, 26, u), 0], r: [0, 0, lerp(-3, 3, u)] });
      const e = surThorax(s, EP);
      return { ...s, bg: { a: add(e, [0.06, -0.62, 0.02]), pouce: Zv, coude: [0.2, 0, -1] }, bd: surHanche(s) };
    }, o.elastique === undefined ? cables([{ p: [0.9, 0.13, 0.02], dir: X, main: "G" }], "poignee", { charge: { defaut: 15 } }) : {}, { vue: 6, erreurs: ["elan", "amplitude"] });
  }
  // À genou, la poulie descend avec la poitrine : le câble part à l'horizontale.
  const h = t === "bucheron" ? 1.95 : t === "bucheron-bas" ? 0.2 : o.genou && t === "pallof" ? 0.905 : 1.28;
  const spec = (u: number): Spec => {
    const base = o.genou ? (t === "pallof"
      // Le genou posé est celui du côté de la machine, qui est à gauche du corps.
      ? { bassin: [0, 0.545, 0] as V, jd: { a: [-0.13, CHEVILLE, 0.42] as V, cap: -4 }, jg: { ...surPointe(0.12, -0.42, 62, -2), genou: [0, -0.3, 1] as V } }
      : { bassin: [0, 0.545, 0] as V, jg: { a: [0.13, CHEVILLE, 0.42] as V, cap: 4 }, jd: { ...surPointe(-0.12, -0.42, 62, 2), genou: [0, -0.3, 1] as V } }) : { bassin: [0, 0.92, 0] as V, ...pieds(0.24, 0, 10) };
    const pal = t === "pallof";
    const tw = pal ? 0 : lerp(34, -40, u);
    const s = debout({ ...base, dos: [t === "bucheron" ? lerp(0, 16, u) : t === "bucheron-bas" ? lerp(16, 0, u) : 0, 0, tw], r: [2, 0, 0] });
    const m = milieuEpaules(s);
    const y = o.genou ? -0.0 : 0;
    const c: V = pal ? [0, m[1] - 0.13 + y, lerp(m[2] + 0.17, m[2] + 0.55, u)] : (() => {
      const az = lerp(52, -56, u) * RAD;
      const v = t === "bucheron" ? lerp(0.32, -0.42, u) : t === "bucheron-bas" ? lerp(-0.42, 0.3, u) : -0.1;
      const r = Math.sqrt(0.5 ** 2 - v * v * 0.6);
      return [Math.sin(az) * r, m[1] + v, m[2] + Math.cos(az) * r] as V;
    })();
    return { ...s, bg: { a: add(c, [0.02, 0.035, 0]), pouce: Y, coude: [1, -0.6, 0] }, bd: { a: add(c, [-0.02, -0.035, 0]), pouce: Y, coude: [-1, -0.6, 0] } };
  };
  const er: Partial<Mouvement> = { vue: t === "pallof" ? 45 : 22, erreurs: t === "pallof" ? ["epaules", "cambre"] : ["elan", "dos-rond", "amplitude"] };
  if (o.elastique) return assembler(spec, { fixe: [tube([1.25, 0, 0.12], [1.25, 2.1, 0.12], 0.03)], suite: (p) => ({ c: [{ pts: [mul(add(p.pts.priseG!, p.pts.priseD!), 0.5), [1.25, h, 0.12]], r: 0.009, m: "accent" }] }) }, er);
  return assembler(spec, cables([{ p: [1.15, h, 0.1], dir: X, main: "GD" }], "poignee", { charge: { defaut: 15 } }), er);
};
export const machineTronc = (t: "crunch" | "rotation"): Mouvement => {
  if (t === "rotation") return assembler((u) => {
    const s = debout({ bassin: [0, 0.6, 0], dos: [0, 0, lerp(-46, 46, u)], ...jambes({ a: [0.14, 0.2, 0.36], cap: 4 }) });
    return { ...s, ...deux({ a: [0, 0, 0] }), bg: { a: surThorax(s, [0.2, 1.33, 0.3]), pouce: Y, coude: dirThorax(s, [1, -0.8, 0]) }, bd: { a: surThorax(s, [-0.2, 1.33, 0.3]), pouce: Y, coude: dirThorax(s, [-1, -0.8, 0]) } };
  }, { charge: CHARGES.pile, vue: 18, haut: 18, erreurs: ["elan"], fixe: [...siege(0.48, 0, 0), tube([0, 0.03, -0.45], [0, 1.6, -0.45], 0.035)], mobile: { appui: [boite([0, 0, 0], [0.34, 0.1, 0.07], "coussin"), tube([-0.2, -0.14, -0.05], [-0.2, 0.14, -0.05], 0.016, "acier"), tube([0.2, -0.14, -0.05], [0.2, 0.14, -0.05], 0.016, "acier"), tube([-0.2, 0, 0], [0.2, 0, 0], 0.02)] }, suite: (_p, _u, s) => ({ o: { appui: pose(surThorax(s, [0, 1.33, 0.18]), euler([0, s.dos[2], 0])) } }) });
  return assembler((u) => {
    const s = debout({ bassin: [0, 0.6, 0], r: [lerp(-8, 6, u), 0, 0], dos: [lerp(0, 60, u), 0, 0], cou: [lerp(0, 10, u), 0, 0], ...jambes({ a: [0.14, 0.16, 0.36], cap: 4 }) });
    return { ...s, ...deux({ a: surThorax(s, [0.17, 1.52, 0.14]), pouce: dirThorax(s, neg(X)), coude: dirThorax(s, [0.3, -0.6, 1]) }) };
  }, { charge: { ...CHARGES.pile, defaut: 35 }, vue: 60, erreurs: ["elan", "nuque"], fixe: siege(0.48, 0, 0.5, 86).concat([tube([-0.2, 0.3, 0.44], [0.2, 0.3, 0.44], 0.05, "coussin"), tube([0, 0.3, 0.44], [0, 0.03, 0.2], 0.026), tube([0, 0.03, -0.45], [0, 1.6, -0.45], 0.035)]), mobile: { appui: [tube([-0.24, 0, 0], [0.24, 0, 0], 0.018, "coussin")] }, tenu: { appui: "GD" }, suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [add(p.pts["prise" + c]!, [c === "G" ? 0.06 : -0.06, 0, 0]), [c === "G" ? 0.28 : -0.28, 1.12, -0.3] as V], r: 0.018, m: "cadre" as const })) }) });
};
export const inclinaison = (): Mouvement => assembler((u) => {
  const s = debout({ dos: [0, lerp(26, -14, u), 0], r: [0, 0, lerp(3, -2, u)] });
  const e = surThorax(s, EP);
  return { ...s, bg: { a: add(e, [0.07, -0.615, 0.02]), pouce: Zv, coude: [0.2, 0, -1] }, bd: surHanche(s) };
}, { mobile: { hg: haltere }, tenu: { hg: "G" }, charge: CHARGES.halteres, vue: 8, erreurs: ["elan", "amplitude"] });
export const moulin = (o: { kb?: boolean } = {}): Mouvement => assembler((u) => {
  const s0 = debout({ bassin: [lerp(0, 0.12, u), lerp(0.93, 0.88, u), 0], r: [lerp(0, 34, u), lerp(0, 22, u), lerp(0, -44, u)], dos: [6 * u, 0, lerp(0, 36, u)], jg: { a: [0.26, CHEVILLE, 0], cap: -20 }, jd: { a: [-0.26, CHEVILLE, 0], cap: 45 } });
  const g = surThorax(s0, EP), d = surThorax(s0, [-EP[0], EP[1], EP[2]]);
  return { ...s0, bg: { a: add(g, [0, 0.6, 0]), pouce: neg(X), coude: [1, 0, -0.3] }, bd: { a: add(d, [-0.02, -0.6, 0.06]), doigts: [0, -1, 0.1], paume: [0.3, 0, -1], coude: [-0.3, 0, -1], poing: 0.1 } };
}, { mobile: { hg: o.kb ? kettlebell : haltere }, tenu: { hg: o.kb ? "RG" : "G" }, charge: o.kb ? CHARGES.kettlebell : CHARGES.halteres, vue: 14, erreurs: ["dos-rond", "genoux"] });
export const halo = (o: { kb?: boolean } = {}): Mouvement => assembler((u) => {
  const s = debout();
  const a = u * Math.PI * 2;
  const c: V = [Math.sin(a) * 0.25, 1.66 + 0.06 * Math.cos(a) * -1, 0.02 + Math.cos(a) * 0.25];
  const t: V = [Math.cos(a), 0, -Math.sin(a)];
  // Coudes bas devant, coudes hauts quand la charge passe derrière la tête.
  const k = (1 - Math.cos(a)) / 2;
  const coude: V = [0.45, lerp(-1, 0.7, k), lerp(0.2, 1, k)];
  return { ...s, bg: { a: add(c, mul(t, 0.045)), pouce: [0, 0.6, -0.4], coude, poing: 0.7 }, bd: { a: add(c, mul(t, -0.045)), pouce: [0, 0.6, -0.4], coude: [-coude[0], coude[1], coude[2]], poing: 0.7 } };
}, { cycle: true, duree: 3, mobile: { kb: o.kb ? kettlebell : haltere }, charge: { ...(o.kb ? CHARGES.kettlebell : CHARGES.halteres), defaut: 8 }, suite: (p) => ({ o: { kb: pose(mul(add(p.pts.priseG!, p.pts.priseD!), 0.5)) } }), vue: 28, erreurs: ["cambre", "epaules"] });

// --- Mouvements enchaînés -----------------------------------------------------------------
type Cle = [t: number, bassin: V, tangage: number, dos: number, main: V, coude: V, pouce?: V, pied?: [x: number, h: number, pointe: number]];
/** Enchaînement décrit par des étapes : bassin, buste, mains, appuis. */
const enchainer = (cles: Cle[]) => (u: number): Spec => {
  const e = <T extends number | number[]>(f: (c: Cle) => T) => etapes(cles.map((c) => [c[0], f(c)] as [number, T]), u);
  const [x, h, pointe] = e((c) => [...(c[7] ?? [0.14, 0, 0])]) as [number, number, number];
  return debout({
    bassin: e((c) => c[1]) as V, r: [e((c) => c[2]), 0, 0], dos: [e((c) => c[3]), 0, 0], cou: [-e((c) => c[2]) * 0.4, 0, 0],
    ...(pointe > 2 || h > 0.005 ? jambes(surPointe(x, 0, pointe, 14, h)) : pieds(x, 0, 14)),
    ...deux({ a: e((c) => c[4]) as V, coude: e((c) => c[5]) as V, pouce: norm(e((c) => c[6] ?? neg(X)) as V) }),
  });
};
const TIRE: V = [0.3, 0, -1], HAUTC: V = [0.6, 1, -0.35], RACK: V = [0.3, -1, 0.5], BRASH: V = [0.6, -0.3, -0.9];
/** Cycle complet : on monte puis on revient, sans phase étirée séparée. */
export const halterophilie = (t: "epaule" | "epaule-suspendu" | "arrache" | "arrache-force" | "arrache-suspendu" | "epaule-jete" | "epaule-developpe" | "jete-fendu" | "tirage" | "tirage-haut" | "thruster" | "epaule-suspendu-bas"): Mouvement => {
  const arr = t.startsWith("arrache") || t.startsWith("tirage");
  const w = arr ? 0.44 : 0.27;
  const sol: Cle = [0, [0, 0.56, -0.24], arr ? 58 : 54, 0, [w, 0.225, 0.1], TIRE];
  const genou = (k: number): Cle => [k, [0, 0.79, -0.24], 50, 0, [w, 0.52, 0.09], TIRE];
  const hanche = (k: number): Cle => [k, [0, 0.95, 0.02], -6, 0, [w, arr ? 0.92 : 0.83, 0.12], TIRE, neg(X), [0.14, 0, 26]];
  const haut = (k: number, y: number): Cle => [k, [0, 0.985, 0], -4, 0, [w, y, 0.15], HAUTC, neg(X), [0.14, 0.02, 40]];
  const rack = (k: number, y: number, l = 10): Cle => [k, [0, y, y < 0.8 ? -0.1 : 0], l, 0, [0.24, y + (l > 14 ? 0.465 : 0.49), y < 0.8 ? 0.13 : 0.1 + l * 0.007], RACK, neg(X), [0.18, 0, 0]];
  const tete = (k: number, y = DEBOUT, l = 2): Cle => [k, [0, y, y < 0.8 ? -0.14 : 0], l, 0, [w, y + (arr ? 0.985 : 1.045), 0.0], BRASH, neg(X), [0.18, 0, 0]];
  const cles: Record<typeof t, Cle[]> = {
    epaule: [sol, genou(0.18), hanche(0.32), haut(0.4, 1.2), rack(0.52, 0.72, 16), rack(0.78, DEBOUT, 0), rack(1, DEBOUT, 0)],
    "epaule-suspendu": [[0, [0, 0.95, 0], 4, 0, [w, 0.8, 0.12], TIRE], genou(0.22), hanche(0.38), haut(0.46, 1.2), rack(0.58, 0.78, 14), rack(0.82, DEBOUT, 0), rack(1, DEBOUT, 0)],
    "epaule-suspendu-bas": [[0, [0, 0.95, 0], 4, 0, [w, 0.8, 0.12], TIRE], genou(0.22), hanche(0.36), haut(0.43, 1.12), rack(0.56, 0.52, 20), rack(0.86, DEBOUT, 0), rack(1, DEBOUT, 0)],
    arrache: [sol, genou(0.18), hanche(0.32), haut(0.4, 1.35), tete(0.54, 0.5, 24), tete(0.84), tete(1)],
    "arrache-force": [sol, genou(0.2), hanche(0.36), haut(0.48, 1.4), tete(0.7, 0.9, 6), tete(1)],
    "arrache-suspendu": [[0, [0, 0.95, 0], 4, 0, [w, 0.9, 0.12], TIRE], genou(0.22), hanche(0.36), haut(0.44, 1.35), tete(0.58, 0.55, 22), tete(0.86), tete(1)],
    "epaule-jete": [sol, genou(0.12), hanche(0.22), haut(0.28, 1.2), rack(0.37, 0.6, 18), rack(0.56, DEBOUT, 0), rack(0.66, 0.86, 2), tete(0.78, 0.9), tete(0.92), tete(1)],
    "epaule-developpe": [sol, genou(0.14), hanche(0.25), haut(0.31, 1.2), rack(0.47, 0.8, 12), rack(0.62, DEBOUT, 0), tete(0.88), tete(1)],
    "jete-fendu": [rack(0, DEBOUT, 0), rack(0.25, 0.87, 2), rack(0.38, DEBOUT, 0), tete(0.6, 0.76), tete(0.8, 0.76), tete(1)],
    tirage: [sol, genou(0.35), hanche(0.62), [1, [0, 1.0, 0], -6, 0, [w, 0.98, 0.13], TIRE, neg(X), [0.14, 0.02, 40]]],
    "tirage-haut": [sol, genou(0.32), hanche(0.58), haut(0.82, 1.32), haut(1, 1.32)],
    thruster: [rack(0, DEBOUT, 0), rack(0.42, 0.5, 20), rack(0.68, 0.9, 4), tete(0.92), tete(1)],
  };
  const base = enchainer(cles[t]);
  const spec = (u: number): Spec => {
    const s = base(u);
    if (t !== "jete-fendu") return s;
    const f = etapes([[0, 0], [0.4, 0], [0.6, 1], [0.8, 1], [1, 0]], u);
    if (f < 0.01) return s;
    return { ...s, jg: { a: [0.14, CHEVILLE + 0.05 * Math.sin(Math.PI * f), 0.36 * f], cap: 4 }, jd: surPointe(-0.14, -0.42 * f, 40 * f, 4) };
  };
  return assembler(spec, { mobile: { barre: (kg) => barre(kg, 20, true) }, tenu: { barre: "GD" }, charge: { ...CHARGES.barre, defaut: 50 }, enchaine: true, vue: 50, erreurs: ["dos-rond", "genoux"] });
};
/** Mêmes enchaînements, haltères ou kettlebells. */
export const enchaineHalteres = (t: "arrache-une" | "epaule-developpe" | "epaule-developpe-une" | "thruster" | "devil" | "man-maker" | "thruster-kb" | "epaule-developpe-kb"): Mouvement => {
  const kb = t.endsWith("-kb"), une = t.includes("-une");
  const P = [0, 0.15, -1] as V;
  const bas: Cle = [0, [0, 0.52, -0.22], 52, 0, une && t === "arrache-une" ? [0.06, 0.3, 0.12] : [0.27, 0.3, 0.06], TIRE, Zv];
  const hanche: Cle = [0.3, [0, 0.94, 0.02], -4, 0, [0.24, 0.86, 0.08], TIRE, Zv, [0.16, 0, 20]];
  const rack = (k: number, y = DEBOUT, l = 0): Cle => [k, [0, y, y < 0.8 ? -0.1 : 0], l, 0, [0.21, y + (l ? 0.5 : 0.53), y < 0.8 ? 0.13 : 0.09], RACK, P, [0.17, 0, 0]];
  const tete = (k: number): Cle => [k, [0, DEBOUT, 0], 0, 0, [0.21, 2.01, 0], BRASH, P, [0.17, 0, 0]];
  const l: Record<string, Cle[]> = {
    "arrache-une": [bas, hanche, [0.45, [0, 0.98, 0], -4, 0, [0.22, 1.35, 0.16], HAUTC, [-0.5, 0, 0.8], [0.16, 0.02, 34]], [0.68, [0, 0.86, 0], 4, 0, [0.21, 1.9, 0.02], BRASH, [-1, 0, -0.3], [0.17, 0, 0]], [1, [0, DEBOUT, 0], 0, 0, [0.2, 2.02, 0], BRASH, [-1, 0, -0.3], [0.17, 0, 0]]],
    "epaule-developpe": [bas, hanche, rack(0.46, 0.86), rack(0.6), tete(0.9), tete(1)],
    thruster: [rack(0), rack(0.42, 0.5, 20), rack(0.68, 0.9, 0), tete(0.92), tete(1)],
  };
  const devil = t === "devil" || t === "man-maker";
  const n = t.replace("-une", "").replace("-kb", "");
  const base = enchainer(l[t] ?? l[n] ?? l["epaule-developpe"]!);
  const spec = (u: number): Spec => {
    if (!devil) {
      const s = base(u);
      return une ? { ...s, bd: { ep: [lerp(10, 0, Math.min(1, u * 3)), lerp(12, 26, Math.min(1, u * 3)), 0], pli: 14 } } : s;
    }
    // Pompe sur les haltères, retour accroupi, puis charge au-dessus de la tête.
    const h = 0.13;
    const p = etapes([[0, 0], [0.12, 1], [0.24, 0], [1, 0]], u);
    if (u < 0.3) return planche({ mains: [0, h, 0.0], ep: lerp(0.585, 0.16, p) }, () => deux({ a: [0.25, h, 0], pouce: Zv, coude: [0.6, 0.4, -1] }));
    if (u < 0.45) {
      const v = etapes([[0.3, 0], [0.45, 1]], u);
      const a = planche({ mains: [0, h, 0], ep: 0.585 }, () => deux({ a: [0.25, h, 0], pouce: Zv, coude: [0.6, 0.4, -1] }));
      const b = debout({ bassin: [0, 0.5, -0.28], r: [62, 0, 0], ...pieds(0.17, -0.08, 12) });
      return { ...debout({ bassin: lerpV(a.bassin, b.bassin, v), r: [lerp(a.r[0], 62, v), 0, 0], ...jambes({ a: add(lerpV(a.jg.a!, b.jg.a!, v), [0, 0.12 * Math.sin(Math.PI * v), 0]), pointe: lerp(70, 0, v), orteils: lerp(66, 0, v), cap: 6, genou: [0.2, lerp(-1, 0.4, v), 1] }) }), ...deux({ a: [0.25, h, 0], pouce: Zv, coude: [0.4, 0.2, -1] }) };
    }
    const v = (u - 0.45) / 0.55;
    const e = <T extends number[]>(c: [number, T][]) => etapes(c, v);
    return debout({ bassin: e([[0, [0, 0.5, -0.28]], [0.4, [0, 0.94, -0.06]], [0.6, [0, DEBOUT, -0.08]], [1, [0, DEBOUT, -0.08]]]) as V, r: [etapes([[0, 62], [0.4, 0], [1, 0]], v), 0, 0], ...pieds(0.17, -0.08, 12), ...deux({ a: e([[0, [0.25, h, 0]], [0.35, [0.25, 0.85, 0.02]], [0.6, [0.22, 1.48, 0.04]], [0.95, [0.21, 2.0, -0.08]], [1, [0.21, 2.0, -0.08]]]) as V, pouce: norm(e([[0, [0, 0, 1]], [0.35, [0, 0.4, 1]], [0.6, [0, 0.9, -0.3]], [1, [0, 0.15, -1]]]) as V), coude: e([[0, [0.4, 0.2, -1]], [0.35, [0.5, 0, -1]], [0.6, [0.3, -1, 0.5]], [1, [0.6, -0.3, -0.9]]]) as V }) });
  };
  return assembler(spec, une ? { mobile: { hg: haltere }, tenu: { hg: "G" }, charge: { ...CHARGES.halteres, defaut: 16 } } : kb ? { mobile: { hg: kettlebell, hd: kettlebell }, tenu: { hg: "RG", hd: "RD" }, charge: CHARGES.kettlebell } : { mobile: HALT, tenu: TENU2, charge: { ...CHARGES.halteres, defaut: 12 } }, { enchaine: true, vue: 48, erreurs: ["dos-rond", "genoux"], ...(devil ? { cycle: true, duree: 5 } : {}) });
};
export const burpee = (o: { sansSaut?: boolean } = {}): Mouvement => assembler((u) => {
  const m: V = [0.22, 0.012, 0.34];
  const pl = (ep: number) => planche({ mains: [0, 0, 0.34], ep }, () => deux({ a: m, doigts: Zv, paume: neg(Y), coude: [0.6, 0.2, -1], poing: 0 }));
  const acc = debout({ bassin: [0, 0.42, -0.2], r: [64, 0, 0], ...pieds(0.18, 0, 14), ...deux({ a: m, doigts: Zv, paume: neg(Y), coude: [0.6, 0.2, -1], poing: 0 }) });
  const entre = (a: Spec, b: Spec, v: number): Spec => ({ ...a, bassin: lerpV(a.bassin, b.bassin, v), r: [lerp(a.r[0], b.r[0], v), 0, 0], ...jambes({ a: add(lerpV(a.jg.a!, b.jg.a!, v), [0, 0.12 * Math.sin(Math.PI * v), 0]), pointe: lerp(a.jg.pointe ?? 0, b.jg.pointe ?? 0, v), orteils: lerp(a.jg.orteils ?? 0, b.jg.orteils ?? 0, v), genou: [0.2, 0.05, 1], cap: 8 }) });
  const f = (a: number, b: number) => etapes([[a, 0], [b, 1]], u);
  if (u < 0.2) { const v = f(0, 0.2); return debout({ bassin: lerpV([0, DEBOUT, 0], acc.bassin, v), r: [64 * v, 0, 0], ...pieds(0.18, 0, 14), ...deux({ a: lerpV([0.24, 0.84, 0.06], m, v), doigts: norm(lerpV([0, -1, 0.1], Zv, v)), paume: norm(lerpV([-1, 0, 0], neg(Y), v)), coude: [0.6, 0.2, -1], poing: 0 }) }); }
  if (u < 0.33) return entre(acc, pl(0.585), f(0.2, 0.33));
  if (u < 0.55) return pl(etapes([[0.33, 0.585], [0.44, 0.16], [0.55, 0.585]], u));
  if (u < 0.68) return entre(pl(0.585), acc, f(0.55, 0.68));
  const v = etapes([[0.68, 0], [0.82, 1], [1, 1]], u);
  const saut = o.sansSaut ? 0 : Math.max(0, Math.sin(((u - 0.8) / 0.18) * Math.PI)) * (u > 0.8 && u < 0.98 ? 0.2 : 0);
  const s = debout({ bassin: [0, lerp(0.42, DEBOUT, v) + saut, lerp(-0.2, 0, v)], r: [64 * (1 - v), 0, 0], ...(saut > 0.01 ? jambes(surPointe(0.16, 0, 36 * Math.min(1, saut / 0.08), 8, saut)) : pieds(0.18, 0, 14)) });
  const bras = etapes([[0.68, 0], [0.88, 1], [0.94, 1], [1, 0.1]], u);
  return { ...s, ...deux({ a: lerpV(u < 0.88 ? add(m, [0, 0.1 * v, 0]) : [0.24, 0.84, 0.06], [0.2, 2.0 + saut, 0.02], bras), doigts: norm(lerpV(Zv, Y, bras)), paume: norm(lerpV(neg(Y), [-0.2, 0, 1], bras)), coude: [0.7, 0.1, 0.4], poing: 0 }) };
}, { cycle: true, duree: 3.6, vue: 58, erreurs: ["bassin", "dos-rond"] });
export const releveTurc = (o: { kb?: boolean } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const e = <T extends number | number[]>(...c: T[]) => etapes(c.map((v, i) => [i / (c.length - 1), v] as [number, T]), u);
    // Couché, assis sur le coude, assis main au sol, pont, fente à genou, debout.
    const s = debout({
      bassin: e([0, 0.118, 0], [0, 0.125, 0], [0, 0.13, 0], [0, 0.42, 0.02], [0, 0.55, 0.05], [0, DEBOUT, 0.24]) as V,
      r: [e(-90, -48, -22, -30, 2, 0), 0, e(0, -8, -10, -14, 0, 0)], dos: [e(0, 16, 6, 0, 0, 0), 0, 0],
      jg: { a: e([0.2, CHEVILLE, 0.42], [0.2, CHEVILLE, 0.42], [0.2, CHEVILLE, 0.42], [0.2, CHEVILLE, 0.46], [0.16, CHEVILLE, 0.44], [0.13, CHEVILLE, 0.24]) as V, cap: 10, genou: [0.2, 1, 0.3] },
      jd: { a: e([-0.24, 0.07, 0.82], [-0.24, 0.07, 0.82], [-0.24, 0.07, 0.82], [-0.2, 0.09, 0.8], [-0.12, 0.13, -0.36], [-0.12, CHEVILLE, 0.24]) as V, pointe: e(-62, -62, -62, -40, 70, 0), orteils: e(0, 0, 0, 0, 60, 0), genou: [-0.1, e(1, 1, 1, 0.4, -0.4, 0.1), 1] },
    });
    const g = surThorax(s, EP);
    return { ...s, bg: { a: add(g, [0, 0.605, 0]), pouce: [-0.7, 0, -0.7], coude: [1, 0, -0.2] }, bd: u > 0.72 ? { a: e([-0.4, 0.03, -0.3], [-0.4, 0.03, -0.3], [-0.4, 0.03, -0.3], [-0.42, 0.02, -0.34], [-0.32, 0.72, 0.1], [-0.26, 0.86, 0.26]) as V, pouce: Zv, coude: [-0.6, 0.2, -1], poing: 0.2 } : { a: e([-0.55, 0.03, -0.3], [-0.5, 0.03, -0.24], [-0.46, 0.02, -0.36], [-0.42, 0.02, -0.34], [-0.32, 0.72, 0.1], [-0.26, 0.86, 0.26]) as V, pouce: [0, 0.3, 1], coude: [-0.6, etapes([[0, 0.2], [0.14, -1], [0.28, -1], [0.42, 0.2], [1, 0.2]], u), -0.7], poing: 0.1 } };
  };
  return assembler(spec, { fixe: tapis(-0.05), mobile: { hg: o.kb ? kettlebell : haltere }, tenu: { hg: o.kb ? "RG" : "G" }, charge: o.kb ? CHARGES.kettlebell : { ...CHARGES.halteres, defaut: 10 }, enchaine: true, vue: 48, erreurs: ["epaules"] });
};
export const muscleUp = (): Mouvement => assembler((u) => {
  const H = 2.2;
  const y = etapes([[0, H - 0.61], [0.45, H - 0.12], [0.62, H + 0.16], [1, H + 0.585]], u);
  const z = etapes([[0, 0], [0.45, -0.24], [0.62, 0.12], [1, 0.02]], u);
  let s = debout({ r: [etapes([[0, 0], [0.45, -16], [0.62, 44], [1, 6]], u), 0, 0], ...jambes({ ha: [etapes([[0, 6], [0.45, 34], [0.62, 26], [1, 2]], u), 2, 0], pli: 18, chev: 36 }) });
  s = caler(s, [0, EP[1], EP[2]], [0, y, z]);
  return { ...s, ...deux({ a: [0.27, H, 0], pouce: neg(X), coude: etapes([[0, [0.8, -1, 0]], [0.45, [0.8, -1, -0.1]], [0.62, [0.5, 0.6, -1]], [1, [0.5, 0.2, -1]]] as [number, number[]][], u) as V }) };
}, { fixe: portique(2.2, 0.62), enchaine: true, vue: 50, erreurs: ["elan", "amplitude"] });
/** Bretelles du sac : elles suivent l'épaule et la poitrine du mannequin (repère du thorax). */
const TRACE_BRETELLE: V[] = [
  [0.1, 0.15, -0.09], [0.098, 0.23, -0.064], [0.096, 0.282, -0.026], [0.1, 0.24, 0.032], [0.104, 0.19, 0.078], [0.108, 0.15, 0.122],
  [0.112, 0.09, 0.15], [0.118, 0.01, 0.136], [0.13, -0.07, 0.098], [0.158, -0.12, 0.03], [0.14, -0.13, -0.1],
];
const bretelles = [-1, 1].flatMap((k) => TRACE_BRETELLE.slice(1).map((b, i) => {
  const a = TRACE_BRETELLE[i]!;
  return tube([k * a[0], a[1], a[2]], [k * b[0], b[1], b[2]], 0.013, "cadre");
}));

/** Départ accroupi, saut, réception. */
export const saut = (t: "vertical" | "longueur" | "caisson" | "groupe" | "patineur" | "une-jambe" | "pogo" | "jack" | "corde" | "sprint-genoux" | "chute" | "contrebas" | "lateral"): Mouvement => {
  const cycleCourt = t === "pogo" || t === "jack" || t === "corde" || t === "sprint-genoux";
  if (t === "sprint-genoux") return course({ genoux: true });
  const spec = (u: number): Spec => {
    if (t === "pogo" || t === "corde") {
      const h = Math.max(0, Math.sin(u * Math.PI * 2 - 0.6)) * (t === "corde" ? 0.07 : 0.1);
      const s = debout({ bassin: [0, 0.95 + h + (h ? 0.03 : 0.015), 0], ...jambes(surPointe(0.09, 0, 14 + h * 220, 4, h)) });
      return { ...s, ...(t === "corde" ? deux({ a: [0.36, 0.98 + 0.02 * onde(u), 0.12], pouce: norm([0.9, 0, 0.5]), coude: [0.6, 0, -1] }) : deux({ ep: [16, 14, 0], pli: 66, poing: 0.4 })) };
    }
    if (t === "jack") {
      const v = allerRetour(u), h = Math.abs(onde(u)) * 0.05;
      const s = debout({ bassin: [0, 0.945 + h - 0.1 * v, 0], ...jambes(surPointe(lerp(0.08, 0.48, v), 0, 12, lerp(10, 28, v), h)) });
      return { ...s, ...leviers(s, norm([Math.sin(lerp(12, 128, v) * RAD), -Math.cos(lerp(12, 128, v) * RAD), 0.1]), [0, 1, 0.1 + 0.9 * (1 - v)], lerp(14, 48, v), norm(lerpV(Zv, neg(X), v)), { poing: 0.05 }) };
    }
    if (t === "patineur") {
      const a = onde(u), h = Math.pow(1 - Math.abs(a), 1.5) * 0.12, x = a * 0.5;
      const s = debout({ bassin: [x, 0.74 + h * 1.5, -0.06], r: [38, 0, 0], dos: [0, 0, -18 * a] });
      // `v` : 1 en appui, 0 croisée derrière ; l'échange se fait en l'air.
      const jambe = (k: 1 | -1, v: number): Jambe => ({ a: lerpV([x - k * 0.2, 0.3 + h, -0.42], [x + k * 0.05, CHEVILLE + h, 0], v), pointe: lerp(40, 0, v), cap: 4, genou: [0, lerp(-0.3, 0.1, v), 1] });
      const v = Math.min(1, Math.max(0, (a + 0.45) / 0.9)), g = v * v * (3 - 2 * v);
      return { ...s, jg: jambe(1, g), jd: jambe(-1, 1 - g), bg: { ep: [lerp(-30, 50, (1 - a) / 2), 12, 0], pli: 60, poing: 0.4 }, bd: { ep: [lerp(-30, 50, (1 + a) / 2), 12, 0], pli: 60, poing: 0.4 } };
    }
    const flex = etapes([[0, 0], [0.28, 1], [0.42, 0], [0.7, 0], [0.82, 0.8], [1, 0]], u);
    const air = u > 0.4 && u < 0.72 ? Math.sin(((u - 0.4) / 0.32) * Math.PI) : 0;
    const une = t === "une-jambe";
    const cible = t === "caisson" ? 0.5 : 0;
    const av = etapes([[0, 0], [0.4, 0], [0.72, 1], [1, 1]], u);
    const mont = cible * etapes([[0, 0], [0.42, 0], [0.66, 1], [1, 1]], u);
    const dz = t === "longueur" ? 1.1 : t === "caisson" ? 0.62 : une ? 0.7 : 0;
    const h = air * (t === "groupe" ? 0.42 : t === "caisson" ? 0.2 : t === "longueur" || une ? 0.22 : 0.34);
    const pied = mont + h;
    const z = dz * av - (dz ? dz / 2 : 0);
    const s0 = debout({
      bassin: [0, lerp(DEBOUT, une ? 0.76 : 0.62, flex) + mont + h * (t === "groupe" ? 0.75 : 1), z - 0.12 * flex], r: [40 * flex + (t === "longueur" ? 8 * air : 0), 0, 0], cou: [-14 * flex, 0, 0],
      ...jambes(air > 0.05 ? (t === "groupe" ? { a: [0.12, CHEVILLE + h + 0.42 * air, z + 0.12 * air], pointe: 20 * air, genou: [0.1, 0.6, 1] } : t === "caisson" ? { a: [0.14, CHEVILLE + pied + 0.12 * air, z], pointe: 8, genou: [0.1, 0.4, 1] } : surPointe(0.14, z, 38 * air, 8, pied)) : { a: [0.15, CHEVILLE + mont, z], cap: 12 }),
    });
    const s: Spec = une ? { ...s0, jg: { ...s0.jg, a: [0.03, s0.jg.a![1], s0.jg.a![2]] }, jd: { ha: [16, 0, 0], pli: 74, chev: 20 } } : s0;
    const b = etapes([[0, 6], [0.28, -52], [0.5, 150], [0.72, 60], [0.82, 40], [1, 6]], u);
    return { ...s, ...deux({ ep: [b * (t === "caisson" || une ? 0.7 : 1), 10, 0], pli: 22, poing: 0.25 }) };
  };
  return assembler(spec, {
    cycle: true, duree: cycleCourt ? (t === "jack" ? 1 : 0.55) : t === "patineur" ? 2 : 2.4, vue: t === "jack" ? 0 : t === "patineur" ? 14 : 58, erreurs: t === "pogo" || t === "corde" || t === "jack" ? [] : ["genoux", "dos-rond"],
    fixe: t === "caisson" ? caisson([0, 0.5, 0.42], [0.7, 0.5, 0.56]) : [],
    ...(t === "corde" ? { suite: (p, u) => {
      const a = -u * Math.PI * 2 - 1.2;
      const G = p.pts.priseG!, D = p.pts.priseD!;
      const pts = Array.from({ length: 17 }, (_, i) => { const k = i / 16, f = Math.sin(k * Math.PI); return add(lerpV(G, D, k), [(0.5 - k) * 0.4 * f, Math.cos(a) * f * 1.05 + 0.06 * f, Math.sin(a) * f * 0.95] as V); });
      return { c: [{ pts, r: 0.006, m: "accent" as const }] };
    } } : {}),
  });
};
export interface OCourse { vitesse?: number; tapis?: "plat" | "incline"; marche?: boolean; genoux?: boolean; port?: NomPort | "valise" | "valise-kb" | "fermier" | "fermier-kb" | "hexa"; lest?: boolean; sprint?: boolean; talons?: boolean; fente?: NomPort; torsion?: boolean; corde?: boolean; etreinte?: boolean; escalier?: boolean; elastique?: boolean; pointes?: boolean; cote?: boolean }
/** Marche et course sur place : le sol défile sous les pieds. */
export function course(o: OCourse = {}): Mouvement {
  const marche = Boolean(o.marche || o.port || o.fente || o.etreinte || o.elastique || o.pointes);
  const A = o.fente ? 0.38 : o.sprint ? 0.44 : marche ? (o.elastique ? 0.16 : 0.26) : o.genoux ? 0.06 : 0.32;
  const pente = o.tapis === "incline" || o.cote ? 0.2 : 0;
  const h0 = o.tapis ? (pente ? 0.24 : 0.14) : o.cote ? 0.16 : 0;
  const pied = (phi: number, k: 1 | -1): Jambe => {
    const p = ((phi % 1) + 1) % 1;
    const app = marche ? 0.6 : 0.42;
    const x = k * (o.elastique ? 0.19 : 0.085);
    if (p < app) {
      const v = p / app, z = lerp(A, -A, v);
      const tal = o.pointes ? 26 : etapes([[0, marche ? -14 : 0], [0.18, 0], [0.62, 0], [1, o.genoux ? 20 : 34]], v);
      return tal > 1 ? { ...surPointe(x, z, tal, 4, z * pente + h0), genou: [0, 0.1, 1] } : { a: [x, CHEVILLE + h0 + z * pente + Math.max(0, -tal) * 0.0009, z], cap: 4, pointe: tal };
    }
    const v = (p - app) / (1 - app);
    const z = lerp(-A, A, v * v * (3 - 2 * v));
    const lever = o.etreinte ? 0.62 : o.genoux ? 0.52 : o.talons ? 0.5 : o.sprint ? 0.42 : marche ? (o.fente ? 0.16 : 0.12) : 0.3;
    const f = Math.sin(Math.PI * v);
    return { a: [x, CHEVILLE + h0 + 0.05 * (1 - v) + lever * f + z * pente, o.talons ? z - 0.3 * f : z + (o.genoux || o.etreinte ? 0.24 * f : 0)], cap: 4, pointe: lerp(48, marche ? -14 : 0, v), genou: [0, 0.2, 1] };
  };
  const spec = (u: number): Spec => {
    const c = onde(u);
    const lean = o.sprint ? 16 : marche ? (pente ? 9 : 2) : 7;
    const bob = Math.cos(u * 4 * Math.PI) * (o.fente ? -0.17 : marche ? -0.012 : 0.03);
    const y = o.fente ? 0.72 + bob : marche ? 0.925 + bob : (o.genoux ? 0.94 : o.sprint ? 0.87 : 0.89) + bob;
    const s = debout({ bassin: [0, y + h0, o.fente ? 0 : -0.02], r: [o.fente ? 5 : lean, -5 * c, 0], dos: [0, 0, o.torsion ? 46 * c : 10 * c], jg: pied(u + 0.0, 1), jd: pied(u + 0.5, -1) });
    const amp = marche ? 22 : o.sprint ? 62 : 42;
    const pli = marche ? 14 : 92;
    if (o.fente && o.fente !== "corps") return { ...s, ...(PORTS[o.fente] as Port).bras(s, 0.2) };
    if (o.etreinte) return { ...s, ...deux({ ep: [40, 6, 0], pli: 60, poing: 0.3 }) };
    return { ...s, bg: { ep: [-amp * Math.cos(u * 2 * Math.PI) + (marche ? 2 : 8), 8, 0], pli, poing: 0.5 }, bd: { ep: [amp * Math.cos(u * 2 * Math.PI) + (marche ? 2 : 8), 8, 0], pli, poing: 0.5 } };
  };
  const p = o.port;
  const tenir = (s: Spec): Spec => {
    if (!p) return s;
    const e = surThorax(s, EP), f = surThorax(s, [-EP[0], EP[1], EP[2]]);
    const g: Bras = { a: [0.29, e[1] - 0.615, 0.02], pouce: Zv, coude: [0.3, 0, -1] };
    const d: Bras = { a: [-0.29, f[1] - 0.615, 0.02], pouce: Zv, coude: [-0.3, 0, -1] };
    if (p.startsWith("valise")) return { ...s, dos: [0, 0, 0], bg: g };
    if (p.startsWith("fermier") || p === "hexa") return { ...s, dos: [0, 0, 0], bg: g, bd: d };
    return { ...s, ...(PORTS[p as NomPort] as Port).bras(s, 0) };
  };
  const m: Partial<Mouvement> = { cycle: true, duree: o.fente ? 3.2 : marche ? 1.25 : o.sprint ? 0.52 : 0.72, vue: o.torsion ? 40 : o.fente ? 0 : 66, haut: o.fente ? 4 : 12, erreurs: o.fente ? ["genoux", "dos-rond"] : p ? ["epaules", "dos-rond"] : [] };
  if (o.tapis) {
    const q = euler([-Math.atan(pente) / RAD, 0, 0]);
    m.fixe = [boite([0, h0 - 0.045, 0], [0.62, 0.07, 1.6], "coussin", q), ...[-1, 1].flatMap((k) => [boite([k * 0.35, h0 - 0.03, 0], [0.08, 0.11, 1.66], "cadre", q) as Piece, tube([k * 0.35, 0.02, 0.7], [k * 0.33, 1.25 + h0, 0.82], 0.026), tube([k * 0.33, 1.02 + h0, 0.8], [k * 0.33, 0.98 + h0, 0.35], 0.02)]), boite([0, 1.28 + h0, 0.84], [0.66, 0.26, 0.06], "cadre", euler([-24, 0, 0])), boite([0, 1.29 + h0, 0.8], [0.4, 0.15, 0.02], "bleu", euler([-24, 0, 0]))];
  } else if (o.cote) m.fixe = [boite([0, h0 - 0.02, 0], [1, 0.03, 1.6], "tapis", euler([-Math.atan(pente) / RAD, 0, 0]))];
  if (o.fente && o.fente !== "corps") { const pt: Port = PORTS[o.fente]; Object.assign(m, pt.m, pt.o ? { suite: (q: Pose, _u: number, s: Spec) => ({ o: pt.o!(s, q) }) } : {}); }
  if (p) {
    const kb = p.endsWith("kb");
    if (p.startsWith("valise")) Object.assign(m, { mobile: { hg: kb ? kettlebell : haltere }, tenu: { hg: kb ? "KG" : "G" }, charge: { ...(kb ? CHARGES.kettlebell : CHARGES.halteres), defaut: 20 } });
    else if (p.startsWith("fermier")) Object.assign(m, { mobile: kb ? { hg: kettlebell, hd: kettlebell } : HALT, tenu: kb ? { hg: "KG", hd: "KD" } : TENU2, charge: { ...(kb ? CHARGES.kettlebell : CHARGES.halteres), defaut: 24 } });
    else if (p === "hexa") Object.assign(m, { mobile: { barre: (kg: number) => hexa(kg) }, charge: CHARGES.hexa, suite: (q: Pose) => ({ o: { barre: pose(mul(add(q.pts.priseG!, q.pts.priseD!), 0.5)) } }) });
  }
  if (o.lest) Object.assign(m, { mobile: { sac: [boite([0, 0, -0.19], [0.32, 0.44, 0.15], "coussin"), boite([0, -0.06, -0.28], [0.24, 0.22, 0.05], "bleu"), ...bretelles] }, charge: CHARGES.lest, suite: (_q: Pose, _u: number, s: Spec) => ({ o: { sac: pose(surThorax(s, [0, 1.27, 0]), euler([s.r[0], 0, 0])) } }) });
  if (o.elastique) m.suite = (q) => ({ c: [{ pts: [q.pts.genouG!, q.pts.genouD!], r: 0.014, m: "accent" }] });
  return assembler((u) => tenir(spec(u)), m);
}

// --- Ergomètres ---------------------------------------------------------------------------
export const velo = (o: { assaut?: boolean; danseuse?: boolean } = {}): Mouvement => {
  const axe: V = [0, 0.32, 0.12], r = 0.17;
  const spec = (u: number): Spec => {
    const a = u * Math.PI * 2;
    const ped = (k: 1 | -1): V => add(axe, [k * 0.11, Math.cos(a + (k > 0 ? 0 : Math.PI)) * r, Math.sin(a + (k > 0 ? 0 : Math.PI)) * r]);
    const j = (k: 1 | -1): Jambe => ({ a: add(ped(k), [0, 0.1, -0.09]), pointe: 12 + 10 * Math.sin(a + (k > 0 ? 0 : Math.PI)), cap: 2 });
    const s = debout({ bassin: o.danseuse ? [0.02 * onde(u), 1.06, -0.02] : [0, 0.98, -0.2], r: [o.assaut ? 12 : 42, 0, 0], cou: [o.assaut ? 0 : -26, 0, 0], jg: j(1), jd: j(-1) });
    if (o.assaut) { const v = 0.13 * onde(u); return { ...s, bg: { a: [0.24, 1.16, 0.34 + v], pouce: Y, coude: [0.5, -1, -0.4] }, bd: { a: [-0.24, 1.16, 0.34 - v], pouce: Y, coude: [-0.5, -1, -0.4] } }; }
    return { ...s, ...deux({ a: [0.2, 1.08, 0.5], pouce: [-0.4, 0.2, 1], coude: [0.6, -1, -0.3] }) };
  };
  return assembler(spec, {
    cycle: true, duree: 0.85, vue: 74, erreurs: [],
    fixe: [boite([0, 0.865, -0.22], [0.2, 0.05, 0.28], "coussin"), tube([0, 0.86, -0.22], [0, 0.34, -0.08], 0.026), tube([0, 0.34, -0.08], axe, 0.03), tube(axe, [0, 0.36, 0.7], 0.03), tube([0, 0.36, 0.7], [0, o.assaut ? 0.9 : 1.05, 0.46], 0.026), disque([0, 0.36, 0.7], X, 0.27, o.assaut ? 0.12 : 0.05, "fonte"), disque([0, 0.36, 0.7], X, 0.24, o.assaut ? 0.125 : 0.055, "acier"), tube([-0.24, 0.03, -0.42], [0.24, 0.03, -0.42], 0.028), tube([-0.24, 0.03, 0.85], [0.24, 0.03, 0.85], 0.028), tube([0, 0.03, -0.42], [0, 0.34, -0.08], 0.028), tube([0, 0.03, 0.85], [0, 0.36, 0.7], 0.028), ...(o.assaut ? [] : [tube([-0.2, 1.08, 0.5], [0.2, 1.08, 0.5], 0.016, "coussin")])],
    suite: (p, u) => {
      const a = u * Math.PI * 2;
      const c = ([1, -1] as const).flatMap((k) => { const q = add(axe, [k * 0.07, Math.cos(a + (k > 0 ? 0 : Math.PI)) * r, Math.sin(a + (k > 0 ? 0 : Math.PI)) * r]); return [{ pts: [add(axe, [k * 0.07, 0, 0]), q, add(q, [k * 0.09, 0, 0])], r: 0.014, m: "acier" as const }]; });
      if (o.assaut) c.push(...(["G", "D"] as const).map((g) => ({ pts: [add(p.pts["prise" + g]!, [0, 0.05, 0]), add(p.pts["prise" + g]!, [0, -0.1, 0.02]), [g === "G" ? 0.14 : -0.14, 0.4, 0.3] as V], r: 0.016, m: "acier" as const })));
      return { c };
    },
  });
};
export const rameur = (): Mouvement => assembler((u) => {
  const v = etapes([[0, 0], [0.4, 1], [0.5, 1], [1, 0]], u), b = etapes([[0, 0], [0.22, 0], [0.42, 1], [0.55, 0.9], [0.7, 0], [1, 0]], u);
  const s = debout({ bassin: [0, 0.4, lerp(0.02, -0.42, v)], r: [lerp(28, -16, etapes([[0, 0], [0.12, 0.1], [0.42, 1], [0.7, 0.1], [1, 0]], u)), 0, 0], dos: [8, 0, 0], ...jambes({ a: [0.09, 0.3, 0.42], pointe: -40, cap: 2, genou: [0.1, 1, 0] }) });
  const m = milieuEpaules(s);
  return { ...s, ...deux({ a: lerpV([0.17, m[1] - 0.14, m[2] + 0.58], [0.2, m[1] - 0.26, m[2] + 0.15], b), pouce: neg(X), coude: [0.4, -0.4, -1] }) };
}, {
  cycle: true, duree: 2.3, vue: 70, erreurs: ["dos-rond", "epaules"],
  fixe: [tube([0, 0.2, -0.95], [0, 0.22, 0.95], 0.03, "acier"), tube([0, 0.2, -0.95], [0, 0.03, -0.95], 0.026), tube([-0.26, 0.03, -0.95], [0.26, 0.03, -0.95], 0.026), tube([-0.26, 0.03, 0.95], [0.26, 0.03, 0.95], 0.028), disque([0, 0.42, 0.92], X, 0.27, 0.14, "coussin"), disque([0, 0.42, 0.92], X, 0.2, 0.145, "acier"), boite([0, 0.25, 0.47], [0.34, 0.26, 0.03], "cadre", euler([48, 0, 0])), tube([0, 0.6, 0.86], [0, 0.95, 0.7], 0.018), boite([0, 1.0, 0.68], [0.17, 0.12, 0.03], "bleu", euler([-10, 0, 0]))],
  mobile: { chariot: [boite([0, 0, 0], [0.28, 0.05, 0.22], "coussin"), boite([0, -0.04, 0], [0.1, 0.05, 0.16], "cadre")], prise: barreCable(0.25) }, tenu: { prise: "GD" },
  suite: (p) => ({ o: { chariot: pose(add(p.pts.bassin!, [0, -0.14, 0])) }, c: [{ pts: [mul(add(p.pts.priseG!, p.pts.priseD!), 0.5), [0, 0.6, 0.86]] }] }),
});
export const elliptique = (o: { grimpeur?: boolean } = {}): Mouvement => assembler((u) => {
  const a = u * Math.PI * 2;
  const g = o.grimpeur;
  const j = (k: 1 | -1): Jambe => { const p = a + (k > 0 ? 0 : Math.PI); return { a: g ? [k * 0.12, 0.5 + 0.13 * Math.cos(p), 0.05] : [k * 0.1, 0.38 + 0.07 * Math.cos(p), 0.02 + 0.24 * Math.sin(p)], pointe: g ? 6 : 10 - 12 * Math.sin(p), cap: 2 }; };
  const s = debout({ bassin: [0, g ? 1.24 : 1.17, -0.02], r: [g ? 14 : 4, 0, 0], jg: j(1), jd: j(-1) });
  const v = onde(u);
  return { ...s, ...(g ? { bg: { a: [0.2, 1.85 + 0.16 * v, 0.34] as V, pouce: neg(X), coude: [0.6, -1, 0] as V }, bd: { a: [-0.2, 1.85 - 0.16 * v, 0.34] as V, pouce: X, coude: [-0.6, -1, 0] as V } } : { bg: { a: [0.24, 1.42, 0.4 + 0.15 * v] as V, pouce: Y, coude: [0.5, -1, -0.4] as V }, bd: { a: [-0.24, 1.42, 0.4 - 0.15 * v] as V, pouce: Y, coude: [-0.5, -1, -0.4] as V } }) };
}, {
  cycle: true, duree: 1.2, vue: 66, erreurs: [],
  fixe: o.grimpeur ? [tube([0, 0.03, 0.42], [0, 2.2, 0.55], 0.05), tube([-0.3, 0.03, -0.3], [0.3, 0.03, -0.3], 0.03), tube([-0.3, 0.03, 0.5], [0.3, 0.03, 0.5], 0.03), tube([0, 0.03, -0.3], [0, 0.03, 0.5], 0.035)] : [disque([0, 0.36, 0.72], X, 0.3, 0.12, "coussin"), disque([0, 0.36, 0.72], X, 0.24, 0.125, "acier"), tube([0, 0.4, 0.66], [0, 1.5, 0.56], 0.034), tube([0, 0.05, -0.85], [0, 0.05, 0.9], 0.036), tube([-0.28, 0.03, -0.85], [0.28, 0.03, -0.85], 0.03), tube([-0.28, 0.03, 0.9], [0.28, 0.03, 0.9], 0.03), boite([0, 1.52, 0.54], [0.24, 0.16, 0.03], "bleu", euler([-12, 0, 0]))],
  suite: (p) => ({ c: (["G", "D"] as const).flatMap((c) => { const k = c === "G" ? 1 : -1, t = p.pts["cheville" + c]!, h = p.pts["prise" + c]!; const s = add(t, [0, -0.1, 0]); return o.grimpeur ? [{ pts: [add(s, [0, 0, -0.08]), add(s, [0, 0, 0.18]), [0, s[1] + 0.05, 0.46] as V], r: 0.024, m: "cadre" as const }, { pts: [h, [0, h[1] + 0.02, 0.52] as V], r: 0.015, m: "acier" as const }] : [{ pts: [add(s, [0, 0, -0.1]), add(s, [0, 0, 0.2]), [k * 0.1, 0.36, 0.62] as V], r: 0.024, m: "cadre" as const }, { pts: [add(h, [0, 0.08, 0.01]), add(h, [0, -0.1, -0.01]), [k * 0.18, 0.55, 0.5] as V], r: 0.017, m: "acier" as const }]; }) }),
});
export const escalier = (): Mouvement => assembler((u) => {
  const j = (phi: number, k: 1 | -1): Jambe => {
    const p = ((phi % 1) + 1) % 1;
    if (p < 0.6) { const v = p / 0.6; return { a: [k * 0.1, CHEVILLE + lerp(0.62, 0.22, v), lerp(0.3, -0.24, v)], cap: 3, pointe: v > 0.8 ? 90 * (v - 0.8) : 0 }; }
    const v = (p - 0.6) / 0.4;
    return { a: [k * 0.1, CHEVILLE + lerp(0.22, 0.62, v) + 0.14 * Math.sin(Math.PI * v), lerp(-0.24, 0.3, v)], cap: 3, pointe: 18 * (1 - v), genou: [0, 0.4, 1] };
  };
  const s = debout({ bassin: [0, 1.24, -0.06], r: [12, 0, 0], jg: j(u, 1), jd: j(u + 0.5, -1) });
  return { ...s, ...deux({ a: [0.34, 1.32, 0.3], pouce: [-0.2, 0.2, 1], coude: [0.4, -0.6, -1] }) };
}, {
  cycle: true, duree: 1.6, vue: 66, erreurs: ["dos-rond"], fixe: [...[-1, 1].flatMap((k) => [boite([k * 0.38, 0.16, 0.1], [0.06, 0.32, 1.05], "cadre") as Piece, tube([k * 0.38, 0.3, 0.5], [k * 0.34, 1.5, 0.62], 0.026), tube([k * 0.34, 1.34, 0.6], [k * 0.34, 1.3, -0.15], 0.018, "acier"), tube([k * 0.34, 1.3, -0.15], [k * 0.38, 0.3, -0.3], 0.02)]), boite([0, 1.5, 0.62], [0.68, 0.24, 0.05], "cadre", euler([-20, 0, 0]))],
  mobile: { m0: [boite([0, -0.02, 0], [0.68, 0.035, 0.26], "coussin")], m1: [boite([0, -0.02, 0], [0.68, 0.035, 0.26], "coussin")], m2: [boite([0, -0.02, 0], [0.68, 0.035, 0.26], "coussin")], m3: [boite([0, -0.02, 0], [0.68, 0.035, 0.26], "coussin")] },
  suite: (_p, u) => ({ o: Object.fromEntries([0, 1, 2, 3].map((i) => { const v = (((u * 2 + i) % 4) / 4) * 1.2 / 0.6 - 0.35; return ["m" + i, pose([0, lerp(0.62, 0.22, v), lerp(0.3, -0.24, v) + 0.04])]; })) }),
});
export const skiErg = (): Mouvement => assembler((u) => {
  const v = etapes([[0, 0], [0.4, 1], [0.5, 1], [1, 0]], u);
  const s = debout({ bassin: [0, lerp(0.95, 0.8, v), lerp(0, -0.16, v)], r: [lerp(4, 46, v), 0, 0], dos: [lerp(0, 16, v), 0, 0], ...pieds(0.14, 0, 8) });
  return { ...s, ...deux({ a: etapes([[0, [0.16, 1.95, 0.34]], [0.22, [0.17, 1.28, 0.44]], [0.45, [0.24, 0.62, 0.06]], [0.7, [0.22, 1.2, 0.4]], [1, [0.16, 1.95, 0.34]]] as [number, number[]][], u) as V, pouce: [-0.6, 0.4, 0.3], coude: [0.6, -0.6, -0.5] }) };
}, { cycle: true, duree: 1.7, vue: 60, erreurs: ["dos-rond"], fixe: [tube([0, 0, 0.72], [0, 2.2, 0.72], 0.05), disque([0, 1.9, 0.72], Zv, 0.24, 0.12, "coussin"), disque([0, 1.9, 0.655], Zv, 0.17, 0.02, "acier"), boite([0, 0.02, 0.4], [0.6, 0.03, 0.9], "cadre"), boite([0, 1.35, 0.68], [0.18, 0.13, 0.03], "bleu")], suite: (p) => ({ c: (["G", "D"] as const).map((c) => ({ pts: [p.pts["prise" + c]!, [c === "G" ? 0.12 : -0.12, 2.1, 0.66] as V] })) }) });
export const cordes = (): Mouvement => assembler((u) => {
  const s = debout({ bassin: [0, 0.8, -0.12], r: [26, 0, 0], ...pieds(0.22, 0, 16) });
  const v = 0.17 * onde(u);
  return { ...s, bg: { a: [0.18, 0.98 + v, 0.42], pouce: [0, 0.3, 1], coude: [0.4, -1, -0.8] }, bd: { a: [-0.18, 0.98 - v, 0.42], pouce: [0, 0.3, 1], coude: [-0.4, -1, -0.8] } };
}, { cycle: true, duree: 0.6, vue: 52, zoom: 1.25, erreurs: ["dos-rond"], suite: (p, u) => ({ c: (["G", "D"] as const).map((c) => { const k = c === "G" ? 1 : -1, h = p.pts["prise" + c]!; return { r: 0.02, m: "coussin" as const, pts: Array.from({ length: 22 }, (_, i) => { const t = i / 21, e = Math.exp(-t * 1.6); return [lerp(h[0], k * 0.1, t), Math.max(0.03, lerp(h[1], 0.03, Math.min(1, t * 1.7)) + k * 0.2 * e * Math.sin(t * 15 - u * 2 * Math.PI) * Math.min(1, t * 6)), h[2] + t * 2.3] as V; }) }; }) }) });
export const traineau = (t: "pousser" | "tirer"): Mouvement => {
  const base = course({ sprint: t === "pousser", marche: t === "tirer" });
  return assembler((u) => {
    const s = base.spec(u);
    const p = t === "pousser";
    const n: Spec = { ...s, bassin: [0, p ? 0.78 : 0.76, p ? -0.1 : 0.1], r: [p ? 52 : -22, 0, 0], dos: [0, 0, 0], cou: [p ? -26 : 0, 0, 0] };
    return { ...n, ...deux(p ? { a: [0.2, 1.0, 0.92], pouce: Y, coude: [0.6, -0.6, -0.3] } : { a: [0.12, 0.92, 0.55], pouce: Y, coude: [0.3, -0.6, -1] }) };
  }, { cycle: true, duree: p2(t), vue: 66, erreurs: ["dos-rond"], charge: { ...CHARGES.disques, defaut: 60 }, mobile: { luge: (kg) => [boite([0, 0.05, 0], [0.6, 0.04, 0.75], "cadre"), tube([-0.28, 0.03, -0.45], [-0.28, 0.03, 0.45], 0.028, "acier"), tube([0.28, 0.03, -0.45], [0.28, 0.03, 0.45], 0.028, "acier"), ...[-0.2, 0.2].map((x) => tube([x, 0.05, -0.3], [x, 1.12, -0.3], 0.022, "acier")), tube([0, 0.05, 0.1], [0, 0.55, 0.1], 0.024, "acier"), ...Array.from({ length: Math.min(8, Math.ceil(kg / 20)) }, (_, i) => disque([0, 0.09 + i * 0.045, 0.1], Y, 0.22, 0.038))] }, suite: (q) => ({ o: { luge: pose([0, 0, t === "pousser" ? 1.22 : 1.75]) }, c: t === "tirer" ? [{ pts: [q.pts.priseG!, [0.15, 0.3, 1.45]], r: 0.01, m: "coussin" }, { pts: [q.pts.priseD!, [-0.15, 0.3, 1.45]], r: 0.01, m: "coussin" }] : [] }) });
};
const p2 = (t: string) => (t === "pousser" ? 0.8 : 1.5);
export const ballon = (t: "slam" | "mur" | "lancer"): Mouvement => assembler((u) => {
  const c = (a: [number, V][]) => etapes(a as [number, number[]][], u) as V;
  const fl = t === "slam" ? etapes([[0, 1], [0.3, 0], [0.45, 0], [0.62, 1], [1, 1]], u) : t === "mur" ? etapes([[0, 0], [0.35, 1], [0.58, 0], [1, 0]], u) : 0.15;
  const s = debout({ bassin: [0, lerp(DEBOUT, 0.52, fl), -0.16 * fl], r: [lerp(0, t === "slam" ? 58 : 18, fl), 0, 0], ...pieds(0.19, 0, 18) });
  const b: V = t === "slam" ? c([[0, [0, 0.24, 0.32]], [0.16, [0, 1.12, 0.52]], [0.3, [0, 2.0, 0.06]], [0.45, [0, 2.02, 0.02]], [0.54, [0, 1.35, 0.55]], [0.62, [0, 0.5, 0.38]], [1, [0, 0.24, 0.32]]]) : t === "mur" ? c([[0, [0, 1.36, 0.27]], [0.35, [0, 0.98, 0.3]], [0.58, [0, 1.92, 0.3]], [0.75, [0, 1.9, 0.32]], [1, [0, 1.36, 0.27]]]) : c([[0, [0, 1.32, 0.2]], [0.4, [0, 1.36, 0.6]], [0.7, [0, 1.36, 0.6]], [1, [0, 1.32, 0.2]]]);
  return { ...s, ...deux({ a: add(b, [0.13, 0, 0]), doigts: norm([-0.1, lerp(0.2, 1, Math.min(1, Math.max(0, (b[1] - 1.2) / 0.7))), 0.7]), paume: [-1, 0, 0.1], coude: [1, -0.15, -0.35], poing: 0.15 }) };
}, { cycle: true, duree: 2, vue: t === "slam" ? 58 : 100, erreurs: ["dos-rond"], fixe: t === "slam" ? [] : [boite([0, 1.5, t === "mur" ? 0.78 : 1.7], [1.6, 3, 0.05], "mur")], mobile: { mb: [boule([0, 0, 0], 0.125, "coussin"), boule([0, 0, 0], 0.1255, "accent", [0.1262, 0.02, 0.1262])] }, charge: { ...CHARGES.kettlebell, defaut: 8, max: 14, pas: 2 }, suite: (p, u) => {
  const m = mul(add(p.pts.priseG!, p.pts.priseD!), 0.5);
  if (t === "mur" && u > 0.58) { const v = (u - 0.58) / 0.34; return { o: { mb: pose(v < 1 ? [0, m[1] + 0.62 * Math.sin(Math.PI * Math.min(1, v)) + 0.05, 0.32 + 0.3 * Math.sin(Math.PI * Math.min(1, v))] : m) } }; }
  if (t === "lancer" && u > 0.4 && u < 0.72) { const v = (u - 0.4) / 0.32; return { o: { mb: pose([0, m[1], 0.6 + 0.95 * Math.sin(Math.PI * v)]) } }; }
  if (t === "slam" && u > 0.6) { const v = Math.min(1, (u - 0.6) / 0.06); return { o: { mb: pose([0, lerp(m[1], 0.13, v), lerp(m[2], 0.38, v)]) } }; }
  return { o: { mb: pose(m) } };
} });
export const boxe = (): Mouvement => assembler((u) => {
  const g = Math.max(0, onde(u)), d = Math.max(0, -onde(u));
  const s = debout({ bassin: [0, 0.89 + 0.012 * Math.cos(u * 4 * Math.PI), 0], r: [8, -18 + 22 * d - 6 * g, 0], dos: [6, 0, 26 * d - 18 * g], jg: { a: [0.12, CHEVILLE, 0.2], cap: 2 }, jd: surPointe(-0.14, -0.2, 18 + 14 * d, 30) });
  const m = milieuEpaules(s);
  return { ...s, bg: { a: lerpV([0.12, m[1] + 0.12, m[2] + 0.3], [0.03, m[1] + 0.05, m[2] + 0.66], g), pouce: norm(lerpV(Y, neg(X), g)), coude: [0.5, -1, 0] }, bd: { a: lerpV([-0.1, m[1] + 0.12, m[2] + 0.22], [-0.03, m[1] + 0.05, m[2] + 0.72], d), pouce: norm(lerpV(Y, X, d)), coude: [-0.5, -1, 0] } };
}, { cycle: true, duree: 1.1, vue: 34, erreurs: ["epaules"] });
export const nage = (t: "crawl" | "dos" | "brasse" | "papillon"): Mouvement => assembler((u) => {
  const a = u * Math.PI * 2;
  const surDos = t === "dos";
  const ond = t === "papillon" ? Math.sin(a) * 12 : 0;
  const s = debout({ bassin: [0, 0.55 + (t === "papillon" ? 0.05 * Math.sin(a) : 0), 0], r: [surDos ? -88 : 88 - ond * 0.5, 0, t === "crawl" || surDos ? 22 * Math.sin(a) : 0], dos: [ond, 0, 0], cou: [surDos ? 6 : -10, 0, 0] });
  const bat = Math.sin(a * 3) * 13;
  const j = (k: number): Jambe => t === "brasse" ? (() => { const v = allerRetour(u + 0.1); return { ha: [lerp(2, 52, v), lerp(4, 34, v), 0], pli: lerp(4, 118, v), chev: 46 }; })() : t === "papillon" ? { ha: [6 + 16 * Math.sin(a * 2), 2, 0], pli: 14 + 14 * Math.max(0, Math.sin(a * 2 + 1)), chev: 58 } : { ha: [2 + k * bat, 2, 0], pli: 10, chev: 58 };
  const br = (k: 1 | -1, p: number): Bras => { const c = Math.cos(p), z = Math.sin(p); return levier(s, [0.16 + (t === "papillon" ? 0.55 * Math.max(0, -z) : 0), c, surDos ? z : z], surDos ? [0, 1, 0] : [0, 1, 0.1], z < 0 ? (t === "crawl" ? 62 * -z : 12) : 28 * z + 6, [0, 0.2, 1], { droit: k < 0, poing: 0.05 }); };
  if (t === "brasse") { const v = allerRetour(u); return { ...s, jg: j(1), jd: j(-1), ...leviers(s, norm([lerp(0.08, 0.85, Math.sin(Math.PI * Math.min(1, v * 1.2))), lerp(1, -0.1, v), 0.35 * v + 0.05]), [-1, 0, 0.4], lerp(4, 78, v), [0, 0, 1], { poing: 0.05 }) }; }
  return { ...s, jg: j(1), jd: j(-1), bg: br(1, surDos ? -a : a), bd: br(-1, (surDos ? -a : a) + (t === "papillon" ? 0 : Math.PI)) };
}, { cycle: true, duree: t === "brasse" ? 2 : 1.8, vue: 68, haut: 22, zoom: 1.05, erreurs: [], fixe: [boite([0, 0.45, 0], [2.4, 0.01, 3.2], "eau")] });

// --- Mobilité et étirements -------------------------------------------------------------------
export type Etirement = "ischios" | "quadriceps" | "pecs" | "chien" | "enfant" | "flechisseur" | "9090" | "livre" | "spiderman" | "cheville" | "cercles-bras" | "cercles-hanches" | "passes-baton" | "mur-epaules" | "poignets" | "nuque" | "epaules-roulees" | "bassin-assis" | "adducteurs" | "squat-debout" | "thoracique-rouleau" | "cobra" | "sirene" | "sol-mur" | "chevilles-assis" | "elastique-epaules" | "talons-pointes" | "charniere" | "prying";
export const mobilite = (t: Etirement): Mouvement => {
  const spec = (u0: number): Spec => {
    const u = allerRetour(u0);
    switch (t) {
      case "flechisseur": case "cheville": {
        const av = t === "cheville" ? lerp(0, 0.14, u) : lerp(0, 0.16, u);
        const s = debout({ bassin: [0, 0.545 - (t === "cheville" ? 0 : 0.05 * u), av], r: [t === "cheville" ? 8 : -4, 0, 0], jg: { a: [0.11, CHEVILLE, t === "cheville" ? 0.36 : 0.46], cap: 3 }, jd: { ...surPointe(-0.11, -0.42, 62, 2), genou: [0, -0.4, 1] } });
        return { ...s, ...deux({ a: add(lerpV([0.13, 0.62, 0.4], [0.13, 0.6, 0.56], u), [0, 0, 0]), doigts: [0, -0.6, 0.8], paume: [0, -0.8, -0.6], coude: [0.8, 0, -0.6], poing: 0.2 }), bd: { a: surBassin(s, [-0.19, 1.04, 0.03]), pouce: [0.3, 0.2, -0.9], coude: [-1, 0, -0.5], poing: 0.3 } };
      }
      case "spiderman": {
        const s = debout({ bassin: [0, 0.42, -0.24], r: [70, 0, 0], dos: [0, 0, lerp(0, 58, u)], jg: { a: [0.27, CHEVILLE, 0.2], cap: 8, genou: [0.4, 1, 0.4] }, jd: { ...surPointe(-0.1, -0.98, 58, 2), genou: [0, -0.4, 1] } });
        const e = surThorax(s, EP);
        return { ...s, bg: { a: lerpV([0.1, 0.02, 0.3], add(e, [0.1, 0.6, 0]), u), doigts: norm(lerpV(Zv, Y, u)), paume: norm(lerpV(neg(Y), Zv, u)), coude: [0.6, 0, -1], poing: 0 }, bd: paume(-0.18, 0.28) };
      }
      case "9090": {
        const a = onde(u0);
        const s = debout({ bassin: [0, 0.14, 0], r: [-16, 0, 0], dos: [6, 0, 26 * a], jg: { a: [0.34 - 0.3 * a, 0.09, 0.42], cap: 0, genou: [0.2 + a * 1.4, 1.2 - Math.abs(a) * 1.05, 0.25] }, jd: { a: [-0.34 - 0.3 * a, 0.09, 0.42], cap: 0, genou: [-0.2 + a * 1.4, 1.2 - Math.abs(a) * 1.05, 0.25] } });
        return { ...s, ...deux({ a: [0.24, 0.02, -0.34], doigts: [0.4, 0, -1], paume: neg(Y), coude: [0.4, 0.2, -1], poing: 0 }) };
      }
      case "livre": {
        const s = debout({ bassin: [0, 0.17, 0], r: [0, 0, -90], dos: [0, 0, lerp(0, 74, u)], cou: [0, 6, lerp(0, 24, u)], ...jambes({ ha: [84, 0, 0], pli: 88, chev: 14 }) });
        const g = lerp(0, 1, u);
        const e = surThorax(s, EP);
        return { ...s, bg: { a: add(e, norm([0, Math.sin(g * Math.PI) * 0.9 + 0.02, Math.cos(g * Math.PI)]).map((v) => v * 0.55) as V), doigts: norm([0, Math.sin(g * Math.PI), Math.cos(g * Math.PI)]), paume: norm([0, -Math.cos(g * Math.PI), Math.sin(g * Math.PI)]), coude: [-1, 0, 0], poing: 0 }, bd: { a: [-0.46, 0.05, 0.56], doigts: Zv, paume: Y, coude: [-1, 0, 0], poing: 0 } };
      }
      case "ischios": {
        const s = debout({ bassin: [0, 0.93, -0.06], r: [lerp(16, 52, u), 0, 0], dos: [4, 0, 0], cou: [-14, 0, 0], jg: { a: [0.1, 0.62, 0.62], pointe: -34, cap: 2 }, jd: { a: [-0.1, CHEVILLE, 0], cap: 4 } });
        return { ...s, ...deux({ a: lerpV([0.16, 0.86, 0.36], [0.14, 0.76, 0.5], u), doigts: [0, -0.4, 1], paume: neg(Y), coude: [0.8, 0, -0.6], poing: 0.1 }) };
      }
      case "quadriceps": {
        const s = debout({ jd: { a: [-0.06, CHEVILLE, 0], cap: 4 }, jg: { ha: [lerp(6, -14, u), 1, 0], pli: 128, chev: 40 } });
        return { ...s, bg: { a: [0.12, 0.88, -0.24], pouce: X, coude: [0.6, 0, -1], poing: 0.7 }, bd: { ep: [84, 6, 0], pli: 6, poing: 0.1 } };
      }
      case "pecs": case "mur-epaules": case "sol-mur": {
        if (t === "pecs") { const s = debout({ bassin: [0, DEBOUT - 0.02, lerp(0, 0.1, u)], r: [4, 0, 0], jg: { a: [0.12, CHEVILLE, 0.24], cap: 4 }, jd: surPointe(-0.12, -0.2, 20, 4) }); return { ...s, ...deux({ a: [0.5, 1.62, 0.0], doigts: Y, paume: Zv, coude: [1, -1, -0.3], poing: 0 }) }; }
        const s = debout({ bassin: [0, t === "sol-mur" ? 0.86 : 0.9, 0], ...pieds(0.13, t === "sol-mur" ? 0.3 : 0.16, 6), scap: [lerp(-4, 14, u), -8] });
        const y = lerp(1.44, 1.86, u);
        return { ...s, ...deux({ a: [lerp(0.44, 0.27, u), y, -0.07], doigts: Y, paume: Zv, coude: [1, -0.8, -0.1], poing: 0 }) };
      }
      case "enfant": case "adducteurs": {
        const g = t === "adducteurs" ? 0.36 : 0.16;
        const s = debout({ bassin: [0, lerp(0.5, 0.3, u), lerp(-0.18, -0.4, u)], r: [lerp(88, 96, u), 0, 0], dos: [lerp(0, 18, u), 0, 0], cou: [-6, 0, 0], ...jambes({ a: [g * 0.9, 0.11, -0.62], pointe: 78, genou: [g * 1.4, -1, 0.7] }) });
        return { ...s, ...deux({ a: [0.2, 0.02, 0.56], doigts: Zv, paume: neg(Y), coude: [0.8, 0.2, 0], poing: 0 }) };
      }
      case "cercles-bras": { const a = u0 * 360; const s = debout(); return { ...s, ...leviers(s, [0.22, -Math.cos(a * RAD), Math.sin(a * RAD)], [0, 0, 1], 6, [0, 0, 1], { poing: 0.1 }) }; }
      case "passes-baton": { const a = lerp(24, 214, u); const s = debout(); return { ...s, ...leviers(s, [0.72, -Math.cos(a * RAD), Math.sin(a * RAD)], [0, 0, 1], 4, neg(X)) }; }
      case "elastique-epaules": { const s = debout(); return { ...s, ...leviers(s, norm([lerp(0.05, 1, u), 0.0, lerp(1, 0.04, u)]), [0, 0, 1], 6, Y) }; }
      case "cercles-hanches": { const a = u0 * 2 * Math.PI; const s = debout({ bassin: [0.09 * Math.sin(a), 0.94, 0.08 * Math.cos(a)], r: [-10 * Math.cos(a), 0, 9 * Math.sin(a)], dos: [8 * Math.cos(a), -9 * Math.sin(a), 0], ...pieds(0.19, 0, 10) }); return { ...s, bg: surHanche(s, 1), bd: surHanche(s) }; }
      case "poignets": { const s = debout({ bassin: [0, ASSISE + 0.115, 0], ...jambes({ a: [0.17, CHEVILLE, 0.4], cap: 6 }) }); const f = lerp(-62, 62, u) * RAD; return { ...s, bg: { a: [0.1, 1.0, 0.56], doigts: norm([-0.2, Math.sin(f), Math.cos(f)]), paume: norm([0, -Math.cos(f), Math.sin(f)]), coude: [0.6, -1, 0], poing: 0 }, bd: { a: [0.0, 1.0 + Math.sin(f) * 0.08, 0.6], pouce: [0.3, 1, 0], coude: [-1, -0.6, 0], poing: 0.5 } }; }
      case "nuque": { const s = debout({ bassin: [0, ASSISE + 0.115, 0], cou: [0, 34 * onde(u0), 0], ...jambes({ a: [0.17, CHEVILLE, 0.4], cap: 6 }) }); return { ...s, ...deux({ a: [0.16, 0.7, 0.3], doigts: Zv, paume: neg(Y), coude: [0.8, 0, -0.6], poing: 0.1 }) }; }
      case "epaules-roulees": { const a = u0 * 2 * Math.PI; const s = debout({ bassin: [0, ASSISE + 0.115, 0], scap: [16 + 18 * Math.cos(a), -18 * Math.sin(a)], ...jambes({ a: [0.17, CHEVILLE, 0.4], cap: 6 }) }); return { ...s, ...deux({ a: [0.17, 0.7, 0.28], doigts: Zv, paume: neg(Y), coude: [0.8, 0, -0.6], poing: 0.1 }) }; }
      case "bassin-assis": { const a = onde(u0); const s = debout({ bassin: [0, ASSISE + 0.115, 0], r: [12 * a, 0, 0], dos: [-20 * a, 0, 0], ...jambes({ a: [0.17, CHEVILLE, 0.4], cap: 6 }) }); return { ...s, bg: surHanche(s, 1), bd: surHanche(s) }; }
      case "chevilles-assis": { const a = u0 * 2 * Math.PI; const s = debout({ bassin: [0, ASSISE + 0.115, 0], jd: { a: [-0.14, CHEVILLE, 0.4], cap: 4 }, jg: { a: [0.14, 0.34, 0.72], pointe: 26 * Math.cos(a), cap: 24 * Math.sin(a) } }); return { ...s, ...deux({ a: [0.24, ASSISE + 0.02, -0.02], pouce: Zv, coude: [0.6, 0.2, -1], poing: 0.4 }) }; }
      case "thoracique-rouleau": { const s = dos({ bassin: [0, 0.2, 0], r: [lerp(-70, -84, u), 0, 0], dos: [lerp(10, -30, u), 0, 0], ...jambes({ a: [0.15, CHEVILLE, 0.4], genou: [0.1, 1, 0.1] }) }); return { ...s, ...deux({ ep: [108, 30, 0], pli: 140, poing: 0.1 }) }; }
      case "sirene": { const s = debout({ bassin: [0, 0.13, 0], dos: [0, lerp(-6, 42, u), 0], jg: { a: [-0.18, 0.09, 0.22], genou: [0.9, 0.1, 0.8] }, jd: { a: [-0.38, 0.09, -0.24], genou: [-0.4, 0.1, 0.8] } }); const d = surThorax(s, [-EP[0], EP[1], EP[2]]); return { ...s, bg: { a: [0.56, 0.02, 0.0], doigts: [1, 0, 0.2], paume: neg(Y), coude: [0.6, 0.4, -0.6], poing: 0 }, bd: { a: add(d, mul(norm([lerp(-0.1, 0.8, u), 1, 0]), 0.56)), doigts: norm([lerp(-0.1, 0.8, u), 1, 0]), paume: [0.3, -0.1, 1], coude: [-1, 0, 0], poing: 0 } }; }
      case "squat-debout": { const s = equilibrer(debout({ bassin: [0, lerp(0.8, 0.36, u), 0], r: [lerp(88, 18, u), 0, 0], dos: [lerp(40, 6, u), 0, 0], ...pieds(0.2, 0, 20) }), [0, 1.2, 0], 0.14); return { ...s, ...deux({ a: [0.21, 0.09, 0.2], pouce: [0.3, 0, -1], coude: [-0.4, 0.4, 0.3], poing: 0.5 }) }; }
      case "talons-pointes": { const g = course({ marche: true, pointes: true }).spec(u0); return g; }
      case "charniere": { const s = equilibrer(debout({ bassin: [0, 0.9, 0], r: [lerp(2, 66, u), 0, 0], cou: [-16 * u, 0, 0] }), [0, 1.43, 0], 0.32 * u); return { ...s, bg: { a: surThorax(s, [0.03, 1.55, -0.13]), pouce: dirThorax(s, Y), coude: dirThorax(s, [1, 0.6, 0]) }, bd: { a: surBassin(s, [-0.02, 1.02, -0.14]), pouce: dirThorax(s, Y), coude: dirThorax(s, [-1, -0.2, -0.4]) } }; }
      case "prying": { const a = onde(u0); const s = equilibrer(debout({ bassin: [0.05 * a, 0.36, 0], r: [16, 0, 4 * a], ...pieds(0.24, 0, 28) }), [0, 1.36, 0.08], 0.05); return { ...s, ...(PORTS.gobletKB as Port).bras(s, 0) }; }
      default: return debout();
    }
  };
  const assis = t === "poignets" || t === "nuque" || t === "epaules-roulees" || t === "bassin-assis" || t === "chevilles-assis";
  const mat = t === "9090" || t === "livre" || t === "enfant" || t === "adducteurs" || t === "spiderman" || t === "flechisseur" || t === "sirene" || t === "thoracique-rouleau";
  const m: Partial<Mouvement> = {
    cycle: true, duree: t === "talons-pointes" ? 1.3 : t === "squat-debout" ? 4 : 3.6, vue: t === "cheville" ? 112 : t === "9090" || t === "nuque" || t === "sirene" || t === "cercles-hanches" || t === "livre" ? 20 : t === "elastique-epaules" ? 24 : 58, haut: t === "9090" ? 24 : t === "livre" ? 30 : 12, erreurs: [],
    fixe: [...(assis ? siege(ASSISE, 0, 0) : []), ...(mat ? (t === "livre" ? [boite([0, 0.004, 0], [2, 0.008, 1.3], "tapis") as Piece] : tapis(0)) : []), ...(t === "ischios" ? caisson([0.1, 0.53, 0.72], [0.4, 0.53, 0.3]) : []), ...(t === "cheville" ? [boite([0, 1, 0.66], [1.3, 2, 0.05], "mur") as Piece] : []), ...(t === "mur-epaules" || t === "sol-mur" ? [boite([0, 1.1, -0.17], [1.5, 2.2, 0.05], "mur") as Piece] : []), ...(t === "pecs" ? [-1, 1].map((k) => tube([k * 0.52, 0, -0.05], [k * 0.52, 2.2, -0.05], 0.045, "mur")) : []), ...(t === "thoracique-rouleau" ? [tube([-0.26, 0.075, -0.32], [0.26, 0.075, -0.32], 0.075, "bleu")] : [])],
    ...(t === "passes-baton" || t === "charniere" ? { mobile: { baton: [tube(t === "charniere" ? [0, -0.75, 0] : [-0.95, 0, 0], t === "charniere" ? [0, 0.5, 0] : [0.95, 0, 0], 0.012, "bois")] }, ...(t === "charniere" ? { suite: (_p, _u, s) => ({ o: { baton: pose(surThorax(s, [0, 1.3, -0.135]), euler([s.r[0], 0, 0])) } }) } : { tenu: { baton: "GD" as const } }) } : {}),
    ...(t === "elastique-epaules" ? { suite: (p) => ({ c: [{ pts: [p.pts.priseG!, p.pts.priseD!], r: 0.009, m: "accent" as const }] }) } : {}),
  };
  if (t === "prying") { const g: Port = PORTS.gobletKB; Object.assign(m, g.m, { suite: (p: Pose, _u: number, s: Spec) => ({ o: g.o!(s, p) }) }); }
  return assembler(spec, m);
};

// --- Sangles de suspension --------------------------------------------------------------------
export type Suspension = "rowing" | "rowing-une" | "visage" | "curl" | "curl-une" | "curl-pronation" | "y" | "t" | "w" | "i" | "presse" | "presse-une" | "ecarte" | "triceps" | "split" | "horloge" | "puissance" | "scarecrow";
/** Corps incliné, gainé, mains dans les sangles. */
export const suspension = (t: Suspension): Mouvement => {
  const avant = t.startsWith("presse") || t === "ecarte" || t === "triceps" || t === "horloge" || t === "split";
  const anc: V = [0, 2.35, 0];
  const L = 1.345;
  const spec = (u: number): Spec => {
    if (avant) {
      // Face au sol, dos à l'ancrage : on repousse le corps.
      const a = lerp(38, 54, u);
      const zp = -0.35;
      const ep: V = [0, CHEVILLE + 0.03 + Math.cos(a * RAD) * L, zp + Math.sin(a * RAD) * L];
      let s = debout({ r: [a, 0, 0], cou: [-10, 0, 0], ...jambes(surPointe(0.12, zp, 24, 4)) });
      s = caler(s, [0, EP[1], EP[2]], ep);
      let b: Pick<Spec, "bg" | "bd">;
      if (t === "ecarte" || t === "split" || t === "horloge") b = leviers(s, norm([Math.sin(lerp(8, t === "ecarte" ? 74 : 52, u) * RAD), t === "horloge" ? 0.7 * u : 0, Math.cos(lerp(8, 74, u) * RAD)]), [0, 0.3, 1], 12, t === "ecarte" ? Y : neg(X));
      else if (t === "triceps") b = leviers(s, [0.02, lerp(0.25, 0.5, u), 0.9], [0, 1, -0.7], lerp(6, 108, u), neg(X));
      else b = leviers(s, norm([lerp(0.05, 0.75, u), lerp(0, -0.45, u), lerp(1, 0.05, u)]), norm([lerp(0, -0.3, u), 0, 1]), lerp(6, 96, u), neg(X));
      return t === "presse-une" ? { ...s, ...b, bd: surHanche(s) } : { ...s, ...b };
    }
    // Dos au sol, face à l'ancrage : on se tire vers les mains.
    const a = lerp(42, 24, u);
    const zp = 0.55;
    const ep: V = [0, CHEVILLE + Math.cos(a * RAD) * L, zp - Math.sin(a * RAD) * L];
    let s = debout({ r: [-a, 0, 0], cou: [8, 0, 0], ...jambes({ a: [0.12, CHEVILLE, zp], pointe: -a * 0.6, cap: 4 }) });
    s = caler(s, [0, EP[1], EP[2]], ep);
    let b: Pick<Spec, "bg" | "bd">;
    if (t.startsWith("curl")) b = leviers(s, [0.02, 0.12, 1], [0, 1, -0.1], lerp(6, 118, u), t === "curl-pronation" ? neg(X) : X);
    else if (t === "visage") b = leviers(s, norm([lerp(0.05, 1, u), lerp(0, 0.1, u), lerp(1, 0.02, u)]), [-0.4, 0.8, 0.6], lerp(6, 104, u), [-0.6, 0.5, 0]);
    else if (t === "y" || t === "i") b = leviers(s, norm([lerp(0.06, t === "y" ? 0.55 : 0.12, u), lerp(0.05, 1, u), lerp(1, 0.12, u)]), [0, 0, 1], 5, neg(X));
    else if (t === "t") b = leviers(s, norm([lerp(0.06, 1, u), 0.02, lerp(1, 0.04, u)]), [0, 0, 1], 6, Y);
    else if (t === "w" || t === "scarecrow") b = leviers(s, norm([lerp(0.06, 0.9, u), lerp(0, t === "w" ? -0.35 : 0, u), lerp(1, 0.05, u)]), [0, 1, 0.1], lerp(6, 84, u), [-0.3, 0.2, 0.8]);
    else b = leviers(s, norm([0.1, lerp(0.02, -0.92, u), lerp(1, -0.35, u)]), norm([0, 0.3, 1]), lerp(5, 112, u), Y);
    return t.endsWith("-une") ? { ...s, ...b, bd: surHanche(s) } : { ...s, ...b };
  };
  return assembler(spec, sangles(anc[1], avant ? -0.35 : 0.55), { vue: 62, erreurs: ["bassin", "epaules", "amplitude"], ...(t.endsWith("-une") ? { suite: (p) => ({ c: [{ pts: [[0, 2.35, avant ? -0.35 : 0.55], p.pts.priseG!], r: 0.008, m: "jaune" }] }) } : {}) });
};
/** Jambes en suspension : mains aux sangles pour l'équilibre. */
export const suspensionJambes = (t: "squat" | "squat-saut" | "squat-une" | "fente" | "fente-laterale" | "charniere" | "charniere-une" | "sprint" | "fente-croisee"): Mouvement => {
  const anc: V = [0, 2.35, 1.05];
  const spec = (u: number): Spec => {
    let s: Spec;
    const S = t === "squat-saut" ? etapes([[0, 0], [0.42, 1], [0.6, 0], [0.88, 0], [1, 0]], u) : u;
    const h = t === "squat-saut" && u > 0.58 && u < 0.9 ? Math.sin(((u - 0.58) / 0.32) * Math.PI) * 0.18 : 0;
    if (t.startsWith("squat")) s = debout({ bassin: [0, lerp(DEBOUT, 0.44, S) + h, lerp(0, -0.3, S)], r: [16 * S, 0, 0], ...(h > 0.01 ? jambes(surPointe(0.16, 0, 34 * Math.min(1, h / 0.08), 10, h)) : pieds(0.16, 0, 14)) });
    else if (t === "fente" || t === "fente-croisee") s = debout({ bassin: [0, lerp(DEBOUT, 0.52, u), lerp(0, -0.2, u)], r: [8 * u, 0, 0], jg: { a: [0.08, CHEVILLE, 0], cap: 4 }, jd: { ...surPointe(t === "fente-croisee" ? lerp(-0.1, 0.18, u) : -0.1, lerp(-0.02, -0.68, u), lerp(4, 58, u), 2), genou: [0, -0.35, 1] } });
    else if (t === "fente-laterale") s = debout({ bassin: [lerp(0, 0.26, u), lerp(0.93, 0.5, u), -0.2 * u], r: [16 * u, 0, 0], jg: { a: [0.36, CHEVILLE, 0], cap: 10 }, jd: { a: [-0.36, CHEVILLE, 0], cap: 6 } });
    else if (t === "sprint") s = debout({ bassin: [0, lerp(0.8, 0.98, u), lerp(-0.1, 0.08, u)], r: [30, 0, 0], jg: surPointe(0.09, -0.3, 30, 2), jd: { a: lerpV([-0.1, 0.16, -0.8], [-0.1, 0.7, 0.1], u), pointe: lerp(60, 10, u), genou: [0, 0, 1] } });
    else s = equilibrer(debout({ bassin: [0, lerp(DEBOUT, 0.9, u), 0], r: [70 * u, 0, 0], ...(t === "charniere-une" ? { jg: { a: [0.04, CHEVILLE, 0] as V, cap: 3 }, jd: { ha: [-6, 0, 0] as V, pli: 10, chev: 10 } } : pieds(0.12, 0, 6)) }), [0, 1.43, 0], 0.3 * u);
    if (t === "squat-une") s = { ...s, jg: { a: [0.05, CHEVILLE, 0], cap: 4 }, jd: { ha: [lerp(12, 104, u), 1, 0], pli: 6, chev: 0 } };
    if (t === "sprint") return { ...s, ...deux({ a: surThorax(s, [0.24, 1.2, 0.16]), pouce: [-1, 0, 0.2], coude: [0.6, -0.3, -1] }) };
    const m = milieuEpaules(s);
    const d = norm(sub(anc, m));
    return { ...s, ...deux({ a: add(m, [0.17, d[1] * lerp(0.36, 0.5, S) - 0.12 * (1 - S), Math.max(0.24, d[2] * lerp(0.42, 0.52, S))]), pouce: Y, coude: [0.4, -1, -0.4] }) };
  };
  return assembler(spec, sangles(2.35, t === "sprint" ? -0.6 : 1.05), { vue: 58, erreurs: ["genoux", "dos-rond", "amplitude"], ...(t === "squat-saut" ? { cycle: true, duree: 2 } : {}) });
};
