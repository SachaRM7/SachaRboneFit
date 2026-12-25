import { clamp, dot, lerp, norm, sub, type V } from "./maths";
import { calculer, type Mouvement } from "./mouvement";

/**
 * Le correcteur : il compare les angles du corps filmé à ceux du mannequin 3D.
 *
 * Chaque mouvement est sa propre référence. On n'écrit donc aucune règle par
 * exercice : l'articulation qui bouge le plus donne l'avancement de la répétition,
 * et les autres doivent se trouver là où le mannequin les a au même avancement.
 */
export const ARTICULATIONS = ["coude", "epaule", "hanche", "genou"] as const;
export type Articulation = (typeof ARTICULATIONS)[number];
const NOMS: Record<Articulation, string> = { coude: "Coude", epaule: "Épaule", hanche: "Hanche", genou: "Genou" };
const PLURIELS: Record<Articulation, string> = { coude: "tes coudes", epaule: "tes bras", hanche: "tes hanches", genou: "tes genoux" };
/** Points nécessaires, dans l'ordre : sommet de l'angle au milieu. */
const TRIPLETS: Record<Articulation, [string, string, string]> = {
  coude: ["epaule", "coude", "poignet"],
  epaule: ["coude", "epaule", "hanche"],
  hanche: ["epaule", "hanche", "genou"],
  genou: ["hanche", "genou", "cheville"],
};
export type Angles = Record<Articulation, [gauche: number | null, droite: number | null]> & { buste: number | null };

/** Angle intérieur en degrés : 180 = membre tendu. */
export const angle = (a: V, b: V, c: V) =>
  (Math.acos(clamp(dot(norm(sub(a, b)), norm(sub(c, b))), -1, 1)) * 180) / Math.PI;

export function anglesDe(lire: (nom: string) => V | null): Angles {
  const mesure = (j: Articulation, c: "G" | "D") => {
    const p = TRIPLETS[j].map((n) => lire(n + c));
    return p.every((x): x is V => x !== null) ? angle(p[0]!, p[1]!, p[2]!) : null;
  };
  const r = Object.fromEntries(ARTICULATIONS.map((j) => [j, [mesure(j, "G"), mesure(j, "D")]])) as unknown as Angles;
  const e = [lire("epauleG"), lire("epauleD")], h = [lire("hancheG"), lire("hancheD")];
  const cote = e[0] && h[0] ? 0 : e[1] && h[1] ? 1 : -1;
  // Inclinaison du buste : 0 debout, 90 à l'horizontale.
  r.buste = cote < 0 ? null : (Math.acos(clamp(norm(sub(e[cote]!, h[cote]!))[1], -1, 1)) * 180) / Math.PI;
  return r;
}
export const anglesPose = (pts: Record<string, V>) => anglesDe((n) => pts[n] ?? null);

export interface Reference {
  pilote: Articulation;
  /** Côté qui travaille quand le mouvement est unilatéral. */
  cote: 0 | 1 | null;
  depart: number;
  fin: number;
  /** Angles attendus, de l'avancement 0 à 1. */
  serie: Angles[];
}
const PAS = 24;
/** `null` : trop peu d'amplitude, ou mouvement cyclique, pour une correction utile. */
export function reference(m: Mouvement): Reference | null {
  if (m.cycle || m.enchaine) return null;
  const serie = Array.from({ length: PAS + 1 }, (_, i) => anglesPose(calculer(m, i / PAS).pose.pts));
  let mieux: { j: Articulation; c: 0 | 1; a: number } | null = null;
  const ampl = (j: Articulation, c: 0 | 1) => Math.abs(serie[PAS]![j][c]! - serie[0]![j][c]!);
  for (const j of ARTICULATIONS)
    for (const c of [0, 1] as const) {
      const a = ampl(j, c);
      if (!mieux || a > mieux.a + 0.5) mieux = { j, c, a };
    }
  if (!mieux || mieux.a < 25) return null;
  const autre = ampl(mieux.j, mieux.c ? 0 : 1);
  const pilote = mieux.j;
  const cote = autre > mieux.a * 0.6 ? null : mieux.c;
  const depart = moyenne(serie[0]![pilote], cote)!, fin = moyenne(serie[PAS]![pilote], cote)!;
  // Un aller qui revient sur lui-même (squat puis montée sur pointes, épaulé) ne se
  // lit pas sur une seule articulation : mieux vaut ne rien dire que corriger à tort.
  let avant = 0;
  for (const a of serie) {
    const x = (moyenne(a[pilote], cote)! - depart) / (fin - depart);
    if (x < avant - 0.04 || x > 1.05) return null;
    avant = Math.max(avant, x);
  }
  return Math.abs(fin - depart) < 20 ? null : { pilote, cote, depart, fin, serie };
}
const moyenne = (v: [number | null, number | null], cote: 0 | 1 | null) =>
  cote !== null ? v[cote] : v[0] !== null && v[1] !== null ? (v[0] + v[1]) / 2 : (v[0] ?? v[1]);
