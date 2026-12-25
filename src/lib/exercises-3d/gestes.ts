import {
  barre, barreCable, barreEZ, barreHexa, boule, corde, disqueSeul, haltere, kettlebell, pileLevee,
  pileRestante, poignee, pose, sacADos, tour, type Piece, type Placement,
} from "./accessoires";
import { add, cross, dist, euler, lerp, lerpV, mul, norm, ortho, qBase, qRot, RAD, sub, type V } from "./maths";
import type { Cable, Charge, Mouvement, Tenue } from "./mouvement";
import {
  AVANT, AVANT_PIED, BRAS, CHEVILLE, dirThorax, PRISE, REPOS, surBassin, surThorax, type Bras, type Jambe, type Pose, type Spec,
} from "./squelette";

export const DEBOUT = 0.962;
export const ASSISE = 0.45;
export const EP: V = REPOS.brasG!;
/** Hauteur du bassin jambes tendues, pieds à `x` de l'axe. */
export const hauteur = (x: number) => 0.115 + Math.sqrt(0.848 ** 2 - (x - 0.095) ** 2);
export const miroir = (v: V): V => [-v[0], v[1], v[2]];
export const X: V = [1, 0, 0];
export const Y: V = [0, 1, 0];
export const Zv: V = [0, 0, 1];
export const neg = (v: V) => mul(v, -1);
/** Le bras droit, miroir du gauche. */
export const enMiroir = (b: Bras): Bras => ({
  ...b,
  ...(b.a && { a: miroir(b.a) }), ...(b.pouce && { pouce: miroir(b.pouce) }), ...(b.coude && { coude: miroir(b.coude) }),
  ...(b.doigts && { doigts: miroir(b.doigts) }), ...(b.paume && { paume: miroir(b.paume) }),
});
export const deux = (b: Bras) => ({ bg: b, bd: enMiroir(b) });
export const jambeMiroir = (j: Jambe): Jambe => ({ ...j, ...(j.a && { a: miroir(j.a) }), ...(j.genou && { genou: miroir(j.genou) }) });
export const jambes = (j: Jambe) => ({ jg: j, jd: jambeMiroir(j) });
export const pieds = (x = 0.11, z = 0, cap = 10, h = 0, extra: Partial<Jambe> = {}) =>
  jambes({ a: [x, CHEVILLE + h, z], cap, ...extra });
/** Pied gauche en appui sur l'avant-pied, talon levé de `deg`. x, z : là où serait la cheville à plat. */
export function surPointe(x: number, z: number, deg: number, cap = 5, h = 0): Jambe {
  const s = x < 0 ? -1 : 1;
  const balle = add([x, CHEVILLE + h, z], qRot(euler([0, s * cap, 0]), AVANT_PIED));
  return { a: sub(balle, qRot(euler([deg, s * cap, 0]), AVANT_PIED)), cap, pointe: deg, orteils: deg };
}
export const RELACHE: Bras = { ep: [2, 9, 0], pli: 14, poing: 0.35 };
export const debout = (o: Partial<Spec> = {}): Spec => ({
  bassin: [0, DEBOUT, 0], r: [0, 0, 0], dos: [0, 0, 0], bg: RELACHE, bd: RELACHE, ...pieds(), ...o,
});
/** Avance ou recule le bassin pour amener un point du thorax à la profondeur `z`. */
export const equilibrer = (s: Spec, point: V, z: number): Spec => ({
  ...s, bassin: [s.bassin[0], s.bassin[1], s.bassin[2] + z - surThorax(s, point)[2]],
});
/** Déplace le bassin pour amener un point du thorax exactement en `cible`. */
export const caler = (s: Spec, point: V, cible: V): Spec => ({ ...s, bassin: add(s.bassin, sub(cible, surThorax(s, point))) });
export const milieuEpaules = (s: Spec) => surThorax(s, [0, EP[1], EP[2]]);

/**
 * Un bras décrit par la direction du bras, le plan de flexion et l'angle du coude.
 * `dir` et `plan` sont donnés pour le côté gauche, dans le repère du thorax.
 */
