import { colonne,
  banc, barre, barreHexa, boite, caisson, coussin, disque, haltere, kettlebell, montants, poignee, pose, smith as rails, tube, type Piece,
} from "../accessoires";
import { add, euler, lerp, lerpV, mul, norm, qAxe, qRot, RAD, type V } from "../maths";
import type { Erreur, Mouvement } from "../mouvement";
import {
  allerRetour, assembler, avecPort, cables, caler, CHARGES, debout, DEBOUT, deux, equilibrer, etapes, HALT, jambes, EP, hauteur, leviers, milieuEpaules,
  neg, pendre, pieds, PORTS, RELACHE, sangles, surPointe, TENU2, X, Y, Zv, type NomPort, type Port,
} from "../gestes";
import { AVANT_PIED, CHEVILLE, CUISSE, INDICE, surThorax, type Bras, type Jambe, type Spec } from "../squelette";

const E_SQUAT: Erreur[] = ["genoux", "dos-rond", "talons", "amplitude"];
const E_CHARNIERE: Erreur[] = ["dos-rond", "cambre", "amplitude"];
const E_FENTE: Erreur[] = ["genoux", "dos-rond", "amplitude"];

export interface OSquat {
  ecart?: number; cap?: number; prof?: number; penche?: number; boite?: number; talons?: number; saut?: number;
  pause?: boolean; mollets?: boolean; z?: number; extra?: Partial<Mouvement>;
}
export const squat = (port: NomPort, o: OSquat = {}): Mouvement => {
  const cale = o.talons ?? 0;
  const mv = avecPort(port, (u0, p) => {
    const saut = o.saut ? Math.max(0, Math.sin(((u0 - 0.55) / 0.45) * Math.PI)) * o.saut * (u0 > 0.55 ? 1 : 0) : 0;
    const mollet = o.mollets ? etapes([[0, 0], [0.5, 0], [0.72, 0], [1, 1]], u0) : 0;
    const u = o.saut ? etapes([[0, 0], [0.4, 1], [0.58, 0], [0.88, 0], [1, 0.12]], u0) : o.mollets ? etapes([[0, 0], [0.42, 1], [0.75, 0], [1, 0]], u0) : u0;
    const lean = (o.penche ?? p.penche) * Math.sin((u * Math.PI) / 2);
    // La hanche part d'abord : le genou se plie alors régulièrement jusqu'en bas.
    const s = debout({
      bassin: [0, lerp(hauteur(o.ecart ?? 0.16), o.prof ?? 0.5, u * u * (3 - 2 * u)) + cale + saut + mollet * 0.075, 0], r: [lean, 0, 0], dos: [u * -7, 0, 0], cou: [lean * 0.05, 0, 0],
      ...(saut > 0.02 || mollet > 0.01
        ? jambes({ ...surPointe(o.ecart ?? 0.16, 0, saut ? Math.min(42, saut * 240) : mollet * 34, o.cap ?? 20, saut) })
        : pieds(o.ecart ?? 0.16, 0, o.cap ?? 20, 0, cale ? { pointe: 14, a: [o.ecart ?? 0.16, CHEVILLE + cale, 0] } : {})),
    });
    return equilibrer(s, p.point, lerp(p.point[2] * 0.6, 0.05, u) + (o.z ?? 0) * u);
  }, { erreurs: E_SQUAT, vue: port === "barreFront" ? 0 : -78, haut: 4, ...(o.saut ? { cycle: true, duree: 1.9 } : {}) });
  const fixe: Piece[] = [];
  if (o.boite) fixe.push(...caisson([0, o.boite, -0.36], [0.5, o.boite, 0.4]));
  if (cale) fixe.push(boite([0, cale / 2, -0.03], [0.62, cale, 0.09], "bois"));
  return assembler(mv.spec, mv, { fixe }, o.extra ?? {});
};
/** Une charge suspendue aux hanches, une machine à dossier, un rail : le corps suit l'appareil. */
export const squatGuide = (o: { avant?: boolean; ecart?: number; zPieds?: number; prof?: number } = {}): Mouvement => {
  const port = o.avant ? "barreFront" : "barreDos";
  const mv = avecPort(port, (u, p) => {
    const s = debout({ bassin: [0, lerp(DEBOUT, o.prof ?? 0.5, u), 0], r: [(o.avant ? 12 : 22) * u, 0, 0], cou: [-8 * u, 0, 0], ...pieds(o.ecart ?? 0.16, o.zPieds ?? 0.14, 16) });
    return equilibrer(s, p.point, p.point[2]);
  }, { fixe: rails(o.avant ? 0.09 : -0.1), erreurs: ["genoux", "talons", "amplitude"], vue: 48 });
  return mv;
};
export const hack = (o: { inverse?: boolean; v?: boolean } = {}): Mouvement => {
  const a = 47;
  const dir: V = [0, Math.sin(a * RAD), -Math.cos(a * RAD)];
  const k = o.inverse ? -1 : 1;
  const spec = (u: number): Spec => {
    const p = add([0, 0.88, -0.36], mul(dir, -u * (k > 0 ? 0.46 : 0.36)));
    const s = debout({
      bassin: p, r: [k > 0 ? a - 90 : 90 - a, k > 0 ? 0 : 180, 0], ...jambes({ a: [0.15, 0.225, 0.25], cap: 14, pointe: -38 }),
    });
    if (k < 0) {
      s.r = [90 - a - 6, 180, 0];
      s.jg = { a: [-0.15, 0.2, 0.16], cap: 170, pointe: 0, genou: [-0.25, 0.2, -1] };
      s.jd = { a: [0.15, 0.2, 0.16], cap: 170, pointe: 0, genou: [0.25, 0.2, -1] };
    }
    return { ...s, ...leviers(s, [0.35, -0.55, 0.45], Y, 118, [0.2, 0.9, 0.4]) };
  };
  return assembler(spec, {
    vue: 68, charge: CHARGES.disques, erreurs: ["genoux", "talons", "amplitude"],
    fixe: [
      ...[-1, 1].flatMap((s) => [
        tube([s * 0.34, 0.08, 0.02], [s * 0.34, 1.72, -1.5], 0.026, "acier"), tube([s * 0.34, 0.05, 0.62], [s * 0.34, 0.05, -1.5], 0.03),
        tube([s * 0.34, 0.05, -1.5], [s * 0.34, 1.72, -1.5], 0.03),
      ]),
      boite(k > 0 ? [0, 0.13, 0.31] : [0, 0.1, 0.1], [0.66, 0.03, 0.42], "cadre", qAxe(X, (k > 0 ? -38 : 0) * RAD)), tube([-0.34, 1.7, -1.48], [0.34, 1.7, -1.48], 0.028),
    ],
    mobile: {
      chariot: (kg) => [
        boite([0, 0.18, -0.15], [0.34, 0.95, 0.07], "coussin"),
        ...[-1, 1].flatMap((s) => [
          boite([s * 0.17, 0.55, -0.04], [0.11, 0.09, 0.22], "coussin"), tube([s * 0.34, -0.2, -0.2], [s * 0.34, 0.5, -0.2], 0.026),
          tube([s * 0.17, 0.5, -0.17], [s * 0.36, 0.5, -0.2], 0.022), tube([s * 0.36, 0.1, -0.2], [s * 0.6, 0.1, -0.2], 0.022, "acier"),
          ...Array.from({ length: Math.min(6, Math.ceil(kg / 40)) }, (_, i) => disque([s * (0.42 + i * 0.045), 0.1, -0.2], X, 0.21, 0.038)),
        ]),
      ],
    },
    suite: (p, u) => ({ o: { chariot: pose(k > 0 ? p.pts.bassin! : add([0, 0.88, -0.36], mul(dir, -u * (k > 0 ? 0.46 : 0.36))), euler([a - 90, 0, 0])) } }),
  });
};
/** Presse à 45° : siège haut, plateforme presque verticale qui monte le long de deux rails. */
const presse45 = (une?: boolean): Mouvement => {
  const bassin: V = [0, 0.54, -0.3];
  const rail: V = norm([0, 0.94, 1]), incl = -28, pied = -84;
  const q = euler([incl, 0, 0]), qPied = euler([pied, 0, 0]);
  const dossier = (v: V) => add(bassin, qRot(q, v));
  const cheville = (u: number) => add(bassin, add([0, 0.22, 0.49], mul(rail, lerp(0.3, 0, u))));
  const spec = (u: number): Spec => {
    const c = cheville(u);
    const s = debout({ bassin, r: [incl, 0, 0], dos: [0, 0, 0], cou: [16, 0, 0], ...jambes({ a: [0.19, c[1], c[2]], cap: 6, pointe: pied, genou: [0.75, 1, 0.2] }) });
    if (une) s.jd = { a: [-0.17, CHEVILLE, bassin[2] + 0.5], cap: 8, genou: [-0.2, 1, 0.3] };
    return { ...s, ...deux({ a: add(bassin, [0.29, -0.09, 0.15]), pouce: Zv, coude: [0.7, 0, -1] }) };
  };
  return assembler(spec, {
    premier: "excentrique", vue: une ? 117 : -117, haut: 10, charge: { ...CHARGES.disques, defaut: 120, max: 500, pas: 10 }, erreurs: ["genoux", "amplitude"],
    fixe: [
      boite(dossier([0, 0.2, -0.17]), [0.46, 0.56, 0.09], "coussin", q), boite(dossier([0, 0.66, -0.18]), [0.46, 0.32, 0.13], "coussin", q),
      boite(add(bassin, [0, -0.155, 0.08]), [0.46, 0.07, 0.5], "coussin", euler([-5, 0, 0])),
      ...[-1, 1].flatMap((k) => [
        tube([k * 0.42, 0.04, -0.92], [k * 0.42, 0.04, 0.8], 0.034), tube([k * 0.42, 0.06, -0.26], [k * 0.42, 1.0, 0.74], 0.03), tube([k * 0.42, 1.0, 0.75], [k * 0.42, 0.04, 0.75], 0.03),
        tube([k * 0.19, 0.04, -0.9], dossier([k * 0.19, 0.36, -0.22]), 0.034), tube([k * 0.19, 0.04, -0.14], [k * 0.19, bassin[1] - 0.18, -0.06], 0.028), tube([k * 0.19, 0.04, -0.5], [k * 0.19, bassin[1] - 0.18, -0.42], 0.026),
        tube([k * 0.29, bassin[1] - 0.09, -0.21], [k * 0.29, bassin[1] - 0.09, -0.07], 0.016, "acier"), tube([k * 0.29, bassin[1] - 0.09, -0.2], [k * 0.2, bassin[1] - 0.16, -0.2], 0.014, "acier"),
      ]),
      ...[-0.9, -0.5, -0.14].map((z) => tube([-0.42, 0.04, z], [0.42, 0.04, z], 0.024)),
    ],
    // Repère de la plateforme : Y vers les pieds, Z vers les orteils.
    mobile: {
      plateau: (kg) => [
        boite([0, -0.02, 0.1], [0.72, 0.04, 0.44], "cadre"), tube([-0.72, -0.11, 0.2], [0.72, -0.11, 0.2], 0.024, "acier"),
        ...[-1, 1].flatMap((k) => [
          tube([k * 0.3, -0.03, 0.2], [k * 0.3, -0.12, 0.2], 0.026), tube([k * 0.42, -0.11, 0.2], [k * 0.42, -0.06, -0.14], 0.024),
          ...Array.from({ length: Math.min(6, Math.ceil(kg / 40)) }, (_, i) => disque([k * (0.5 + i * 0.045), -0.11, 0.2], X, 0.18, 0.042)),
        ]),
      ],
    },
    suite: (_p, u) => ({ o: { plateau: pose(add(cheville(u), qRot(qPied, [0, -CHEVILLE, 0])), qPied) } }),
  });
};
/** Presse à 45°, ou horizontale : la plateforme, debout devant les pieds, glisse sur deux rails. */
export const presse = (o: { mollets?: boolean; horizontale?: boolean; une?: boolean } = {}): Mouvement => {
  if (!o.horizontale) return presse45(o.une);
  const incl = -24, pied = -84, sol = 0.2;
  const q = euler([incl, 0, 0]), qPied = euler([pied, 0, 0]);
  const bassin: V = [0, 0.5, -0.4];
  // Hauteur de l'avant du pied au-dessus de la cheville : elle varie quand la cheville tourne.
  const avant = (a: number) => qRot(euler([a, 0, 0]), AVANT_PIED)[1];
  const spec = (u: number): Spec => {
    const m = o.mollets ? lerp(-16, 34, u) : 0;
    const s = debout({
      bassin, r: [incl, 0, 0], dos: [0, 0, 0], cou: [14, 0, 0],
      ...jambes({ a: [0.15, bassin[1] + 0.14 + avant(pied) - avant(pied + m), bassin[2] + (o.mollets ? lerp(0.77, 0.83, u) : lerp(0.82, 0.47, u))], cap: 4, pointe: pied + m, orteils: m * 0.6, genou: [0.4, 1, 0.2] }),
    });
    if (o.une) s.jd = { a: [-0.16, CHEVILLE, bassin[2] + 0.46], cap: 8, genou: [-0.2, 1, 0.3] };
    return { ...s, ...deux({ a: add(bassin, [0.29, -0.09, 0.15]), pouce: Zv, coude: [0.7, 0, -1] }) };
  };
  return assembler(spec, {
    premier: o.mollets ? "concentrique" : "excentrique", vue: o.une ? 108 : -108, haut: 9, charge: CHARGES.pile, erreurs: o.mollets ? ["amplitude"] : ["genoux", "amplitude"],
    fixe: [
      boite(add(bassin, qRot(q, [0, 0.33, -0.17])), [0.46, 0.8, 0.09], "coussin", q), boite(add(bassin, [0, -0.155, 0.08]), [0.46, 0.07, 0.5], "coussin"),
      ...[-1, 1].flatMap((k) => [
        tube([k * 0.3, 0.04, -0.95], [k * 0.3, 0.04, 0.85], 0.032), tube([k * 0.3, sol, -0.02], [k * 0.3, sol, 0.8], 0.02, "acier"), tube([k * 0.3, sol + 0.03, 0.8], [k * 0.3, 0.04, 0.8], 0.028), tube([k * 0.3, sol + 0.03, -0.02], [k * 0.3, 0.04, -0.02], 0.028),
        tube([k * 0.19, 0.04, -0.9], add(bassin, qRot(q, [k * 0.19, 0.4, -0.22])), 0.03), tube([k * 0.19, 0.04, -0.5], [k * 0.19, bassin[1] - 0.18, -0.5], 0.028),
        tube([k * 0.29, bassin[1] - 0.09, -0.31], [k * 0.29, bassin[1] - 0.09, -0.17], 0.016, "acier"), tube([k * 0.29, bassin[1] - 0.09, -0.3], [k * 0.2, bassin[1] - 0.16, -0.3], 0.014, "acier"),
      ]),
      ...[-0.92, -0.5, 0.82].map((z) => tube([-0.3, 0.04, z], [0.3, 0.04, z], 0.026)),
      ...colonne([o.une ? -0.72 : 0.72, 0, -0.35]),
    ],
    // Même repère que la presse à 45° : Y vers les pieds, Z vers les orteils.
    mobile: { plateau: [boite([0, -0.02, 0.08], [0.62, 0.04, 0.46], "cadre"), ...[-1, 1].map((k) => tube([k * 0.3, -0.05, 0.05], [k * 0.3, -0.05, sol - bassin[1] - 0.14], 0.026))] },
    // L'avant du pied reste posé : c'est lui qui place la plateforme, même quand la cheville tourne.
    suite: (p) => ({ o: { plateau: pose(add([0, p.pts.avantPiedG![1], p.pts.avantPiedG![2]], qRot(qPied, [0, -0.015, -0.13])), qPied) } }),
  });
};
export const ceinture = (): Mouvement => {
  const m = squat("hanches", { ecart: 0.24, prof: 0.5, penche: 20 });
  return assembler((u) => {
    const s = m.spec(u);
    const decal = (j: Jambe): Jambe => ({ ...j, a: add(j.a!, [0, 0.24, 0]) });
    const b = { ...s, bassin: add(s.bassin, [0, 0.24, 0]), jg: decal(s.jg), jd: decal(s.jd) };
    return { ...b, bg: { a: [0.3, 1.18, 0.42] as V, pouce: Y, coude: [0.4, -1, 0] as V }, bd: { a: [-0.3, 1.18, 0.42] as V, pouce: Y, coude: [-0.4, -1, 0] as V } };
  }, {
    ...m, vue: 48, charge: { ...CHARGES.disques, defaut: 60 }, mobile: {
      charge: (kg) => [tube([0, 0.3, 0], [0, -0.02, 0], 0.014, "acier"), ...Array.from({ length: Math.min(6, Math.max(1, Math.ceil(kg / 20))) }, (_, i) => disque([0, -0.03 - i * 0.035, 0], Y, 0.16, 0.03))],
    },
    fixe: [
      ...[-1, 1].flatMap((s) => [caisson([s * 0.31, 0.24, 0.04], [0.3, 0.24, 0.6]), [tube([s * 0.3, 0.02, 0.45], [s * 0.3, 1.32, 0.45], 0.026)]]).flat(),
      tube([-0.3, 1.32, 0.45], [0.3, 1.32, 0.45], 0.022),
    ],
    suite: (p) => {
      const b = p.pts.bassin!;
      const c: V = [0, b[1] - 0.38, 0.05];
      return { o: { charge: pose(c) }, c: [{ pts: [add(b, [0.15, 0, 0.02]), add(c, [0, 0.3, 0]), add(b, [-0.15, 0, 0.02])], r: 0.012, m: "coussin" }] };
    },
  });
};
/** Assis contre un mur, ou en appui sur une jambe. */
export const chaise = (): Mouvement => assembler((u) => debout({
  bassin: [0, 0.55 - 0.012 * allerRetour(u), 0], ...pieds(0.13, 0.42, 5), bg: { ep: [30, 5, 0], pli: 10 }, bd: { ep: [30, 5, 0], pli: 10 },
}), { cycle: true, duree: 4, fixe: [boite([0, 1.05, -0.155], [1.5, 2.1, 0.06], "mur")], vue: 62, erreurs: ["dos-rond"] });
export const pistolet = (o: { poteau?: boolean; boite?: number; sangles?: boolean; port?: NomPort } = {}): Mouvement => {
  const spec = (u: number): Spec => {
    const lean = 40 * u;
    const s = equilibrer(debout({
      bassin: [0.0, lerp(DEBOUT, 0.33, u), 0], r: [lean, 0, 0], dos: [14 * u, 0, 0], cou: [-20 * u, 0, 0],
      jg: { a: [0.05, CHEVILLE, 0], cap: 6 }, jd: { ha: [lerp(14, 122, u), 2, 0], pli: lerp(20, 3, u), chev: -8 },
    }), [0, 1.25, 0], 0.09 * u + 0.02);
    if (o.poteau) return { ...s, bg: { a: [0.12, lerp(1.25, 0.95, u), 0.5], pouce: Y, coude: [0.6, -1, 0] }, bd: { ep: [80 * u, 5, 0], pli: 8 } };
    if (o.sangles) return { ...s, ...deux({ a: [0.12, lerp(1.2, 0.95, u), 0.42], pouce: Y, coude: [0.5, -1, -0.2] }) };
    return { ...s, ...leviers(s, [0.1, -1 + u, 0.12 + u], Y, 8, [0, 0.5, 1], { monde: true }) };
  };
  return assembler(spec, { vue: 55, erreurs: ["genoux", "talons", "amplitude"], fixe: [...(o.poteau ? [tube([0.12, 0, 0.5], [0.12, 2.1, 0.5], 0.028)] : []), ...(o.boite ? caisson([0, o.boite, -0.35], [0.5, o.boite, 0.35]) : [])] }, o.sangles ? sangles(2.3, 1.1) : {});
};
export const sissy = (port: NomPort = "corps"): Mouvement => avecPort(port, (u) => debout({
  bassin: [0, lerp(DEBOUT, 0.62, u), lerp(0, 0.18, u)], r: [-34 * u, 0, 0], dos: [6 * u, 0, 0], ...jambes(surPointe(0.12, 0, 42 * u, 6)),
}), { vue: 70, erreurs: ["amplitude"] });

