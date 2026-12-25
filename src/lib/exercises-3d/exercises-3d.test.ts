import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { creerMouvement, detailCharge, mouvement3dPour, vignette3d, zonesDe } from ".";
import { disquesParCote } from "./accessoires";
import { anglesPose, correcteur, premierTrajet, reference } from "./correction";
import { CHARGES } from "./gestes";
import { dist, type V } from "./maths";
import { calculer, ERREURS } from "./mouvement";
import { PROPRES, REPERTOIRE } from "./repertoire";
import { OS } from "./squelette";
import { suiviCorrection } from "./suivi-camera";
import { ZONES } from "./zones";
import { BASE_MOVEKIT } from "../movekit";
import { CATALOGUE } from "../referentiels/catalogue";
import { parSlug } from "../street/fit";

const TOUS = [...Object.keys(REPERTOIRE), ...Object.keys(PROPRES)];

/** PNG 8 bits RVB, sans entrelacement : le seul format qu'écrit `zones.py`. */
function lirePng(f: Buffer) {
  const large = f.readUInt32BE(16), blocs: Buffer[] = [];
  expect([...f.subarray(24, 29)]).toEqual([8, 2, 0, 0, 0]);
  for (let o = 8; o < f.length; o += 12 + f.readUInt32BE(o))
    if (f.toString("latin1", o + 4, o + 8) === "IDAT") blocs.push(f.subarray(o + 8, o + 8 + f.readUInt32BE(o)));
  const brut = inflateSync(Buffer.concat(blocs)), l = large * 3, r = Buffer.alloc((brut.length / (l + 1)) * l);
  for (let y = 0; y * (l + 1) < brut.length; y++)
    for (let x = 0; x < l; x++) {
      const a = x > 2 ? r[y * l + x - 3]! : 0, b = y ? r[(y - 1) * l + x]! : 0, c = x > 2 && y ? r[(y - 1) * l + x - 3]! : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      const p = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][brut[y * (l + 1)]!]!;
      r[y * l + x] = brut[y * (l + 1) + 1 + x]! + p;
    }
  return r;
}

describe("couverture", () => {
  it("chaque exercice de l'app a son mouvement 3D", () => {
    const manquants = [...CATALOGUE.map((e) => e.slug), ...parSlug.keys()].filter((s) => !mouvement3dPour(s));
    expect(manquants).toEqual([]);
  });
  it("les identifiants viennent de MoveKit et ne se chevauchent pas", () => {
    const connus = new Set(BASE_MOVEKIT.map((e) => e.slug));
    expect(Object.keys(REPERTOIRE).filter((id) => !connus.has(id))).toEqual([]);
    expect(new Set(TOUS).size).toBe(TOUS.length);
    expect(Object.keys(REPERTOIRE)).toHaveLength(577);
  });
  it("chaque muscle a sa place sur la carte, et chaque os existe", () => {
    const dossier = path.join(process.cwd(), "public/models/exercises-3d");
    const data = lirePng(readFileSync(path.join(dossier, "muscles.png")));
    const pixels = ZONES.map(() => 0);
    // Même lecture que `matiereCorps` : numéro × 14 dans le rouge ; dans le vert, le muscle est plein au-delà de 198.
    for (let i = 0; i < data.length; i += 3) if (data[i + 1]! > 198 && data[i]!) pixels[Math.round(data[i]! / 14) - 1]!++;
    expect(ZONES.filter((_, z) => pixels[z]! < 1000)).toEqual([]);
    const d = readFileSync(path.join(dossier, "mannequin.bin"));
    expect(d.readUInt32LE(12)).toBe(OS.length);
    let somme = 0;
    for (let i = 0; i < d.readUInt32LE(0); i++) for (let k = 0; k < 4; k++) {
      somme += d[16 + i * 24 + 18 + k]!;
      expect(d[16 + i * 24 + 14 + k]).toBeLessThan(OS.length);
    }
    expect(somme).toBe(255 * d.readUInt32LE(0));
  });
  it("chaque mouvement a sa vignette, sans orpheline", () => {
    const dossier = path.join(process.cwd(), "public/models/exercises-3d/vignettes");
    expect(TOUS.filter((id) => !existsSync(path.join(process.cwd(), "public", vignette3d(id))))).toEqual([]);
    expect(readdirSync(dossier)).toHaveLength(TOUS.length);
  });
  it("ne confond pas un slug avec une propriété d'objet", () => {
    for (const s of ["constructor", "toString", "inconnu", "", null, undefined]) expect(mouvement3dPour(s)).toBeNull();
  });
});