export function levier(s: Spec, dir: V, plan: V, pli: number, pouce: V, o: { monde?: boolean; poing?: number; droit?: boolean } = {}): Bras {
  const k = o.droit ? -1 : 1;
  const cote = (v: V): V => (k < 0 ? miroir(v) : v);
  const tourner = (v: V) => (o.monde ? cote(v) : dirThorax(s, cote(v)));
  const d = norm(tourner(dir));
  const p = ortho(tourner(plan), d, Zv);
  const a = pli * RAD;
  const f = add(mul(d, Math.cos(a)), mul(p, Math.sin(a)));
  const coude = add(surThorax(s, cote(EP)), mul(d, BRAS));
  return { a: add(coude, mul(f, AVANT + PRISE)), coude: neg(p), pouce: tourner(pouce), poing: o.poing };
}
export const leviers = (s: Spec, dir: V, plan: V, pli: number, pouce: V, o: { monde?: boolean; poing?: number } = {}) => ({
  bg: levier(s, dir, plan, pli, pouce, o),
  bd: levier(s, dir, plan, pli, pouce, { ...o, droit: true }),
});
export const rot = (v: V, axe: V, deg: number): V => {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return add(add(mul(v, c), mul(cross(axe, v), s)), mul(axe, (axe[0] * v[0] + axe[1] * v[1] + axe[2] * v[2]) * (1 - c)));
};
/** Interpole entre des étapes [instant, valeur], en douceur. */
export function etapes<T extends number | number[]>(liste: [number, T][], u: number): T {
  let i = 0;
  while (i < liste.length - 2 && u > liste[i + 1]![0]) i++;
  const [t0, a] = liste[i]!, [t1, b] = liste[i + 1]!;
  const x = Math.min(1, Math.max(0, (u - t0) / (t1 - t0)));
  const t = x * x * (3 - 2 * x);
  return (typeof a === "number" ? lerp(a, b as number, t) : (a as number[]).map((v, j) => lerp(v, (b as number[])[j]!, t))) as T;
}
export const onde = (u: number, phase = 0) => Math.sin((u + phase) * Math.PI * 2);
export const allerRetour = (u: number) => (1 - Math.cos(u * Math.PI * 2)) / 2;

/** La même pose, gauche et droite échangées, de part et d'autre du plan x = `axe`. */
export const poseMiroir = (s: Spec, axe = 0): Spec => {
  const place = <T extends Bras | Jambe>(m: T): T => (m.a ? { ...m, a: add(m.a, [axe * 2, 0, 0]) } : m);
  return {
    ...s, bassin: add(miroir(s.bassin), [axe * 2, 0, 0]), r: [s.r[0], -s.r[1], -s.r[2]], dos: [s.dos[0], -s.dos[1], -s.dos[2]],
    ...(s.cou ? { cou: [s.cou[0], -s.cou[1], -s.cou[2]] as V } : {}),
    bg: place(enMiroir(s.bd)), bd: place(enMiroir(s.bg)), jg: place(jambeMiroir(s.jd)), jd: place(jambeMiroir(s.jg)),
  };
};
/** Exercice alterné : une répétition à gauche, puis la même à droite, depuis la même position de départ. */
export const alterner = (m: Mouvement): Mouvement => {
  const axe = m.spec(0).bassin[0];
  return {
    ...m, cycle: true, duree: 5.2, erreurs: m.erreurs?.filter((e) => e !== "amplitude"),
    spec: (u) => (u < 0.5 ? m.spec(allerRetour(u * 2)) : poseMiroir(m.spec(allerRetour(u * 2 - 1)), axe)),
  };
};

/** Main libre posée sur la hanche. */
export const surHanche = (s: Spec, k: 1 | -1 = -1): Bras => ({
  a: surBassin(s, [k * 0.185, 1.045, 0.03]), pouce: qRot(euler(s.r), [k * -0.35, 0.25, -0.9]), coude: qRot(euler(s.r), [k, 0.05, -0.55]), poing: 0.35,
});