// --- Charnière de hanche ------------------------------------------------------
export interface OCharniere { ecart?: number; cap?: number; penche?: number; mains?: number; recul?: number; une?: boolean; smith?: boolean; deficit?: number; jambe?: number; pasAppui?: boolean; tour?: number; dos?: number; vue?: number }
/** Part du haut : le bassin recule, les jambes restent presque tendues. */
export const roumain = (port: NomPort | "barre", o: OCharniere = {}): Mouvement => {
  const h = o.deficit ?? 0;
  const P = o.penche ?? 72;
  const nu = port === "corps" || port === "hanches" || port === "nuque" || port === "barreDos" || port === "goblet";
  const base = (u: number): Spec => {
    const s = debout({
      bassin: [0, lerp(DEBOUT, DEBOUT - (o.recul ?? 0.075), u) + h, 0], r: [P * u, 0, 0], dos: [o.dos ?? 0, 0, 0].map((v) => v * u) as V, cou: [-22 * u, 0, 0],
      ...pieds(o.ecart ?? 0.12, 0, o.cap ?? 7, h),
    });
    if (o.une) {
      s.jg = { a: [0.035, CHEVILLE + h, 0], cap: 3 };
      s.jd = { ha: [lerp(-4, -8, u) , 0, 0], pli: lerp(18, 12, u), chev: 10 };
    }
    if (o.jambe) {
      s.jg = { a: [0.1, CHEVILLE, 0.06], cap: 4 };
      s.jd = surPointe(-0.1, -0.26, 38, 4);
    }
    return equilibrer(s, [0, 1.43, 0], lerp(0, nu ? 0.36 : 0.2, u));
  };
  const reste = { vue: o.vue ?? 62, erreurs: E_CHARNIERE };
  if (port !== "barre") {
    const pt: Port = PORTS[port];
    const portable = port === "halteres" || port === "kettlebells";
    return assembler((u) => {
      const s = base(u);
      if (!portable) return { ...s, ...pt.bras(s, u) };
      const a = pendre(s, lerp(0.27, 0.2, u), 0.0, [-lerp(0.2, 1, u), 0, lerp(1, 0.25, u)]);
      return { ...s, ...a };
    }, pt.m, pt.o ? { suite: (p, _u, s) => ({ o: pt.o!(s, p) }) } : {}, reste);
  }
  return assembler((u) => {
    const s = base(u);
    return { ...s, ...pendre(s, o.mains ?? 0.24, lerp(0.1, -0.02, u), neg(X)) };
  }, { mobile: { barre }, tenu: { barre: "GD" }, charge: CHARGES.barre }, o.smith ? { fixe: rails(0.16) } : {}, h ? { fixe: caisson([0, h, 0.03], [0.6, h, 0.45]) } : {}, reste);
};
/** Part du sol : la hauteur de la barre commande, bras tendus, le bassin suit. */
export const souleve = (o: { type?: "barre" | "hexa" | "sumo" | "halteres" | "kb"; bas?: number; mains?: number; penche?: number; deficit?: number; haut?: number; rack?: boolean; kbUne?: boolean } = {}): Mouvement => {
  const t = o.type ?? "barre";
  const bas = o.bas ?? (t === "barre" || t === "sumo" ? 0.225 : t === "hexa" ? 0.225 : t === "kb" ? 0.27 : 0.24);
  const d = o.deficit ?? 0;
  const sumo = t === "sumo";
  const lat = t === "hexa" || t === "halteres";
  const main = o.mains ?? (sumo ? 0.16 : lat ? 0.3 : t === "kb" ? 0.05 : 0.27);
  const spec = (u: number): Spec => {
    const y = lerp(bas, 0.8 + d - (DEBOUT - hauteur(sumo ? 0.4 : 0.12)), u);
    const zBarre = lat ? lerp(0.04, 0, u) : lerp(0.1, 0.115, u);
    const p = lerp(o.penche ?? (sumo ? 46 : lat ? 48 : 60), 0, Math.pow(u, 1.25));
    let s = debout({ r: [p, 0, 0], cou: [-p * 0.35, 0, 0], ...pieds(sumo ? 0.4 : 0.12, 0, sumo ? 38 : 8, d) });
    const ec = main - EP[0];
    const l = Math.sqrt(0.625 ** 2 - ec * ec);
    s = caler(s, [0, 1.43, -0.01], [0, y + l, lerp(zBarre - 0.01, -0.01, u)]);
    const pouce: V = lat ? Zv : neg(X);
    return { ...s, ...deux({ a: [main, y, zBarre], pouce, coude: [0.3, 0, -1] }) };
  };
  return assembler(spec, {
    vue: t === "barre" || t === "sumo" ? 207 : 56, haut: 4, erreurs: ["dos-rond", "genoux", "cambre"],
    ...(t === "hexa" ? { mobile: { barre: barreHexa }, tenu: {}, charge: CHARGES.hexa, suite: (p) => ({ o: { barre: pose(mul(add(p.pts.priseG!, p.pts.priseD!), 0.5)) } }) }
      : t === "halteres" ? { mobile: HALT, tenu: TENU2, charge: CHARGES.halteres }
      : t === "kb" ? { mobile: { kb: kettlebell }, tenu: { kb: "KGD" as const }, charge: CHARGES.kettlebell }
      : { mobile: { barre: (kg: number) => barre(kg, 20, !o.rack) }, tenu: { barre: "GD" as const }, charge: { ...CHARGES.barre, defaut: 100 } }),
    ...(d ? { fixe: caisson([0, d, 0.03], [0.6, d, 0.45]) } : o.rack ? { fixe: montants(0.85, 0.1, bas) } : {}),
  });
};
export const balancier = (): Mouvement => assembler((u) => {
  const f = allerRetour(u);
  const p = lerp(62, -2, f);
  const s0 = debout({ bassin: [0, lerp(0.84, DEBOUT, f), 0], r: [p, 0, 0], cou: [-p * 0.4, 0, 0], ...pieds(0.2, 0, 16) });
  const s = equilibrer(s0, [0, 1.43, 0], lerp(0.2, 0, f));
  const a = lerp(-42, 84, f) * RAD;
  const m = milieuEpaules(s);
  return { ...s, ...deux({ a: [0.045, m[1] - Math.cos(a) * 0.605, m[2] + Math.sin(a) * 0.605], pouce: neg(X), coude: [1, -0.3, -0.4] }) };
}, {
  cycle: true, duree: 1.8, vue: -70, haut: 3, mobile: { kb: kettlebell }, tenu: { kb: "GD" }, charge: { ...CHARGES.kettlebell, defaut: 20 }, erreurs: ["dos-rond", "epaules", "cambre"],
});
export const jefferson = (port: "corps" | "barre" | "halteres" | "kettlebells"): Mouvement => {
  const spec = (u: number): Spec => {
    const s = equilibrer(debout({ r: [42 * u, 0, 0], dos: [66 * u, 0, 0], cou: [34 * u, 0, 0] }), [0, 1.43, 0], 0.14 * u);
    return { ...s, ...pendre(s, 0.2, 0.05, neg(X)) };
  };
  const p = port === "barre" ? { mobile: { barre }, tenu: { barre: "GD" as const }, charge: { ...CHARGES.barre, defaut: 20 } } : PORTS[port].m;
  return assembler(spec, p, { vue: 75 });
};

