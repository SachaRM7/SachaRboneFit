import type { Frame, Point } from "./capture";
export const version = "pose-lite-1/fit-1.0";
export const familles = {
  2: {
    nom: "Squat au poids du corps",
    articulation: "Genou",
    camera:
      "De profil, caméra fixe à hauteur des hanches. Inclus les épaules, les hanches et les pieds entiers.",
    joints: [23, 25, 27],
    required: [11, 23, 25, 27, 31],
    haut: 158,
    bas: 109,
    track: 23,
  },
  7: {
    nom: "Tractions en pronation",
    articulation: "Coude",
    camera:
      "De face, en recul. Inclus la barre, les mains, le visage et le bassin, sans autre personne.",
    joints: [11, 13, 15],
    required: [0, 11, 13, 15, 23],
    haut: 149,
    bas: 89,
    track: 11,
  },
  15: {
    nom: "Dips",
    articulation: "Coude",
    camera:
      "De profil, à hauteur des barres. Les poignets, coudes, épaules et le bassin doivent rester visibles.",
    joints: [11, 13, 15],
    required: [11, 13, 15, 23],
    haut: 151,
    bas: 108,
    track: 11,
  },
  20: {
    nom: "Pompes classiques",
    articulation: "Coude",
    camera:
      "De profil, à hauteur des coudes. Garde épaules, mains, hanches et chevilles dans le cadre.",
    joints: [11, 13, 15],
    required: [11, 13, 15, 23, 27],
    haut: 152,
    bas: 103,
    track: 11,
  },
};
export type Famille = keyof typeof familles;
export function angle(a: Point, b: Point, c: Point) {
  const x = a.x - b.x,
    y = a.y - b.y,
    u = c.x - b.x,
    v = c.y - b.y;
  const n = Math.hypot(x, y) * Math.hypot(u, v);
  return n < 1
    ? NaN
    : (Math.acos(Math.max(-1, Math.min(1, (x * u + y * v) / n))) * 180) /
        Math.PI;
}
export type Cycle = {
  start: number;
  bottom: number;
  end: number;
  amplitude: number;
  flexion: number;
  extension: number;
};
const round = (n: number) => Math.round(n * 100) / 100;
export function mesurer(
  frames: Frame[],
  id: Famille,
  width: number,
  height: number,
  coteFixe?: number,
) {
  const spec = familles[id];
  const quality = (f: Frame, side: number) =>
    Math.min(
      ...spec.required.map((k) => {
        const l = f.p[k + side];
        return l && l.x > 0 && l.y > 0 && l.x < width && l.y < height
          ? l.visibility
          : 0;
      }),
    );
  const score = (side: number) =>
    frames.reduce((n, f) => n + quality(f, side), 0);
  const side = coteFixe ?? (score(0) >= score(1) ? 0 : 1);
  const samples = frames.map((f) => {
    const p = (n: number) => f.p[n + side]!;
    if (quality(f, side) < 0.6) return null;
    if (id === 20 && Math.abs(p(11).x - p(27).x) < Math.abs(p(11).y - p(27).y))
      return null;
    if (id === 2 && p(23).y >= p(27).y) return null;
    if (id === 7 && p(15).y >= p(23).y) return null;
    if (id === 15 && (p(15).y <= p(11).y || p(23).y <= p(11).y)) return null;
    const deg = angle(
      p(spec.joints[0]!),
      p(spec.joints[1]!),
      p(spec.joints[2]!),
    );
    if (!Number.isFinite(deg)) return null;
    const line = id === 20 ? angle(p(11), p(23), p(27)) : NaN;
    const other =
      id === 7 && quality(f, 1 - side) >= 0.7
        ? angle(f.p[12 - side]!, f.p[14 - side]!, f.p[16 - side]!)
        : NaN;
    return {
      t: f.t,
      asymmetry: Number.isFinite(other)
        ? Math.round(Math.abs(other - deg))
        : null,
      deg: Math.round(deg),
      alignment: Number.isFinite(line) ? Math.round(line) : null,
      point: p(spec.track),
      visibility: quality(f, side),
    };
  });
  const reps: Cycle[] = [];
  let start: number | null = null,
    bottom: number | null = null,
    min = 180,
    max = 0,
    last = -1,
    previous = 0;
  for (const s of samples) {
    if (!s || s.t - last > 0.21 || s.t <= last) {
      start = bottom = null;
      previous = 0;
      if (!s) continue;
    }
    last = s.t;
    if (s.deg >= spec.haut && previous >= spec.haut) {
      if (
        start != null &&
        bottom != null &&
        bottom - start >= 0.15 &&
        s.t - bottom >= 0.15 &&
        s.t - start <= 15
      ) {
        reps.push({
          start,
          bottom,
          end: s.t,
          amplitude: Math.max(s.deg, max) - min,
          flexion: round(bottom - start),
          extension: round(s.t - bottom),
        });
      }
      start = s.t;
      bottom = null;
      min = 180;
      max = s.deg;
    }
    if (
      start != null &&
      s.deg <= spec.bas &&
      previous <= spec.bas &&
      s.deg < min
    ) {
      bottom = s.t;
      min = s.deg;
    }
    previous = s.deg;
  }
  const valid = samples.filter((s) => !!s);
  const coverage = valid.length / (frames.length || 1);
  return {
    version,
    id,
    width,
    height,
    frames,
    side,
    samples,
    reps,
    coverage,
    valid: valid.length,
  };
}
export type Analyse = ReturnType<typeof mesurer>;
export function rapport(a: Analyse) {
  const { samples, reps, coverage } = a;
  const valid = samples.filter((s) => !!s);
  const deg = valid.map((s) => s.deg);
  const mean = (arr: number[]) => arr.reduce((x, y) => x + y, 0) / arr.length;
  const times = reps.map((r) => r.end - r.start);
  const coefficient =
    times.length >= 2
      ? round(
          (Math.sqrt(mean(times.map((t) => (t - mean(times)) ** 2))) /
            mean(times)) *
            100,
        )
      : null;
  const durations = times
    .map((t, index) => ({ index, delta: Math.abs(t - mean(times)) }))
    .sort((a, b) => a.delta - b.delta);
  const asym = valid.flatMap((s) => (s.asymmetry == null ? [] : [s.asymmetry]));
  const align = valid.flatMap((s) =>
    s.alignment == null ? [] : [s.alignment],
  );
  const confidence =
    coverage < 0.65 || valid.length < 8
      ? "insuffisante"
      : coverage < 0.9 || mean(valid.map((s) => s.visibility)) < 0.8
        ? "limitée"
        : "exploitable";
  const usable = confidence !== "insuffisante";
  const amplitude =
    usable && reps.length
      ? Math.round(mean(reps.map((r) => r.amplitude)))
      : null;
  const ecart =
    usable && reps.length >= 2
      ? Math.max(...reps.map((r) => r.amplitude)) -
        Math.min(...reps.map((r) => r.amplitude))
      : null;
  const alignment = usable && align.length ? Math.round(mean(align)) : null;
  const asymmetry = usable && asym.length >= 10 ? Math.round(mean(asym)) : null;
  const drift = valid.map((s) => s.point.x);
  const stability = usable
    ? round((100 * (Math.max(...drift) - Math.min(...drift))) / a.width)
    : null;
  const corrections: string[] = [];
  if (!usable)
    corrections.push(
      "Reprends la vidéo de plus loin et garde les articulations dans le cadre.",
    );
  else {
    if (!reps.length)
      corrections.push(
        "Filme un cycle entier depuis la position de départ, retour compris.",
      );
    if (coefficient != null && coefficient > 20)
      corrections.push(
        "Compare les temps des cycles. Si tu visais un rythme constant, espace les répétitions.",
      );
    if (ecart != null && ecart > 15)
      corrections.push(
        "L’amplitude visible varie. Compare les points de retournement avant de modifier ton geste.",
      );
    if (alignment != null && alignment < 160)
      corrections.push(
        "Vérifie de profil si épaules et bassin remontent ensemble.",
      );
    if (asymmetry != null && asymmetry > 18)
      corrections.push(
        "Vérifie le centrage de la caméra avant d’interpréter l’écart entre les coudes.",
      );
  }
  return {
    confidence,
    angleMin: usable ? Math.min(...deg) : null,
    angleMax: usable ? Math.max(...deg) : null,
    repetitions: usable ? reps.length : null,
    coefficient: usable ? coefficient : null,
    amplitude,
    ecart,
    alignment,
    asymmetry,
    stability,
    representative: usable ? durations[0]?.index : null,
    corrections: corrections.slice(0, 3),
  };
}