// --- Charges -----------------------------------------------------------------
export const CHARGES = {
  barre: { type: "barre", min: 20, max: 260, pas: 2.5, defaut: 60, barre: 20 },
  ez: { type: "ez", min: 10, max: 80, pas: 2.5, defaut: 25, barre: 10 },
  hexa: { type: "hexa", min: 25, max: 300, pas: 5, defaut: 85, barre: 25 },
  halteres: { type: "halteres", min: 2, max: 60, pas: 1, defaut: 14 },
  kettlebell: { type: "kettlebell", min: 4, max: 48, pas: 4, defaut: 16 },
  pile: { type: "pile", min: 5, max: 80, pas: 5, defaut: 30 },
  disques: { type: "disques", min: 0, max: 300, pas: 5, defaut: 60, barre: 0 },
  lest: { type: "lest", min: 0, max: 60, pas: 2.5, defaut: 10 },
} as const satisfies Record<string, Charge>;

// --- Porter une charge -------------------------------------------------------
/** Une façon de tenir la charge pendant que les jambes travaillent. */
export interface Port {
  bras: (s: Spec, u: number) => Pick<Spec, "bg" | "bd">;
  m: Pick<Mouvement, "mobile" | "tenu" | "charge">;
  o?: (s: Spec, pose: Pose) => Record<string, Placement>;
  /** Point du thorax à garder au-dessus du milieu du pied, et inclinaison typique au squat. */
  point: V;
  penche: number;
}
const axeX = (s: Spec): V => dirThorax(s, X);
const barreEn = (s: Spec, p: V): Placement => {
  const x = axeX(s);
  const y = ortho(Y, x, Y);
  return pose(surThorax(s, p), qBase(x, y, cross(x, y)));
};
const surBarre = (s: Spec, p: V, l: number, b: Partial<Bras>, pouce = -1) => {
  const c = surThorax(s, p), x = axeX(s);
  return {
    bg: { a: add(c, mul(x, l)), pouce: mul(x, pouce), ...b, coude: dirThorax(s, b.coude ?? [0, -1, -0.4]) },
    bd: { a: add(c, mul(x, -l)), pouce: mul(x, -pouce), ...b, coude: dirThorax(s, miroir(b.coude ?? [0, -1, -0.4])) },
  };
};
/** Bras tendus vers le bas, sous les épaules. */
export const pendre = (s: Spec, x = 0.25, z = 0.02, pouce: V = Zv, l = 0.625) => {
  const g = surThorax(s, EP), d = surThorax(s, miroir(EP));
  const ec = x - EP[0];
  const bas = Math.sqrt(Math.max(0.01, l * l - ec * ec - z * z));
  return {
    bg: { a: add(g, [ec, -bas, z]), pouce, coude: [0.3, 0, -1] as V },
    bd: { a: add(d, [-ec, -bas, z]), pouce: miroir(pouce), coude: [-0.3, 0, -1] as V },
  };
};
export const HALT = { hg: haltere, hd: haltere };
export const TENU2 = { hg: "G", hd: "D" } as const satisfies Record<string, Tenue>;
const NUQUE: V = [0, 1.47, -0.1];
export const PORTS = {
  corps: {
    bras: (s, u) => leviers(s, [0.12, -Math.cos(u * 1.35), Math.sin(u * 1.35)], Y, 14, [0, 0.4, 1], { poing: 0.2, monde: true }),
    m: {}, point: [0, 1.2, 0], penche: 34,
  },
  hanches: { bras: (s) => ({ bg: surHanche(s, 1), bd: surHanche(s) }), m: {}, point: [0, 1.25, 0], penche: 22 },
  nuque: { bras: () => deux({ ep: [70, 95, 0], pli: 138, poing: 0.2 }), m: {}, point: [0, 1.3, 0], penche: 30 },
  barreDos: {
    bras: (s) => surBarre(s, NUQUE, 0.37, { coude: [0.35, -1, -0.45] }),
    m: { mobile: { barre }, charge: CHARGES.barre }, o: (s) => ({ barre: barreEn(s, NUQUE) }), point: [0, 1.46, -0.1], penche: 36,
  },
  barreFront: {
    bras: (s) => surBarre(s, [0, 1.45, 0.09], 0.27, { coude: [0.35, -1, 0.35], poing: 0.8 }),
    m: { mobile: { barre }, charge: CHARGES.barre }, o: (s) => ({ barre: barreEn(s, [0, 1.45, 0.09]) }), point: [0, 1.44, 0.07], penche: 20,
  },
  zercher: {
    bras: () => deux({ ep: [32, 4, 0], pli: 118, pro: 40 }),
    m: { mobile: { barre }, charge: CHARGES.barre }, o: (s) => ({ barre: barreEn(s, [0, 1.17, 0.175]) }), point: [0, 1.2, 0.14], penche: 24,
  },
  barreHaut: {
    bras: (s) => {
      const c = add(milieuEpaules(s), [0, 0.545, -0.03]);
      return deux({ a: add(c, [0.46, 0, 0]), pouce: neg(X), coude: [1, 0, -0.2] });
    },
    m: { mobile: { barre }, tenu: { barre: "GD" }, charge: { ...CHARGES.barre, defaut: 40 } }, point: [0, 1.45, -0.02], penche: 28,
  },
  halteres: { bras: (s) => pendre(s, 0.27), m: { mobile: HALT, tenu: TENU2, charge: CHARGES.halteres }, point: [0, 1.4, 0], penche: 36 },
  halteresEpaules: {
    bras: (s) => {
      const p = (k: number) => surThorax(s, [k * 0.2, 1.485, 0.075]);
      return { bg: { a: p(1), pouce: dirThorax(s, neg(Zv)), coude: [0.2, -0.6, 1] as V }, bd: { a: p(-1), pouce: dirThorax(s, neg(Zv)), coude: [-0.2, -0.6, 1] as V } };
    },
    m: { mobile: HALT, tenu: TENU2, charge: CHARGES.halteres }, point: [0, 1.42, 0.05], penche: 20,
  },
  goblet: {
    bras: (s) => {
      const p = (k: number) => surThorax(s, [k * 0.062, 1.315, 0.205]);
      return { bg: { a: p(1), pouce: dirThorax(s, [0, 0.15, -1]), coude: dirThorax(s, [0.5, -1, 0]), poing: 0.4 }, bd: { a: p(-1), pouce: dirThorax(s, [0, 0.15, -1]), coude: dirThorax(s, [-0.5, -1, 0]), poing: 0.4 } };
    },
    m: { mobile: { hg: haltere }, charge: { ...CHARGES.halteres, defaut: 20 } },
    o: (s) => ({ hg: pose(surThorax(s, [0, 1.25, 0.215]), qBase(dirThorax(s, Y), dirThorax(s, neg(X)), dirThorax(s, Zv))) }),
    point: [0, 1.36, 0.08], penche: 20,
  },
  gobletKB: {
    bras: (s) => {
      const p = (k: number) => surThorax(s, [k * 0.062, 1.3, 0.2]);
      return { bg: { a: p(1), pouce: dirThorax(s, [-0.2, 1, -0.4]), coude: dirThorax(s, [0.5, -1, 0]) }, bd: { a: p(-1), pouce: dirThorax(s, [0.2, 1, -0.4]), coude: dirThorax(s, [-0.5, -1, 0]) } };
    },
    m: { mobile: { kb: kettlebell }, charge: CHARGES.kettlebell },
    o: (s) => ({ kb: pose(surThorax(s, [0, 1.345, 0.2]), qBase(axeX(s), dirThorax(s, Y), dirThorax(s, Zv))) }),
    point: [0, 1.36, 0.08], penche: 20,
  },
  kettlebells: { bras: (s) => pendre(s, 0.29), m: { mobile: { hg: kettlebell, hd: kettlebell }, tenu: { hg: "KG", hd: "KD" }, charge: CHARGES.kettlebell }, point: [0, 1.4, 0], penche: 36 },
  halteresHaut: {
    bras: (s) => {
      const c = add(milieuEpaules(s), [0, 0.565, -0.02]);
      return deux({ a: add(c, [0.3, 0, 0]), pouce: neg(X), coude: [1, 0, -0.2] });
    },
    m: { mobile: HALT, tenu: TENU2, charge: { ...CHARGES.halteres, defaut: 10 } }, point: [0, 1.45, -0.02], penche: 24,
  },
  sac: {
    bras: (s) => pendre(s, 0.06, 0.06, [0.4, 0, 1]),
    m: { mobile: { sac: sacADos() }, charge: { ...CHARGES.lest, defaut: 10, max: 30 } },
    o: (_s, p) => ({ sac: pose(add(lerpV(p.pts.priseG!, p.pts.priseD!, 0.5), [0, -0.2, 0])) }), point: [0, 1.4, 0], penche: 36,
  },
  disque: {
    bras: (s) => {
      const p = (k: number) => surThorax(s, [k * 0.17, 1.28, 0.2]);
      return { bg: { a: p(1), pouce: dirThorax(s, Y), coude: dirThorax(s, [0.6, -1, 0]) }, bd: { a: p(-1), pouce: dirThorax(s, Y), coude: dirThorax(s, [-0.6, -1, 0]) } };
    },
    m: { mobile: { dq: disqueSeul }, tenu: { dq: "GD" }, charge: { ...CHARGES.lest, min: 2.5, max: 25 } }, point: [0, 1.36, 0.08], penche: 22,
  },
} as const satisfies Record<string, Port>;
export type NomPort = keyof typeof PORTS;