/** Dos à la poulie basse, corde entre les jambes. */
export const tirageHanches = (): Mouvement => {
  const m = roumain("corps", { ecart: 0.2, penche: 62 });
  return assembler((u0) => {
    const u = 1 - u0;
    const s = m.spec(u);
    const h = surThorax(s, [0, 1.43, 0]);
    return { ...s, ...deux({ a: lerpV([0.05, 0.9, 0.2], [0.05, h[1] - 0.52, h[2] - 0.32], u), pouce: norm([-0.2, 0.8, 0.5]), coude: [0.8, 0, -0.6] }) };
  }, cables([{ p: [0, 0.13, -0.95], dir: neg(Zv), main: "GD" }], "corde", { charge: { defaut: 35 } }), { vue: 62, erreurs: ["dos-rond", "cambre", "amplitude"] });
};
/** Buste en appui, une jambe repousse la plateforme vers l'arrière. */
export const machineFessier = (): Mouvement => assembler((u) => {
  const s = debout({ bassin: [0, 0.9, -0.08], r: [46, 0, 0], cou: [-16, 0, 0], jd: { a: [-0.1, CHEVILLE, 0.02], cap: 3, genou: [0, 0, 1] }, jg: { ha: [lerp(104, 24, u), 2, 0], pli: lerp(100, 18, u), chev: -4 } });
  return { ...s, ...deux({ a: [0.2, 0.98, 0.62], pouce: Y, coude: [0.6, -1, -0.2] }) };
}, {
  vue: 72, charge: { ...CHARGES.pile, defaut: 40 }, erreurs: ["cambre", "amplitude"],
  fixe: [boite([0, 0.98, 0.32], [0.32, 0.5, 0.07], "coussin", euler([46, 0, 0])), tube([0, 0.9, 0.36], [0, 0.03, 0.5], 0.035), tube([0, 0.03, -0.6], [0, 0.03, 0.8], 0.035), tube([-0.3, 0.03, 0.8], [0.3, 0.03, 0.8], 0.03), tube([-0.3, 0.03, -0.6], [0.3, 0.03, -0.6], 0.03), tube([-0.24, 0.98, 0.62], [0.24, 0.98, 0.62], 0.018, "acier"), tube([0, 0.98, 0.62], [0, 0.7, 0.45], 0.024), boite([0.42, 0.62, 0.62], [0.2, 1.1, 0.3], "fonte")],
  mobile: { plateau: [boite([0, -0.1, 0.03], [0.2, 0.025, 0.28], "cadre")] },
  suite: (p) => ({ o: { plateau: { p: p.pts.chevilleG!, q: p.q[INDICE.piedG!]! } }, c: [{ pts: [add(p.pts.talonG!, [0.12, 0, 0]), [0.2, 0.85, 0.5]], r: 0.022, m: "cadre" }] }),
});

