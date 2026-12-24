import {
  add, clamp, cross, dist, dot, euler, len, lerp, mul, norm, ortho, qAxe, qBase,
  QI, qInv, qMul, qRot, RAD, slerp, sub, vrille, type Q, type V,
} from "./maths";

/**
 * Le corps, en mètres. Y vers le haut, Z vers l'avant, X vers la gauche du corps.
 * Repos : debout, bras écartés à 45°, pouces vers l'avant.
 *
 * Une pose ne donne pas des angles mais des CONTACTS : où sont les mains, les
 * chevilles, le bassin. La cinématique inverse déduit coudes et genoux. C'est ce
 * qui garantit que les mains restent sur la barre et les pieds au sol.
 */
export const BRAS = 0.29;
export const AVANT = 0.26;
export const CUISSE = 0.44;
export const TIBIA = 0.415;
/** Du poignet au centre de la prise, le long de la main puis côté paume. */
export const PRISE = 0.082;
export const PAUME = 0.027;
export const CHEVILLE = 0.085;
/** Avant-pied, depuis la cheville. */
export const AVANT_PIED: V = [0.004, -0.07, 0.13];

const R2 = Math.SQRT1_2;
const DB: V = [R2, -R2, 0];
const EPAULE: V = [0.198, 1.432, -0.01];
const COUDE = add(EPAULE, mul(DB, BRAS));
const POIGNET = add(COUDE, mul(DB, AVANT));
const HANCHE: V = [0.095, 0.94, 0];

const CHAINE_BRAS = [
  "clav", "epaule", "bras", "coude", "avant", "poignet", "main", "doigts", "phal", "bout", "pouce",
] as const;
const CHAINE_JAMBE = ["fesse", "cuisse", "genou", "tibia", "pied", "orteils"] as const;
const TRONC = ["bassin", "lombes", "thorax", "cou", "tete"] as const;
export type Cote = "G" | "D";
export const OS: string[] = [
  ...TRONC,
  ...(["G", "D"] as const).flatMap((c) => [
    ...CHAINE_BRAS.map((n) => n + c),
    ...CHAINE_JAMBE.map((n) => n + c),
  ]),
];
export const INDICE: Record<string, number> = Object.fromEntries(
  OS.map((n, i) => [n, i]),
);
const GAUCHE: Record<string, V> = {
  clav: [0.03, 1.43, 0.01],
  epaule: EPAULE,
  bras: EPAULE,
  coude: COUDE,
  avant: COUDE,
  poignet: add(COUDE, mul(DB, AVANT * 0.5)),
  main: POIGNET,
  doigts: add(POIGNET, mul(DB, 0.092)),
  phal: add(POIGNET, mul(DB, 0.131)),
  bout: add(POIGNET, mul(DB, 0.156)),
  pouce: add(add(POIGNET, mul(DB, 0.03)), [0, 0, 0.03]),
  fesse: HANCHE,
  cuisse: HANCHE,
  genou: [0.1, 0.5, 0.005],
  tibia: [0.1, 0.5, 0.005],
  pied: [0.1, CHEVILLE, 0],
  orteils: add([0.1, CHEVILLE, 0], AVANT_PIED),
};
export const REPOS: Record<string, V> = {
  bassin: [0, 0.97, 0],
  lombes: [0, 1.06, -0.015],
  thorax: [0, 1.2, -0.02],
  cou: [0, 1.48, -0.02],
  tete: [0, 1.57, 0],
  ...Object.fromEntries(
    Object.entries(GAUCHE).flatMap(([n, p]) => [
      [n + "G", p],
      [n + "D", [-p[0], p[1], p[2]] as V],
    ]),
  ),
};

/** Repère d'un segment : Y remonte le segment, X est l'axe de charnière. */
const repere = (dir: V, charniere: V): Q => {
  const y = mul(dir, -1);
  const x = ortho(charniere, y, [1, 0, 0]);
  return qBase(x, y, cross(x, y));
};
const signe = (c: Cote) => (c === "G" ? 1 : -1);
const REPERE_BRAS = Object.fromEntries(
  (["G", "D"] as const).map((c) => {
    const d: V = [DB[0] * signe(c), DB[1], 0];
    return [c, { d, inv: qInv(repere(d, cross(d, [0, 0, -1]))) }];
  }),
) as Record<Cote, { d: V; inv: Q }>;
const REPERE_JAMBE = Object.fromEntries(
  (["G", "D"] as const).map((c) => {
    const cu = norm(sub(REPOS["tibia" + c]!, REPOS["cuisse" + c]!));
    const ti = norm(sub(REPOS["pied" + c]!, REPOS["tibia" + c]!));
    return [c, {
      cuisse: qInv(repere(cu, [1, 0, 0])),
      tibia: qInv(repere(ti, [1, 0, 0])),
    }];
  }),
) as Record<Cote, { cuisse: Q; tibia: Q }>;