// --- Câbles et élastiques -----------------------------------------------------
type Prises = "poignee" | "poignees" | "barre" | "corde" | "triangle" | "cheville";
/** Relie la ou les mains (ou une cheville) à des tours à poulie, pile comprise. */
export function cables(
  tours: { p: V; dir: V; main?: "G" | "D" | "GD"; de?: string }[],
  prise: Prises, o: { largeur?: number; sansTour?: boolean; charge?: Partial<Charge>; decor?: Piece[] } = {},
): Pick<Mouvement, "fixe" | "mobile" | "tenu" | "suite" | "charge"> {
  const fixe: Piece[] = [...(o.decor ?? [])];
  const mobile: NonNullable<Mouvement["mobile"]> = {};
  const tenu: Record<string, Tenue> = {};
  const piles: V[] = [];
  tours.forEach((t, i) => {
    if (o.sansTour) return;
    const r = tour(t.p, t.dir);
    fixe.push(...r.fixe);
    piles.push(r.pile);
    const l = norm([-t.dir[2], 0, t.dir[0]]);
    mobile["pile" + i] = (kg) => pileLevee(kg, l);
    mobile["pileFixe" + i] = (kg) => pileRestante(kg, l);
    if (prise === "poignee" || prise === "poignees") {
      mobile["prise" + i] = poignee();
      tenu["prise" + i] = t.main === "D" ? "D" : t.main === "GD" ? "GD" : "G";
    }
  });
  if (prise === "barre" || prise === "triangle") {
    mobile.prise = barreCable(o.largeur ?? 0.3);
    tenu.prise = "GD";
  }
  if (prise === "corde") {
    mobile.prise = corde();
  }
  let repos: number[] | null = null;
  const bout = (p: Pose, t: (typeof tours)[number]): V =>
    t.de ? p.pts[t.de]! : t.main === "GD" ? lerpV(p.pts.priseG!, p.pts.priseD!, 0.5) : p.pts[t.main === "D" ? "priseD" : "priseG"]!;
  const mv: Pick<Mouvement, "fixe" | "mobile" | "tenu" | "suite" | "charge"> = {
    fixe, mobile, tenu, charge: { ...CHARGES.pile, ...o.charge },
    suite: (p) => {
      const c: Cable[] = [];
      const objets: Record<string, Placement> = {};
      const longueurs = tours.map((t) => dist(t.p, bout(p, t)));
      // Le premier calcul (u = 0) fixe la longueur de repos du câble.
      repos ??= longueurs;
      repos = repos.map((r, i) => Math.min(r, longueurs[i]!));
      tours.forEach((t, i) => {
        const b = bout(p, t);
        if (prise === "corde") {
          // Le nœud est tiré vers la poulie, les deux brins vont aux mains.
          const noeud = add(b, mul(norm(sub(t.p, b)), 0.13));
          objets.prise = pose(noeud);
          c.push({ pts: [t.p, noeud] }, { pts: [p.pts.priseG!, noeud, p.pts.priseD!], r: 0.012, m: "bois" });
        } else c.push({ pts: [t.p, b] });
        if (!o.sansTour) {
          const leve = Math.max(0, longueurs[i]! - repos![i]!);
          objets["pile" + i] = pose([piles[i]![0], 0.02 + Math.min(leve, 1.3), piles[i]![2]]);
          objets["pileFixe" + i] = pose(piles[i]!);
          c.push({ pts: [[piles[i]![0], 0.74 + Math.min(leve, 1.3), piles[i]![2]], [piles[i]![0], 2.12, piles[i]![2]]] });
        }
      });
      return { o: objets, c };
    },
  };
  return mv;
}
/** Élastique : un trait souple entre un ancrage et les mains (ou un autre point). */
export const elastique = (chemin: (p: Pose) => V[][]): Pick<Mouvement, "suite"> => ({
  suite: (p) => ({ c: chemin(p).map((pts) => ({ pts, r: 0.009, m: "accent" as const })) }),
});
export const sangles = (y = 2.3, z = 0, ou: "mains" | "pieds" = "mains", x = 0.1): Pick<Mouvement, "suite" | "fixe"> => ({
  fixe: [{ t: "tube", a: [-0.5, y, z], b: [0.5, y, z], r: 0.03, m: "cadre" }],
  suite: (p) => ({
    c: (["G", "D"] as const).map((c) => ({
      pts: [[c === "G" ? x / 2 : -x / 2, y, z], p.pts[(ou === "mains" ? "prise" : "avantPied") + c]!], r: 0.008, m: "jaune" as const,
    })),
  }),
});
export const GENERATEURS = { barre, barreEZ, barreHexa, haltere, kettlebell, disqueSeul, boule };