// --- Fentes -------------------------------------------------------------------
export interface OFente { type?: "statique" | "arriere" | "avant" | "croisee"; surel?: number; arriere?: number; corde?: Partial<Mouvement>; penche?: number; torsion?: boolean; guide?: boolean; sanglesPied?: boolean; pas?: number }
export const fente = (port: NomPort, o: OFente = {}): Mouvement => {
  const t = o.type ?? "statique";
  const L = o.pas ?? 0.66;
  const spec = (u: number, p: Port): Spec => {
    // Fentes avant et arrière : le pied se pose d'abord, puis le corps descend.
    const pas = t === "statique" ? 1 : etapes([[0, 0], [0.45, 1], [1, 1]], u);
    const v = t === "statique" ? u : etapes([[0, 0], [0.3, 0.15], [1, 1]], u);
    const leve = t === "statique" ? 0 : Math.sin(Math.PI * Math.min(1, u / 0.45)) * 0.09 * (u < 0.45 ? 1 : 0);
    const h = o.arriere ?? 0, dev = o.surel ?? 0;
    const zAv = t === "arriere" || t === "croisee" ? 0 : t === "avant" ? L * pas : L / 2;
    const zAr = t === "arriere" ? -L * pas : t === "croisee" ? -0.42 * pas : t === "avant" ? 0 : -L / 2;
    const xAr = t === "croisee" ? lerp(-0.11, 0.2, pas) : -0.1;
    const bas = Math.max(0.5, 0.5 + dev * 0.6);
    const lean = (o.penche ?? 9) * v;
    const talon = lerp(t === "statique" ? 40 : 0, 62, t === "statique" ? u : pas);
    const s = debout({
      bassin: [0, lerp(t === "statique" ? 0.88 + dev * 0.5 : DEBOUT, bas - (h ? 0.02 : 0), v), (zAv + zAr) / 2 + (h ? 0.07 : 0.02)], r: [lean, 0, 0], cou: [-lean * 0.4, 0, 0], dos: [0, 0, o.torsion ? 48 * v : 0],
      jg: { a: [0.1, CHEVILLE + dev + (t === "avant" ? leve : 0), zAv], cap: 4 },
      jd: h ? { a: [-0.1, h + 0.06, zAr - 0.12], cap: 3, pointe: 96, genou: [-0.05, -0.4, 1] } : { ...surPointe(xAr, zAr, talon, 3, t === "avant" ? 0 : leve), genou: [t === "croisee" ? -0.5 : -0.05, -0.35, 1] },
    });
    return o.guide ? equilibrer({ ...s, r: [2, 0, 0] }, p.point, p.point[2]) : s;
  };
  return avecPort(port, spec, {
    vue: 60, erreurs: E_FENTE,
    fixe: [...(o.surel ? caisson([0.1, o.surel, L / 2 + 0.04], [0.36, o.surel, 0.42]) : []), ...(o.arriere ? banc(0, o.arriere, -L / 2 - 0.12 + 0.2).slice(0, 1).map((p) => ({ ...p, ...(p.t === "boite" ? { c: [0, o.arriere! - 0.035, -L / 2 - 0.22] as V, s: [1, 0.07, 0.3] as V } : {}) })) : []),
      ...(o.arriere ? [-0.4, 0.4].map((x) => tube([x, 0.02, -L / 2 - 0.22], [x, o.arriere! - 0.07, -L / 2 - 0.22], 0.026)) : []), ...(o.guide ? rails(-0.1) : [])],
  }, o.corde ?? {});
};
export const fenteLaterale = (port: NomPort, o: { cosaque?: boolean; alterne?: boolean } = {}): Mouvement => {
  const w = o.cosaque ? 0.52 : 0.42;
  const m = avecPort(port, (u, p) => {
    const v = o.cosaque ? 1 : etapes([[0, 0], [0.4, 1], [1, 1]], u);
    const f = o.cosaque ? u : etapes([[0, 0], [0.35, 0.1], [1, 1]], u);
    const s = debout({
      // Au départ, le bassin est au milieu des deux pieds.
      bassin: [lerp(o.cosaque ? 0 : (0.11 - w) * (1 - v), w * 0.62, f), lerp(o.cosaque ? 0.83 : DEBOUT, o.cosaque ? 0.4 : 0.55, f), 0], r: [32 * f, 0, 0], dos: [5 * f, 0, 0], cou: [-14 * f, 0, 0],
      jg: { a: [lerp(-w + 0.22, w, v), CHEVILLE + (o.cosaque ? 0 : Math.sin(Math.PI * Math.min(1, u / 0.4)) * 0.07 * (u < 0.4 ? 1 : 0)), 0], cap: 16 },
      jd: { a: [-w, CHEVILLE + (o.cosaque ? 0.0 : 0), 0], cap: 8, ...(o.cosaque ? { pointe: -40 * f } : {}) },
    });
    return { ...equilibrer(s, p.point, 0.06 * f) };
  }, { vue: 18, erreurs: E_FENTE });
  return m;
};
export const montee = (port: NomPort, h: number, o: { genou?: boolean; descente?: boolean } = {}): Mouvement => avecPort(port, (u) => {
  const v = etapes([[0, 0], [0.75, 1], [1, 1]], u);
  const z = 0.34;
  return debout({
    bassin: [0.05 * v, lerp(0.935, DEBOUT + h, v), lerp(0.02, z, v)], r: [lerp(20, 2, v), 0, 0], cou: [-lerp(8, 0, v), 0, 0],
    jg: { a: [0.09, CHEVILLE + h, z], cap: 4 },
    jd: o.genou ? { a: add(etapes([[0, [-0.1, CHEVILLE, 0]], [0.6, [-0.1, CHEVILLE + h + 0.12, 0.12]], [1, [-0.1, CHEVILLE + h + 0.42, z + 0.24]]] as [number, number[]][], u) as V, [0, 0, 0]), cap: 3, pointe: 10 }
      : { a: etapes([[0, [-0.1, CHEVILLE, 0]], [0.65, [-0.1, CHEVILLE + h + 0.07, 0.1]], [1, [-0.1, CHEVILLE + h, z]]] as [number, number[]][], u) as V, cap: 3 },
  });
}, { fixe: caisson([0, h, 0.38], [0.6, h, 0.44]), vue: 62, erreurs: E_FENTE });