export const avancement = (r: Reference, a: Angles) => {
  const v = moyenne(a[r.pilote], r.cote);
  return v === null ? null : (v - r.depart) / (r.fin - r.depart);
};
/** Angles attendus à l'avancement réel : l'avancement suit l'articulation pilote. */
function attendu(r: Reference, x: number): Angles {
  let i = 0;
  while (i < r.serie.length - 2 && avancement(r, r.serie[i + 1]!)! < x) i++;
  const a = r.serie[i]!, b = r.serie[i + 1]!;
  const xa = avancement(r, a)!, xb = avancement(r, b)!;
  const t = clamp((x - xa) / (xb - xa || 1), 0, 1);
  const res = Object.fromEntries(ARTICULATIONS.map((j) => [j, [lerp(a[j][0]!, b[j][0]!, t), lerp(a[j][1]!, b[j][1]!, t)]])) as unknown as Angles;
  res.buste = lerp(a.buste!, b.buste!, t);
  return res;
}

export interface Conseil {
  cle: "amplitude" | "buste" | "symetrie" | "tempo" | Articulation;
  texte: string;
}
export interface Repetition {
  duree: number;
  /** Part de l'amplitude de référence, 1 = complète. */
  amplitude: number;
  conseils: Conseil[];
}
/**
 * Seuils de reproche. La pose estimée par un téléphone se trompe couramment de 15 à
 * 20° (mesuré en filmant le mannequin) : en dessous, on se tait. Mieux vaut manquer
 * un petit défaut que corriger un geste juste.
 */
const SEUILS = { amplitude: 0.66, buste: 17, symetrie: 28, articulation: 32, duree: 1 };
const deg = (v: number) => `${Math.round(v)}°`;