describe("chaque mouvement tient debout", () => {
  // Ces gestes gardent un écart connu et sans contact visible : bras derrière le
  // corps, transitions du relevé turc, mains qui effleurent les pieds.
  const TOLERES = new Set(["turkish-get-up", "kettlebell-turkish-get-up", "dumbbell-turkish-get-up", "arm-circles-front-back", "bodyweight-squat-to-stand", "ab-wheel"]);
  it.each(TOUS)("%s", (id) => {
    const m = creerMouvement(id)!;
    let avant: V[] | null = null;
    for (let i = 0; i <= 40; i++) {
      const { pose, objets } = calculer(m, i / 40);
      expect(pose.p.flat().concat(pose.q.flat()).every(Number.isFinite)).toBe(true);
      expect(Object.values(objets).every((o) => [...o.p, ...o.q].every(Number.isFinite))).toBe(true);
      if (!TOLERES.has(id)) expect(pose.ecart, `appui hors d'atteinte à ${i / 40}`).toBeLessThan(0.07);
      for (const [n, p] of Object.entries(pose.pts)) if (!n.includes("Dir")) expect(p[1], `${n} sous le sol à ${i / 40}`).toBeGreaterThan(-0.12);
      // Un geste rapide n'est pas une rupture : on resserre le pas avant de conclure.
      // À l'épaulé, les coudes fouettent sous la barre : c'est le geste.
      const seuil = m.enchaine ? 0.25 : 0.15;
      if (avant && pose.p.some((p, j) => dist(p, avant![j]!) > 0.12))
        for (let k = 1, a = avant; k <= 12; k++) {
          const b = calculer(m, (i - 1 + k / 12) / 40).pose.p;
          b.forEach((p, j) => expect(dist(p, a[j]!), `saut de l'os ${j} vers ${i / 40}`).toBeLessThan(seuil));
          a = b;
        }
      avant = pose.p;
    }
    if (m.cycle) {
      const a = calculer(m, 0).pose.p, b = calculer(m, 1).pose.p;
      // Un enchaînement qui se déplace ou finit bras levés reprend au début : seuls les cycles brefs doivent boucler.
      if ((m.duree ?? 2) < 1.9) a.forEach((p, j) => expect(dist(p, b[j]!), `boucle, os ${j}`).toBeLessThan(0.3));
    }
  });
});

describe("charges", () => {
  it("répartit les disques comme en salle", () => {
    expect(disquesParCote(60, 20)).toEqual({ disques: [20], reste: 0 });
    expect(disquesParCote(102.5, 20)).toEqual({ disques: [25, 15, 1.25], reste: 0 });
    expect(disquesParCote(20, 20)).toEqual({ disques: [], reste: 0 });
    expect(disquesParCote(61, 20)).toEqual({ disques: [20], reste: 0.5 });
  });
  it("le dit en mots", () => {
    expect(detailCharge(CHARGES.barre, 65)).toBe("20 + 2,5 kg par côté");
    expect(detailCharge(CHARGES.barre, 20)).toBe("Barre à vide");
    expect(detailCharge(CHARGES.halteres, 12)).toBe("Par haltère");
  });
});

describe("muscles", () => {
  it("traduit les deux vocabulaires", () => {
    expect(zonesDe(["Dos", "Trapèzes"])).toEqual(["dorsaux", "haut_dos"]);
    expect(zonesDe(["pectoraux", "Tibial antérieur"])).toEqual(["pectoraux", "tibial"]);
    for (const e of BASE_MOVEKIT) expect(zonesDe(e.muscles).length, e.muscles.join()).toBeGreaterThan(0);
  });
});

describe("premier trajet", () => {
  it.each([
    ["barbell-squat", "excentrique"], ["barbell-bench-press", "excentrique"], ["push-up", "excentrique"], ["machine-leg-press", "excentrique"], ["parralel-bar-dips", "excentrique"],
    ["barbell-deadlift", "concentrique"], ["dumbbell-curl", "concentrique"], ["lat-pulldown", "concentrique"], ["pull-ups", "concentrique"], ["barbell-overhead-press", "concentrique"],
  ])("%s commence en %s", (id, attendu) => expect(premierTrajet(creerMouvement(id)!)).toBe(attendu));
});

/** Rejoue le mannequin devant le correcteur, comme s'il était filmé. */
function filmer(id: string, o: { erreur?: string; reps?: number; duree?: number; buste?: number; bruit?: number } = {}) {
  const m = creerMouvement(id)!;
  const c = correcteur(reference(m)!);
  const duree = o.duree ?? 3;
  for (let i = 0; i <= (o.reps ?? 3) * duree * 12; i++) {
    const t = i / 12, x = (t % duree) / duree;
    const a = anglesPose(calculer(m, (1 - Math.cos(x * 2 * Math.PI)) / 2, o.erreur).pose.pts);
    a.buste! += o.buste ?? 0;
    // Erreur typique d'une caméra : un côté lu trop ouvert, l'autre pas assez.
    if (o.bruit) for (const j of ["coude", "epaule", "hanche", "genou"] as const) a[j] = [a[j][0]! + o.bruit, a[j][1]! - o.bruit * 0.6];
    c.ajouter(a, t);
  }
  return c.reps;
}
describe("exercices à un seul côté", () => {
  /** Amplitude d'un membre sur tout le geste, en degrés cumulés. */
  const bouge = (id: string, joints: readonly ("coude" | "epaule" | "hanche" | "genou")[], cote: 0 | 1) => {
    const a = Array.from({ length: 13 }, (_, i) => anglesPose(calculer(creerMouvement(id)!, i / 12).pose.pts));
    return joints.reduce((s, j) => { const v = a.map((x) => x[j][cote]!); return s + Math.max(...v) - Math.min(...v); }, 0);
  };
  it("un exercice nommé « une jambe » ou « un bras » précise son côté", () => {
    const nommes = TOUS.filter((id) => /single-(arm|leg)|pistol|bulgarian/.test(id));
    expect(nommes.length).toBeGreaterThan(40);
    expect(nommes.filter((id) => !creerMouvement(id)!.seul)).toEqual([]);
  });
  it("le bras coloré est bien celui qui bouge", () => {
    for (const id of TOUS) {
      const cote = creerMouvement(id)!.seul?.bras;
      // Pompe à un bras : la main libre suit le corps, l'appui se juge à la vue.
      if (!cote || id === "street-40") continue;
      const g = bouge(id, ["coude", "epaule"], 0), d = bouge(id, ["coude", "epaule"], 1);
      expect(cote === "G" ? g > d : d > g, id).toBe(true);
    }
  });
});