export interface Bras {
  /** Centre de la prise (poing) ou de la paume (main à plat), dans le monde. */
  a?: V;
  /** Direction du pouce : l'axe de la barre, orienté. */
  pouce?: V;
  /** Où pointe le coude. */
  coude?: V;
  /** Main à plat : direction des doigts et de la paume. */
  doigts?: V;
  paume?: V;
  /** 0 main ouverte, 1 poing fermé. */
  poing?: number;
  /** Sans contact : [flexion, abduction, rotation] de l'épaule, puis coude et pronation. */
  ep?: V;
  pli?: number;
  pro?: number;
}
export interface Jambe {
  /** Cheville, dans le monde. */
  a?: V;
  genou?: V;
  cap?: number;
  /** Pied piqué vers le bas (positif) ou relevé. */
  pointe?: number;
  orteils?: number;
  /** Sans contact : [flexion, abduction, rotation] de hanche, genou, cheville. */
  ha?: V;
  pli?: number;
  chev?: number;
}
export interface Spec {
  bassin: V;
  /** [penché avant, tourné à gauche, incliné à gauche] */
  r: V;
  /** Rachis : [flexion, inclinaison à gauche, rotation à gauche] */
  dos: V;
  cou?: V;
  /** [élévation, avancée] des épaules, en degrés. */
  scap?: [number, number];
  bg: Bras;
  bd: Bras;
  jg: Jambe;
  jd: Jambe;
}
export interface Pose {
  p: V[];
  q: Q[];
  /** Points articulaires nommés, pour le squelette, les accessoires et les tests. */
  pts: Record<string, V>;
  /** Pire écart entre un contact demandé et atteint. */
  ecart: number;
  /** Déplacement du bassin qui rapprocherait les appuis au sol hors d'atteinte. */
  manque: V;
}

export function tronc(s: Spec) {
  const qb = euler(s.r);
  const part = (k: number): Q =>
    qMul(
      qAxe([0, 1, 0], s.dos[2] * k * RAD),
      qMul(qAxe([1, 0, 0], s.dos[0] * k * RAD), qAxe([0, 0, 1], -s.dos[1] * k * RAD)),
    );
  const bras = (q: Q, de: string, a: string) =>
    qRot(q, sub(REPOS[a]!, REPOS[de]!));
  const ql = qMul(qb, part(0.45));
  const qt = qMul(ql, part(0.55));
  const cou = s.cou ?? [0, 0, 0];
  const qc = qMul(qt, euler([cou[0] / 2, cou[2] / 2, cou[1] / 2]));
  const qh = qMul(qc, euler([cou[0] / 2, cou[2] / 2, cou[1] / 2]));
  const pl = add(s.bassin, bras(qb, "bassin", "lombes"));
  const pt = add(pl, bras(ql, "lombes", "thorax"));
  const pc = add(pt, bras(qt, "thorax", "cou"));
  const ph = add(pc, bras(qc, "cou", "tete"));
  return { qb, ql, qt, qc, qh, pb: s.bassin, pl, pt, pc, ph };
}
/** Un point (ou une direction) lié au thorax ou au bassin, exprimé au repos. */
export const surThorax = (s: Spec, p: V): V => {
  const t = tronc(s);
  return add(t.pt, qRot(t.qt, sub(p, REPOS.thorax!)));
};
export const surBassin = (s: Spec, p: V): V =>
  add(s.bassin, qRot(euler(s.r), sub(p, REPOS.bassin!)));
export const dirThorax = (s: Spec, d: V): V => qRot(tronc(s).qt, d);