/** Suit des angles image par image, compte les répétitions et formule un conseil à la fois. */
export function correcteur(r: Reference) {
  let phase: "attente" | "depart" | "aller" = "attente";
  let debut = 0, sommet = 0, angleSommet = r.depart;
  let ecarts = new Map<Conseil["cle"], { somme: number; n: number }>();
  const reps: Repetition[] = [];
  let lisse: number | null = null;
  /** Dernier essai trop court pour compter : on le dit, sans l'ajouter aux répétitions. */
  let essai: string | null = null;
  const noter = (cle: Conseil["cle"], v: number) => {
    const e = ecarts.get(cle) ?? { somme: 0, n: 0 };
    ecarts.set(cle, { somme: e.somme + v, n: e.n + 1 });
  };
  const moyen = (cle: Conseil["cle"]) => {
    const e = ecarts.get(cle);
    return e && e.n >= 3 ? e.somme / e.n : 0;
  };
  const plusLoin = () => `Va plus loin : ${NOMS[r.pilote].toLowerCase()} à ${deg(angleSommet)}, vise ${deg(r.fin)}.`;
  function conclure(t: number): Repetition {
    const duree = t - debut;
    const conseils: Conseil[] = [];
    if (sommet < SEUILS.amplitude)
      conseils.push({ cle: "amplitude", texte: plusLoin() });
    const b = moyen("buste");
    if (Math.abs(b) > SEUILS.buste)
      conseils.push({ cle: "buste", texte: b > 0 ? `Redresse le buste : ${deg(b)} de trop vers l’avant.` : `Ne te jette pas en arrière : ${deg(-b)} d’écart au buste.` });
    const s = moyen("symetrie");
    if (Math.abs(s) > SEUILS.symetrie) conseils.push({ cle: "symetrie", texte: `Équilibre les deux côtés : ${deg(Math.abs(s))} d’écart entre gauche et droite.` });
    for (const j of ARTICULATIONS) {
      if (j === r.pilote) continue;
      const e = moyen(j);
      if (Math.abs(e) > SEUILS.articulation) conseils.push({ cle: j, texte: `${e < 0 ? "Ouvre" : "Ferme"} un peu ${PLURIELS[j]} : ${deg(Math.abs(e))} d’écart avec le modèle.` });
    }
    if (duree < SEUILS.duree) conseils.push({ cle: "tempo", texte: "Ralentis : garde le contrôle à l’aller comme au retour." });
    return { duree, amplitude: sommet, conseils };
  }
  return {
    reps,
    couper() {
      phase = "attente";
      lisse = null;
      essai = null;
      ecarts = new Map();
    },
    ajouter(a: Angles, t: number): { x: number | null; angle: number | null; nouvelle: Repetition | null; indication: string } {
      const brut = avancement(r, a);
      if (brut === null) return { x: null, angle: null, nouvelle: null, indication: `${NOMS[r.pilote]} hors champ : recule un peu.` };
      lisse = lisse === null ? brut : lerp(lisse, brut, 0.6);
      const x = lisse;
      const mesure = moyenne(a[r.pilote], r.cote)!;
      let nouvelle: Repetition | null = null;
      if (phase !== "aller" && x < 0.22) {
        phase = "depart";
        debut = t;
      } else if (phase === "depart" && x > 0.3) {
        phase = "aller";
        sommet = 0;
        ecarts = new Map();
      }
      if (phase === "aller") {
        if (x > sommet) {
          sommet = x;
          angleSommet = mesure;
        }
        const ref = attendu(r, clamp(x, 0, 1));
        if (x > 0.35) {
          // L'élan se voit en fin de trajet, pas au départ.
          if (x > 0.6 && a.buste !== null) noter("buste", a.buste - ref.buste!);
          const [g, d] = a[r.pilote];
          if (r.cote === null && g !== null && d !== null) noter("symetrie", g - d - (ref[r.pilote][0]! - ref[r.pilote][1]!));
          for (const j of ARTICULATIONS) {
            const v = moyenne(a[j], r.cote), w = moyenne(ref[j], r.cote);
            if (j !== r.pilote && v !== null && w !== null) noter(j, v - w);
          }
        }
        if (x < 0.18) {
          // En dessous, c'est un ajustement de position, pas une répétition.
          if (sommet > 0.4) {
            nouvelle = conclure(t);
            reps.push(nouvelle);
            essai = null;
          } else essai = plusLoin();
          phase = "depart";
          debut = t;
        }
      }
      const indication = phase === "attente" ? "Mets-toi en position de départ." : (essai ?? reps.at(-1)?.conseils[0]?.texte ?? (reps.length ? "Bonne répétition, garde ce geste." : "Suivi prêt, commence."));
      return { x, angle: mesure, nouvelle, indication };
    },
  };
}
export const nomArticulation = (j: Articulation) => NOMS[j];

/**
 * Le premier trajet freine-t-il la charge ? On regarde si le corps et ce qu'il
 * porte descendent. Sur une pile de poids, le premier trajet soulève toujours.
 */
export function premierTrajet(m: Mouvement): "excentrique" | "concentrique" {
  if (m.premier) return m.premier;
  if (m.charge?.type === "pile") return "concentrique";
  const hauteur = (u: number) => {
    const p = calculer(m, u).pose.pts;
    const mains = (p.priseG![1] + p.priseD![1]) / 2;
    const corps = (p.bassin![1] + p.thorax![1]) / 2;
    return m.charge ? mains * 1.4 + corps : corps * 2 + (p.genouG![1] + p.genouD![1]) * 0.2;
  };
  return hauteur(1) < hauteur(0) - 0.01 ? "excentrique" : "concentrique";
}
