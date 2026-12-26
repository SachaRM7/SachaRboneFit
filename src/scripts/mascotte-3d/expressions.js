// Phase 5 — les expressions du Coach : chaque œil et la bouche sont un contour de même nombre de points,
// donc passer d'une émotion à l'autre, c'est déplacer des points. Mesures relevées sur les planches ;
// origine au centre de l'œil ou de la bouche, y vers le haut.
export const N = 56;

function echantillonner(points) {
  const L = [0]; const n = points.length;
  for (let i = 1; i <= n; i++) { const a = points[i - 1], b = points[i % n]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const T = L[n]; const r = []; let j = 0;
  for (let i = 0; i < N; i++) {
    const s = (i / N) * T; while (L[j + 1] < s) j++;
    const a = points[j], b = points[(j + 1) % n], k = (s - L[j]) / (L[j + 1] - L[j] || 1);
    r.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  }
  return r;
}
/** Un trait épais le long d'une courbe, bouts ronds. Part du bout gauche, passe par le haut. */
function trait(f, e) {
  const h = [], b = []; const n = 40;
  const nor = (t) => { const a = f(Math.max(0, t - 0.01)), c = f(Math.min(1, t + 0.01)); const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [-(c[1] - a[1]) / l, (c[0] - a[0]) / l]; };
  for (let i = 0; i <= n; i++) { const t = i / n, p = f(t), m = nor(t), k = e(t); h.push([p[0] + m[0] * k, p[1] + m[1] * k]); b.push([p[0] - m[0] * k, p[1] - m[1] * k]); }
  const bout = (t, s) => { const p = f(t), m = nor(t), k = e(t), r = []; for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; const c = Math.cos(a), d = Math.sin(a) * s; r.push([p[0] + k * (m[0] * c + m[1] * d), p[1] + k * (m[1] * c - m[0] * d)]); } return r; };
  // gauche (milieu du bout) → haut → droite → bas → gauche
  const g = bout(0, -1).reverse(), d = bout(1, 1);
  return echantillonner([...g.slice(5), ...h, ...d, ...b.reverse(), ...g.slice(0, 5)]);
}
const arc = (l, h, e, sens = 1) => trait((t) => { const a = Math.PI * (1 - t); return [Math.cos(a) * l, sens * (Math.sin(a) - 0.5) * h]; }, () => e);
/** Un disque dont une paupière droite coupe le haut (`haut` : 1 ouvert, 0 fermé), penchée de `pente`. */
function disque(r, haut = 1, pente = 0, bas = 1, ry = r) {
  const y0 = -ry + 2 * ry * haut, y1 = ry - 2 * ry * bas; const pts = [];
  for (let i = 0; i < 160; i++) {
    const a = Math.PI - (i / 160) * 2 * Math.PI; const x = Math.cos(a) * r; let y = Math.sin(a) * ry;
    if (haut < 1) y = Math.min(y, y0 + x * pente); if (bas < 1) y = Math.max(y, y1);
    pts.push([x, y]);
  }
  return echantillonner(pts);
}
const sourire = (l, creux, e) => trait((t) => { const x = (t - 0.5) * 2; return [x * l, (x * x - 0.5) * creux]; }, (t) => e * (0.62 + 0.38 * Math.sin(Math.PI * t)));
/** La bouche ouverte : un bord haut à peine creusé, un bas bien rond. */
function rire(l, h, creux = 0.012) {
  const p = []; const n = 60, r = 0.16;
  for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * 2; p.push([x * l * (1 - r * 0.1), -creux * (1 - x * x) + h * 0.42 - (Math.abs(x) > 1 - r ? ((Math.abs(x) - 1 + r) / r) ** 2 * h * 0.12 : 0)]); }
  for (let i = 1; i < n; i++) { const a = (i / n) * Math.PI; p.push([Math.cos(a) * l * (1 + 0.02 * Math.sin(a)), h * 0.30 - Math.sin(a) ** 0.82 * h * 0.88]); }
  return echantillonner(p);
}
const coeur = (r) => { const p = []; for (let i = 0; i < 120; i++) { const a = Math.PI * 1.5 - (i / 120) * 2 * Math.PI; const s = Math.sin(a), c = Math.cos(a); p.push([(-r * 16 * s ** 3) / 15 * -1, (r * (13 * c - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))) / 15]); } const k = p.reduce((m, q, i) => (q[0] < p[m][0] ? i : m), 0); return echantillonner([...p.slice(k), ...p.slice(0, k)]); };

const ROND = disque(0.046), JOIE = arc(0.0415, 0.043, 0.0122), DORT = arc(0.0455, 0.030, 0.0125, -1), PETIT = sourire(0.040, 0.020, 0.0125);
export const EXPRESSIONS = {
  neutre: { g: ROND, d: ROND, b: trait((t) => [(t - 0.5) * 0.056, 0], () => 0.0145) },
  joyeux: { g: JOIE, d: JOIE, b: rire(0.048, 0.062), pg: [0, -0.012], pd: [0, -0.012] },
  euphorique: { g: JOIE, d: JOIE, b: rire(0.047, 0.080), pg: [0, 0.004], pd: [0, 0.004], pb: [0, -0.008] },
  satisfait: { g: arc(0.043, 0.030, 0.012), d: arc(0.043, 0.030, 0.012), b: sourire(0.046, 0.024, 0.0125), pg: [0, -0.008], pd: [0, -0.008] },
  determine: { g: disque(0.047, 0.60, -0.10), d: disque(0.047, 0.60, 0.10), b: sourire(0.043, 0.018, 0.013), pg: [0, 0.004], pd: [0, 0.004] },
  pensif: { g: disque(0.047, 0.62, 0.06), d: disque(0.047, 0.62, -0.06), b: sourire(0.041, 0.018, 0.0125), pg: [0, 0.004], pd: [0, 0.004] },
  malin: { g: disque(0.043, 0.78, 0.02), d: disque(0.043, 0.78, 0.10), b: sourire(0.041, 0.019, 0.0125) },
  attentif: { g: disque(0.037), d: disque(0.037), b: sourire(0.042, 0.020, 0.0125) },
  curieux: { g: disque(0.043), d: disque(0.043), b: PETIT },
  concentre: { g: disque(0.043, 0.76, -0.10), d: disque(0.043, 0.88, 0.22), b: sourire(0.040, 0.021, 0.0125) },
  serein: { g: DORT, d: DORT, b: sourire(0.043, 0.022, 0.0125), pg: [0, -0.012], pd: [0, -0.012] },
  clin: { g: ROND, d: arc(0.040, 0.026, 0.0125), b: sourire(0.047, 0.024, 0.013) },
  surpris: { g: disque(0.050), d: disque(0.050), b: disque(0.020, 1, 0, 1, 0.024) },
  inquiet: { g: disque(0.044, 0.84, 0.30), d: disque(0.044, 0.84, -0.30), b: sourire(0.036, -0.016, 0.0115) },
  endormi: { g: trait((t) => [(t - 0.5) * 0.086, 0], () => 0.0105), d: trait((t) => [(t - 0.5) * 0.086, 0], () => 0.0105), b: disque(0.012), pg: [0, -0.014], pd: [0, -0.014] },
  coeurs: { g: coeur(0.046), d: coeur(0.046), b: rire(0.044, 0.056) },
};