// --- Machines à jambes ----------------------------------------------------------
const bati = (z = -0.15): Piece[] => [tube([0, 0.03, z - 0.45], [0, 0.03, 0.4], 0.035), tube([-0.3, 0.03, z - 0.45], [0.3, 0.03, z - 0.45], 0.03), tube([-0.28, 0.03, 0.4], [0.28, 0.03, 0.4], 0.03)];
/** Assis, mains aux poignées de chaque côté du siège. */
export const assisMachine = (h: number, r = -20): Spec => {
  const s = debout({ bassin: [0, h + 0.115, 0], r: [r, 0, 0], dos: [0, 0, 0], cou: [6, 0, 0] });
  return { ...s, ...deux({ a: [0.28, h - 0.07, -0.13], pouce: Zv, coude: [0.5, 0, -1] }) };
};
export const siegeMachine = (h: number, r = -20): Piece[] => {
  const q = euler([r, 0, 0]);
  return [
    boite([0, h - 0.035, 0.1], [0.42, 0.07, 0.46], "coussin"), boite(add([0, h + 0.115, 0], qRot(q, [0, 0.33, -0.165])), [0.38, 0.72, 0.07], "coussin", q),
    tube([0, h - 0.06, 0.05], [0, 0.03, -0.05], 0.045), tube([0, h - 0.06, -0.05], add([0, h + 0.115, 0], qRot(q, [0, 0.3, -0.22])), 0.03),
    ...[-1, 1].flatMap((k) => [tube([k * 0.28, h - 0.07, -0.2], [k * 0.28, h - 0.07, 0.02], 0.016, "acier"), tube([k * 0.28, h - 0.07, 0.02], [k * 0.15, h - 0.07, 0.02], 0.016, "acier")]), ...bati(),
  ];
};
/** Bras de levier : un pivot, un boudin, une charge. */
const levierMachine = (kg: number): Piece[] => [tube([0, 0, 0], [0, -0.34, 0], 0.024, "acier"), tube([-0.24, -0.34, 0], [0.24, -0.34, 0], 0.048, "coussin"), tube([-0.3, 0, 0], [0.3, 0, 0], 0.022, "acier"), ...[-1].flatMap((k) => Array.from({ length: Math.max(1, Math.ceil(kg / 25)) }, (_, i) => disque([k * (0.34 + i * 0.035), 0, 0], X, 0.13, 0.03)))];
export const extensionJambes = (): Mouvement => {
  const h = 0.56, gz = 0.45;
  return assembler((u) => {
    const s = assisMachine(h);
    const a = lerp(-12, 84, u) * RAD;
    const g: V = [0.12, h + 0.095, gz - 0.02];
    return { ...s, ...jambes({ a: add(g, [0, -Math.cos(a) * 0.41, Math.sin(a) * 0.41]), pointe: lerp(12, -84, u) + 30, cap: 0, genou: [0, 1, 0.6] }) };
  }, {
    fixe: [...siegeMachine(h), ...colonne([-0.62, 0, 0.18])], mobile: { levier: levierMachine }, charge: CHARGES.pile, vue: 78, haut: 4, erreurs: ["elan", "amplitude"],
    suite: (_p, u) => ({ o: { levier: pose([0, h + 0.09, gz], qAxe(X, -lerp(-2, 97, u) * RAD)) } }),
  });
};
export const flexionAssise = (): Mouvement => {
  const h = 0.56, gz = 0.45;
  return assembler((u) => {
    const s = assisMachine(h);
    const a = lerp(80, -22, u) * RAD;
    return { ...s, ...jambes({ a: add([0.12, h + 0.095, gz - 0.02], [0, -Math.cos(a) * 0.41, Math.sin(a) * 0.41]), pointe: -lerp(80, -22, u) + 8, cap: 0, genou: [0, 1, 0.6] }) };
  }, {
    fixe: [...siegeMachine(h), tube([-0.24, h + 0.22, 0.36], [0.24, h + 0.22, 0.36], 0.05, "coussin"), tube([0.29, h + 0.22, 0.36], [0.29, h - 0.05, 0.3], 0.02)], mobile: { levier: levierMachine }, charge: CHARGES.pile, vue: 62, erreurs: ["elan", "amplitude"],
    suite: (_p, u) => ({ o: { levier: pose([0, h + 0.09, gz], qAxe(X, -lerp(71, -32, u) * RAD)) } }),
  });
};
export const flexionAllongee = (o: { halt?: boolean; cable?: boolean } = {}): Mouvement => {
  const h = 0.62;
  const gz = 0.42;
  const spec = (u: number): Spec => {
    const s = debout({ bassin: [0, h + 0.115, 0], r: [90, 180, 0], cou: [-18, 0, 0] });
    // Allongé sur le ventre, tête vers -Z : la gauche du corps est du côté -X.
    const a = lerp(4, 112, u) * RAD;
    const pied = (x: number): Jambe => ({ a: [x, h + 0.07 + Math.sin(a) * 0.41, gz + 0.02 + Math.cos(a) * 0.41], cap: x < 0 ? 180 : -180, pointe: 74 - lerp(4, 112, u), genou: [0, -1, 0.05] });
    return { ...s, jg: pied(-0.11), jd: o.cable ? { a: [0.11, h + 0.1, gz + 0.42], cap: -180, pointe: 74, genou: [0, -1, 0.05] } : pied(0.11), bg: { a: [-0.24, h - 0.12, -0.55], pouce: [0, 0, -1], coude: [-1, 0, 0.3] }, bd: { a: [0.24, h - 0.12, -0.55], pouce: [0, 0, -1], coude: [1, 0, 0.3] } };
  };
  const plan: Piece[] = [boite([0, h - 0.035, -0.12], [0.36, 0.07, 1.05], "coussin"), tube([0, h - 0.07, -0.5], [0, 0.03, -0.6], 0.035), tube([0, h - 0.07, 0.3], [0, 0.03, 0.4], 0.035), tube([-0.28, 0.03, -0.6], [0.28, 0.03, -0.6], 0.03), tube([-0.28, 0.03, 0.4], [0.28, 0.03, 0.4], 0.03), tube([-0.24, h - 0.12, -0.45], [-0.24, h - 0.12, -0.65], 0.016, "acier"), tube([0.24, h - 0.12, -0.45], [0.24, h - 0.12, -0.65], 0.016, "acier"), tube([-0.24, h - 0.12, -0.55], [0.24, h - 0.12, -0.55], 0.014, "acier")];
  if (o.cable) return assembler(spec, cables([{ p: [-0.1, 0.12, 1.75], dir: Zv, de: "chevilleG" }], "cheville", { decor: plan }), { vue: 70 });
  return assembler(spec, {
    fixe: plan, vue: 68, erreurs: ["amplitude", "cambre"],
    ...(o.halt ? { mobile: { hg: haltere }, charge: { ...CHARGES.halteres, defaut: 8 }, suite: (p) => ({ o: { hg: pose(mul(add(p.pts.avantPiedG!, p.pts.avantPiedD!), 0.5), euler([0, 90, 0])) } }) }
      : { mobile: { levier: levierMachine }, charge: CHARGES.pile, suite: (_p, u) => ({ o: { levier: pose([0, h + 0.0, gz], qAxe(X, -(100 + lerp(4, 100, u)) * RAD)) } }) }),
  });
};
/** Écarter ou serrer les cuisses, assis. */
export const cuisses = (sens: "abduction" | "adduction"): Mouvement => {
  const h = 0.5;
  return assembler((u) => {
    const a = sens === "abduction" ? lerp(4, 36, u) : lerp(38, 3, u);
    const s = assisMachine(h);
    const g: V = [0.095 + Math.sin(a * RAD) * CUISSE, h + 0.1, Math.cos(a * RAD) * CUISSE];
    return { ...s, ...jambes({ a: add(g, [0, -0.4, 0.05]), cap: a * 0.8, genou: [Math.sin(a * RAD), 1, Math.cos(a * RAD)] }) };
  }, {
    fixe: siegeMachine(h), charge: CHARGES.pile, vue: 24, haut: 20, erreurs: ["elan", "amplitude"], mobile: { pg: [boite([0, 0, 0], [0.05, 0.16, 0.22], "coussin"), tube([0, -0.05, 0], [0, -0.3, -0.05], 0.02, "acier")], pd: [boite([0, 0, 0], [0.05, 0.16, 0.22], "coussin"), tube([0, -0.05, 0], [0, -0.3, -0.05], 0.02, "acier")] },
    suite: (p, u) => {
      const a = sens === "abduction" ? lerp(4, 36, u) : lerp(38, 3, u);
      const d = sens === "abduction" ? 0.085 : -0.085;
      return { o: { pg: pose(add(p.pts.genouG!, [d, 0.0, -0.06]), euler([0, a, 0])), pd: pose(add(p.pts.genouD!, [-d, 0.0, -0.06]), euler([0, -a, 0])) } };
    },
  });
};
export const mollets = (o: { type?: "machine" | "smith" | "ane" | "libre" | "shrug"; port?: NomPort; une?: boolean; marche?: number; flechi?: number; excentrique?: boolean } = {}): Mouvement => {
  const h = o.marche ?? 0;
  const haus = o.type === "shrug";
  const spec = (u: number, bras: (s: Spec, u: number) => Pick<Spec, "bg" | "bd">): Spec => {
    const bas = h ? -16 : 0;
    const deg = haus ? 8 : lerp(bas, 34, u);
    const x = o.une ? 0.05 : 0.1;
    const jg = { ...surPointe(x, 0, deg, 4, h), genou: [0, 0, 1] as V };
    const dy = (jg.a![1] - CHEVILLE - h) ;
    const pl = o.flechi ? 0.06 : 0;
    const ane = o.type === "ane";
    const s = debout({ bassin: [0, DEBOUT + h + dy - pl, ane ? -0.1 : 0.02 + dy * 0.2], r: [ane ? 82 : 1, 0, 0], jg, jd: o.une ? { ha: [-6, 0, 0], pli: 62, chev: 30 } : jambes(jg).jd, scap: haus ? [30 * u, 0] : [0, 0] });
    return { ...s, ...bras(s, u) };
  };
  const cale: Partial<Mouvement> = { fixe: h ? caisson([0, h, 0.15], [0.56, h, 0.2]) : [], vue: 60, erreurs: ["amplitude", "elan"] };
  if (o.type === "machine" || haus) return assembler((u) => spec(u, (s) => {
    const p = (k: number) => surThorax(s, [k * 0.2, 1.42, 0.2]);
    return { bg: { a: p(1), pouce: Y, coude: [0.5, -1, 0] }, bd: { a: p(-1), pouce: Y, coude: [-0.5, -1, 0] } };
  }), cale, {
    charge: { ...CHARGES.pile, defaut: 60 }, mobile: { appui: [...[-1, 1].flatMap((k) => [boite([k * 0.16, 0.1, 0.03], [0.13, 0.08, 0.28], "coussin"), tube([k * 0.16, 0.12, 0.15], [k * 0.16, 0.12, 0.62], 0.024), tube([k * 0.2, 0.1, 0.2], [k * 0.2, -0.14, 0.2], 0.016, "acier")]), tube([-0.16, 0.12, 0.62], [0.16, 0.12, 0.62], 0.024)] },
    suite: (p) => ({ o: { appui: pose(add(mul(add(p.pts.epauleG!, p.pts.epauleD!), 0.5), [0, 0.005, 0])) } }),
    fixe: [...[-1, 1].flatMap((k) => [tube([k * 0.16, 0, 0.62], [k * 0.16, 2.0, 0.62], 0.026)]), boite([0, 0.6, 0.72], [0.3, 1.1, 0.14], "fonte"), tube([-0.3, 0.03, 0.72], [0.3, 0.03, 0.72], 0.03)],
  });
  if (o.type === "smith") {
    const p = PORTS.barreDos;
    return assembler((u) => spec(u, (s) => p.bras(s)), p.m, cale, { fixe: rails(-0.08), suite: (_p, _u, s) => ({ o: p.o(s) }) });
  }
  if (o.type === "ane") return assembler((u) => spec(u, () => deux({ a: [0.17, 0.78, 0.42], doigts: Zv, paume: neg(Y), coude: [1, 0, 0], poing: 0 })), cale, { fixe: banc(0, 0.76, 0.95).slice(0, 1).concat([tube([-0.1, 0, 0.5], [-0.1, 0.7, 0.5], 0.03), tube([0.1, 0, 0.5], [0.1, 0.7, 0.5], 0.03)]) });
  const port: Port = PORTS[o.port ?? "hanches"];
  return assembler((u) => spec(u, port.bras), port.m, port.o ? { suite: (p, _u, s) => ({ o: port.o!(s, p) }) } : {}, cale);
};
export const molletsAssis = (o: { halt?: boolean } = {}): Mouvement => {
  const h = 0.45, m = 0.1;
  return assembler((u) => {
    const s = debout({ bassin: [0, h + 0.115, 0], r: [6, 0, 0], ...jambes({ ...surPointe(0.12, 0.44, lerp(-14, 34, u), 2, m), genou: [0, 1, 0.2] }) });
    const gen = 0.55 + m + (surPointe(0.12, 0.44, lerp(-14, 34, u), 2, m).a![1] - CHEVILLE - m);
    return { ...s, ...deux({ a: [0.13, gen + (o.halt ? 0.24 : 0.17), o.halt ? 0.36 : 0.42], pouce: o.halt ? Zv : neg(X), coude: [0.6, -0.4, -1] }) };
  }, {
    fixe: [...banc(0, h, 0.2).slice(0, 1).map((p) => (p.t === "boite" ? { ...p, s: [0.36, 0.07, 0.42] as V, c: [0, h - 0.035, 0] as V } : p)), tube([0, h - 0.05, 0], [0, 0.03, 0], 0.04), tube([-0.26, 0.03, 0], [0.26, 0.03, 0], 0.03), ...caisson([0, m, 0.6], [0.5, m, 0.18]), ...(o.halt ? [] : [tube([0, 0.03, 0], [0, 0.03, 0.95], 0.03), tube([0, 0.03, 0.95], [0, 0.62, 0.95], 0.03)])],
    charge: o.halt ? CHARGES.halteres : { ...CHARGES.disques, defaut: 40, max: 160 }, vue: 60, erreurs: ["amplitude"],
    ...(o.halt ? { mobile: HALT, suite: (p) => ({ o: Object.fromEntries((["G", "D"] as const).map((c) => ["h" + c.toLowerCase(), pose(add(p.pts["genou" + c]!, [0, 0.17, -0.06]), euler([0, 0, 90]))])) }) }
      : {
        mobile: { bras: (kg: number) => [tube([-0.24, 0, 0], [0.24, 0, 0], 0.055, "coussin"), tube([0, 0, 0], [0, 0.0, 0.52], 0.024), ...Array.from({ length: Math.max(1, Math.ceil(kg / 20)) }, (_, i) => disque([(i % 2 ? 1 : -1) * (0.05 + Math.floor(i / 2) * 0.04), 0, 0.42], X, 0.17, 0.034)), tube([-0.13, 0.1, 0.02], [0.13, 0.1, 0.02], 0.014, "acier"), tube([0, 0, 0.05], [0, 0.1, 0.02], 0.014, "acier")] },
        suite: (p) => ({ o: { bras: pose(add(mul(add(p.pts.genouG!, p.pts.genouD!), 0.5), [0, 0.105, -0.05])) } }),
      }),
  });
};
export const tibial = (o: { halt?: boolean; talons?: boolean } = {}): Mouvement => assembler((u) => debout({
  bassin: [0, 0.94, -0.14], r: [0, 0, 0], ...jambes({ a: [0.1, CHEVILLE, 0.14], pointe: -34 * u, cap: 4 }),
}), { fixe: [boite([0, 1, -0.29], [1.3, 2, 0.05], "mur")], vue: 66, erreurs: ["amplitude"], ...(o.halt ? { mobile: { hg: haltere }, charge: { ...CHARGES.halteres, defaut: 6 }, suite: (p) => ({ o: { hg: pose(add(mul(add(p.pts.avantPiedG!, p.pts.avantPiedD!), 0.5), [0, 0.06, 0]), euler([0, 90, 0])) } }) } : {}) });
/** Une jambe travaille debout contre un câble, un élastique ou à vide. */
export const jambeDebout = (sens: "arriere" | "cote" | "croise" | "balance" | "balanceCote" | "equilibre", o: { cable?: boolean; elastique?: boolean } = {}): Mouvement => {
  const cyc = sens.startsWith("balance") || sens === "equilibre";
  const spec = (u0: number): Spec => {
    const u = cyc ? allerRetour(u0) : u0;
    const pli = sens === "arriere" ? 12 : 5;
    const ha: V = sens === "arriere" ? [lerp(14, -34, u), 2, 0] : sens === "cote" ? [2, lerp(-6, 36, u), 0] : sens === "croise" ? [8, lerp(26, -18, u), 0]
      : sens === "balance" ? [lerp(-32, 62, u), 2, 0] : sens === "balanceCote" ? [10, lerp(-24, 42, u), 0] : [lerp(28, 34, u), 0, 0];
    const lean = sens === "arriere" ? lerp(12, 24, u) : 2;
    const s = debout({ bassin: [-0.05, DEBOUT, 0], r: [lean, 0, sens === "cote" || sens === "balanceCote" ? -5 * u : 0], jd: { a: [-0.07, CHEVILLE, 0], cap: 3 }, jg: { ha, pli: sens === "equilibre" ? 70 : pli, chev: 0 } });
    if (sens === "equilibre") return { ...s, ...deux({ ep: [8, 30, 0], pli: 20 }) };
    return { ...s, ...deux({ a: [0.16, 1.12, 0.42], pouce: neg(X), coude: [0.7, -1, 0] }) };
  };
  const appui: Piece[] = sens === "equilibre" ? [] : [tube([-0.35, 1.12, 0.42], [0.35, 1.12, 0.42], 0.017, "acier"), tube([-0.35, 0, 0.42], [-0.35, 1.12, 0.42], 0.024), tube([0.35, 0, 0.42], [0.35, 1.12, 0.42], 0.024)];
  const base: Partial<Mouvement> = { vue: sens === "arriere" || sens === "balance" ? 74 : 16, erreurs: sens === "equilibre" ? [] : ["elan", "amplitude"], ...(cyc ? { cycle: true, duree: sens === "equilibre" ? 4 : 1.8 } : {}) };
  if (o.cable) return assembler(spec, cables([{ p: sens === "arriere" ? [0.05, 0.13, 0.85] : sens === "cote" ? [-0.95, 0.13, 0.05] : [1.05, 0.13, 0.05], dir: sens === "arriere" ? Zv : sens === "cote" ? neg(X) : X, de: "chevilleG" }], "cheville", { charge: { defaut: 10, max: 60 }, decor: sens === "arriere" ? [] : appui }), base);
  return assembler(spec, { fixe: appui }, base, o.elastique ? { suite: (p) => ({ c: [{ pts: [p.pts.chevilleG!, p.pts.chevilleD!], r: 0.012, m: "accent" }] }) } : {});
};
export const relacheOuPort = (n?: NomPort): Port["bras"] => (n ? PORTS[n].bras : () => ({ bg: RELACHE as Bras, bd: RELACHE as Bras }));
export { banc, barre, coussin, poignee };