/** Assemble plusieurs morceaux de mouvement ; les pièces et suites s'additionnent. */
export function assembler(spec: Mouvement["spec"], ...morceaux: Partial<Mouvement>[]): Mouvement {
  const m: Mouvement = { spec };
  const suites = morceaux.map((x) => x.suite).filter((f): f is NonNullable<Mouvement["suite"]> => Boolean(f));
  for (const x of morceaux)
    Object.assign(m, x, {
      fixe: [...(m.fixe ?? []), ...(x.fixe ?? [])],
      mobile: { ...m.mobile, ...x.mobile },
      tenu: { ...m.tenu, ...x.tenu },
    });
  m.spec = spec;
  if (suites.length)
    m.suite = (p, u, s) => suites.map((f) => f(p, u, s)).reduce((a, b) => ({ o: { ...a.o, ...b.o }, c: [...(a.c ?? []), ...(b.c ?? [])] }));
  return m;
}
/** Applique un port de charge à un mouvement de jambes. */
export function avecPort(nom: NomPort, corps: (u: number, port: Port) => Spec, ...reste: Partial<Mouvement>[]): Mouvement {
  const port: Port = PORTS[nom];
  const spec = (u: number) => {
    const s = corps(u, port);
    return { ...s, ...port.bras(s, u) };
  };
  return assembler(spec, port.m, port.o ? { suite: (p, _u, s) => ({ o: port.o!(s, p) }) } : {}, ...reste);
}