/**
 * Deux segments : position de l'articulation du milieu, vers `pole`. Quand le pôle
 * s'aligne avec le membre, sa direction n'a plus de sens et l'articulation
 * claquerait d'un côté à l'autre : `secours` prend alors le relais en douceur.
 */
function deuxSegments(o: V, cible: V, l1: number, l2: number, pole: V, secours: V) {
  const v = sub(cible, o);
  const d = clamp(len(v), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995);
  const axe = len(v) < 1e-6 ? ([0, -1, 0] as V) : norm(v);
  const x = (d * d + l1 * l1 - l2 * l2) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const net = norm(pole);
  const travers = sub(net, mul(axe, dot(net, axe)));
  const e = ortho(add(travers, mul(secours, 0.6 * (1 - len(travers)))), axe, [0, 0, 1]);
  return {
    milieu: add(o, add(mul(axe, x), mul(e, h))),
    bout: add(o, mul(axe, d)),
    charniere: cross(axe, e),
  };
}

export function resoudre(s: Spec): Pose {
  const p: V[] = [];
  const q: Q[] = [];
  const pts: Record<string, V> = {};
  const poser = (nom: string, pos: V, rot: Q) => {
    p[INDICE[nom]!] = pos;
    q[INDICE[nom]!] = rot;
  };
  let ecart = 0;
  let manque: V = [0, 0, 0];
  let appuis = 0;
  const t = tronc(s);
  poser("bassin", t.pb, t.qb);
  poser("lombes", t.pl, t.ql);
  poser("thorax", t.pt, t.qt);
  poser("cou", t.pc, t.qc);
  poser("tete", t.ph, t.qh);
  Object.assign(pts, {
    bassin: t.pb, thorax: t.pt, cou: t.pc,
    tete: add(t.ph, qRot(t.qh, [0, 0.1, 0.01])),
  });

  for (const c of ["G", "D"] as const) {
    const k = signe(c);
    const b = c === "G" ? s.bg : s.bd;
    const [elev, avancee] = s.scap ?? [0, 0];
    const pc = add(t.pt, qRot(t.qt, sub(REPOS["clav" + c]!, REPOS.thorax!)));
    const versEpaule = sub(REPOS["bras" + c]!, REPOS["clav" + c]!);
    let coude: V = [0, 0, 0], poignet: V = [0, 0, 0], epaule: V = [0, 0, 0];
    let qClav = QI, qBras = QI, qAvant = QI, qMain = QI;
    let leve = 0;
    let dMain: V = qRot(t.qt, [0, -1, 0]);
    // La main dépend du coude, l'épaule de la hauteur du bras : quelques tours suffisent.
    for (let i = 0; i < 8; i++) {
      const monte = elev + 0.32 * Math.max(0, leve - 40);
      qClav = qMul(
        t.qt,
        qMul(
          qAxe([0, 1, 0], -k * avancee * RAD),
          qAxe([0, 0, 1], k * clamp(monte, -12, 42) * RAD),
        ),
      );
      epaule = add(pc, qRot(qClav, versEpaule));
      let charniere: V;
      if (b.a) {
        const pouce = norm(b.pouce ?? [0, 0, 1]);
        const plat = b.doigts && b.paume;
        const axeY: V = plat ? norm(b.doigts!) : dMain;
        const dos = plat ? mul(ortho(b.paume!, axeY, [0, -1, 0]), -1) : null;
        // Repère de la main : X = dos de la main à gauche, paume à droite.
        const x = plat ? mul(dos!, k) : cross(mul(axeY, -1), pouce);
        const paume = mul(x, -k);
        poignet = sub(
          sub(b.a, mul(axeY, plat ? 0.055 : PRISE)),
          mul(paume, plat ? 0.02 : PAUME),
        );
        const r = deuxSegments(epaule, poignet, BRAS, AVANT, b.coude ?? [0, 0, -1], qRot(t.qt, [k, 0, 0]));
        coude = r.milieu;
        charniere = r.charniere;
        if (i === 7) {
          ecart = Math.max(ecart, dist(r.bout, poignet));
          // Une main à plat, ou un corps suspendu, est un appui : le bassin doit suivre.
          if (plat || !(s.jg.a || s.jd.a)) {
            manque = add(manque, sub(poignet, r.bout));
            appuis++;
          }
        }
        poignet = r.bout;
        const avant = norm(sub(poignet, coude));
        if (!plat) dMain = ortho(avant, pouce, dMain);
        qMain = qBase(x, mul(axeY, -1), cross(x, mul(axeY, -1)));
        qMain = qMul(qMain, qInv(baseMain(c)));
      } else {
        const [fl, ab, ro] = b.ep ?? [0, 6, 0];
        const q0 = qMul(
          t.qt,
          qMul(
            qAxe([1, 0, 0], -fl * RAD),
            qMul(qAxe([0, 0, 1], k * ab * RAD), qAxe([0, 1, 0], k * ro * RAD)),
          ),
        );
        const d = qRot(q0, [0, -1, 0]);
        charniere = qRot(q0, [1, 0, 0]);
        coude = add(epaule, mul(d, BRAS));
        const a = qRot(qAxe(charniere, -(b.pli ?? 8) * RAD), d);
        poignet = add(coude, mul(a, AVANT));
      }
      const db = norm(sub(coude, epaule));
      const da = norm(sub(poignet, coude));
      qBras = qMul(repere(db, charniere), REPERE_BRAS[c].inv);
      qAvant = qMul(repere(da, charniere), REPERE_BRAS[c].inv);
      if (!b.a) qMain = qMul(qAxe(da, -k * (b.pro ?? 0) * RAD), qAvant);
      const bas = qRot(t.qt, [0, -1, 0]);
      const suivant = Math.acos(clamp(dot(db, bas), -1, 1)) / RAD;
      leve = i ? lerp(leve, suivant, 0.6) : suivant;
    }
    const demi = slerp(qClav, qBras, 0.5);
    const rel = qMul(qMain, qInv(qAvant));
    const axeAvant = norm(sub(poignet, coude));
    const tour = vrille(rel, axeAvant);
    poser("clav" + c, pc, qClav);
    poser("epaule" + c, epaule, demi);
    poser("bras" + c, epaule, qBras);
    poser("coude" + c, coude, slerp(qBras, qAvant, 0.5));
    poser("avant" + c, coude, qAvant);
    const qPoignet = qMul(slerp(QI, tour, 0.6), qAvant);
    poser("poignet" + c, add(coude, mul(axeAvant, AVANT / 2)), qPoignet);
    poser("main" + c, poignet, qMain);
    const f = b.poing ?? (b.a && !b.paume ? 1 : 0.18);
    const relMain = (n: string) =>
      add(poignet, qRot(qMain, sub(REPOS[n + c]!, REPOS["main" + c]!)));
    // Flexion des doigts vers la paume, autour de l'axe du pouce.
    const plie = (deg: number) => qAxe([0, 0, 1], -k * deg * RAD);
    const qDoigts = qMul(qMain, plie(f * 72)), qPhal = qMul(qDoigts, plie(f * 96));
    const pDoigts = relMain("doigts");
    poser("doigts" + c, pDoigts, qDoigts);
    const pPhal = add(pDoigts, qRot(qDoigts, sub(REPOS["phal" + c]!, REPOS["doigts" + c]!)));
    poser("phal" + c, pPhal, qPhal);
    poser("bout" + c, add(pPhal, qRot(qPhal, sub(REPOS["bout" + c]!, REPOS["phal" + c]!))), qMul(qPhal, plie(f * 58)));
    // Le pouce s'oppose : il passe sous la barre et vient se poser sur les doigts repliés.
    const versMain = (long: number, paume: number, z: number): V =>
      norm([k * R2 * (long - paume), -R2 * (long + paume), z]);
    const ouvert = versMain(0.92, 0.15, 0.38), ferme = versMain(0.52, 0.76, -0.4);
    const opposition = qAxe(norm(cross(ouvert, ferme)), f * Math.acos(clamp(dot(ouvert, ferme), -1, 1)));
    poser("pouce" + c, relMain("pouce"), qMul(qMain, opposition));
    const paumeMonde = qRot(qMain, mul([R2, R2, 0].map((v, i) => (i ? v : v * k)) as V, -1));
    const dirMain = qRot(qMain, REPERE_BRAS[c].d);
    pts["epaule" + c] = epaule;
    pts["coude" + c] = coude;
    pts["poignet" + c] = poignet;
    pts["prise" + c] = b.paume
      ? add(add(poignet, mul(dirMain, 0.055)), mul(paumeMonde, 0.02))
      : add(add(poignet, mul(dirMain, PRISE)), mul(paumeMonde, PAUME));
    pts["pouceDir" + c] = qRot(qMain, [0, 0, 1]);
    pts["mainDir" + c] = dirMain;
    pts["paumeDir" + c] = paumeMonde;

    const j = c === "G" ? s.jg : s.jd;
    const hanche = add(t.pb, qRot(t.qb, sub(REPOS["cuisse" + c]!, REPOS.bassin!)));
    let genou: V, cheville: V, charn: V, qPied: Q;
    if (j.a) {
      const cap = k * (j.cap ?? 8);
      const pole = j.genou ?? qRot(qAxe([0, 1, 0], cap * RAD), [0, 0, 1]);
      const r = deuxSegments(hanche, j.a, CUISSE, TIBIA, pole, qRot(t.qb, [0, 0, 1]));
      ecart = Math.max(ecart, dist(r.bout, j.a));
      manque = add(manque, sub(j.a, r.bout));
      appuis++;
      genou = r.milieu;
      cheville = r.bout;
      charn = mul(r.charniere, -1);
      qPied = euler([j.pointe ?? 0, cap, 0]);
    } else {
      const [fl, ab, ro] = j.ha ?? [0, 3, 0];
      const q0 = qMul(
        t.qb,
        qMul(
          qAxe([1, 0, 0], -fl * RAD),
          qMul(qAxe([0, 0, 1], k * ab * RAD), qAxe([0, 1, 0], k * ro * RAD)),
        ),
      );
      const d = qRot(q0, [0, -1, 0]);
      charn = qRot(q0, [1, 0, 0]);
      genou = add(hanche, mul(d, CUISSE));
      const ti = qRot(qAxe(charn, (j.pli ?? 4) * RAD), d);
      cheville = add(genou, mul(ti, TIBIA));
      qPied = qMul(
        qMul(repere(ti, charn), REPERE_JAMBE[c].tibia),
        qAxe([1, 0, 0], (j.chev ?? 20) * RAD),
      );
    }
    const dc = norm(sub(genou, hanche));
    const dt = norm(sub(cheville, genou));
    const qCuisse = qMul(repere(dc, charn), REPERE_JAMBE[c].cuisse);
    const qTibia = qMul(repere(dt, charn), REPERE_JAMBE[c].tibia);
    poser("fesse" + c, hanche, slerp(t.qb, qCuisse, 0.5));
    poser("cuisse" + c, hanche, qCuisse);
    poser("genou" + c, genou, slerp(qCuisse, qTibia, 0.5));
    poser("tibia" + c, genou, qTibia);
    poser("pied" + c, cheville, qPied);
    const avantPied = add(cheville, qRot(qPied, [AVANT_PIED[0] * k, AVANT_PIED[1], AVANT_PIED[2]]));
    poser("orteils" + c, avantPied, qMul(qPied, qAxe([1, 0, 0], -(j.orteils ?? 0) * RAD)));
    pts["hanche" + c] = hanche;
    pts["genou" + c] = genou;
    pts["cheville" + c] = cheville;
    pts["avantPied" + c] = avantPied;
    pts["talon" + c] = add(cheville, qRot(qPied, [0, -CHEVILLE, -0.05]));
  }
  return { p, q, pts, ecart, manque: mul(manque, appuis ? 1 / appuis : 0) };
}
function baseMain(c: Cote): Q {
  const k = signe(c);
  const y: V = [-R2 * k, R2, 0];
  const z: V = [0, 0, 1];
  return qBase(cross(y, z), y, z);
}

/** Mélange deux poses décrites de la même façon ; une clé absente est reprise de l'autre. */
export function mixer<T>(a: T, b: T, t: number): T {
  if (typeof a === "number" && typeof b === "number") return lerp(a, b, t) as T;
  if (Array.isArray(a) && Array.isArray(b))
    return a.map((v, i) => mixer(v, b[i], t)) as T;
  if (a && b && typeof a === "object") {
    const r: Record<string, unknown> = {};
    const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
    for (const cle of new Set([...Object.keys(x), ...Object.keys(y)]))
      r[cle] = x[cle] === undefined ? y[cle] : y[cle] === undefined ? x[cle] : mixer(x[cle], y[cle], t);
    return r as T;
  }
  return a ?? b;
}