describe("correcteur", () => {
  const corrigeables = TOUS.filter((id) => reference(creerMouvement(id)!));
  it("couvre l'essentiel du répertoire", () => {
    expect(corrigeables.length).toBeGreaterThan(370);
  });
  it("compte les répétitions du bon geste et ne reproche rien, pour tous les mouvements", () => {
    for (const id of corrigeables) {
      const reps = filmer(id);
      expect(reps.length, id).toBe(3);
      expect(reps.flatMap((r) => r.conseils.map((k) => k.texte)), id).toEqual([]);
    }
  }, 30000);
  it.each(["barbell-squat", "push-up", "dumbbell-curl", "pull-ups"])("%s : repère une amplitude trop courte", (id) => {
    const reps = filmer(id, { erreur: "amplitude" });
    expect(reps).toHaveLength(3);
    expect(reps[0]!.conseils[0]!.cle).toBe("amplitude");
  });
  it("repère l'élan du buste et un geste précipité", () => {
    expect(filmer("barbell-curl", { buste: -24 })[0]!.conseils[0]!.texte).toMatch(/en arrière/);
    expect(filmer("barbell-squat", { buste: 24 })[0]!.conseils[0]!.texte).toMatch(/Redresse/);
    expect(filmer("dumbbell-curl", { duree: 0.8, reps: 4 })[0]!.conseils.map((c) => c.cle)).toContain("tempo");
  });
  it("se tait quand l'écart tient dans l'erreur de mesure de la caméra", () => {
    for (const id of ["barbell-squat", "push-up", "dumbbell-curl"]) expect(filmer(id, { bruit: 12, buste: 10 }).flatMap((r) => r.conseils), id).toEqual([]);
  });
  it("ne compte pas un simple ajustement de position", () => {
    const m = creerMouvement("barbell-squat")!;
    const c = correcteur(reference(m)!);
    for (let i = 0; i < 60; i++) c.ajouter(anglesPose(calculer(m, 0.15 * (1 - Math.cos(i / 4))).pose.pts), i / 12);
    expect(c.reps).toHaveLength(0);
  });
  it("dit d'aller plus loin quand l'essai est trop court pour compter", () => {
    const m = creerMouvement("barbell-squat")!;
    const c = correcteur(reference(m)!);
    let dit = "";
    for (let i = 0; i < 60; i++) dit = c.ajouter(anglesPose(calculer(m, 0.15 * (1 - Math.cos(i / 4))).pose.pts), i / 12).indication;
    expect(c.reps).toHaveLength(0);
    expect(dit).toMatch(/^Va plus loin/);
  });
  it("chaque erreur proposée est décrite", () => {
    for (const id of TOUS) for (const e of creerMouvement(id)!.erreurs ?? []) expect(ERREURS[e]).toBeDefined();
  });
});

describe("branchement caméra", () => {
  it("lit les points de MediaPipe et signale un corps hors champ", () => {
    const m = creerMouvement("bodyweight-squat")!;
    const s = suiviCorrection(reference(m)!);
    const noms = ["epaule", "coude", "poignet", "hanche", "genou", "cheville"];
    const indices = [11, 13, 15, 23, 25, 27];
    for (let i = 0; i <= 72; i++) {
      const pts = calculer(m, (1 - Math.cos((i / 36) * 2 * Math.PI)) / 2).pose.pts;
      const monde = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }));
      noms.forEach((n, k) => (["G", "D"] as const).forEach((c, j) => {
        const p = pts[n + c]!;
        monde[indices[k]! + j] = { x: p[0], y: -p[1], z: -p[2], visibility: 1 };
      }));
      s.ajouter({ t: i / 12, p: [] }, 640, 480, monde);
    }
    expect(s.reps).toHaveLength(2);
    expect(s.reps.flatMap((r) => r.conseils)).toEqual([]);
    expect(s.ajouter({ t: 7, p: [] }, 640, 480, []).indication).toMatch(/cadre/);
  });
});
