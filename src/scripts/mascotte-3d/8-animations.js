// Phase 6 — les animations, posées clé par clé sur les contrôleurs. 24 images par seconde.
// Une boucle par état (elle repart de sa pose exacte), et quatre gestes brefs qui y reviennent.
import { poser } from "./poser.js"; import { POSES } from "./poses.js";
const D = bpy.data, C = bpy.context, rig = D.objects.get("Rig"), sc = C.scene; sc.render.fps = 24;
const TAU = Math.PI * 2, plus = (a, b = [0, 0, 0]) => a.map((v, i) => v + (b[i] ?? 0));
/** Ajoute des écarts à une pose : bassin, tête, buste, mains. */
const varier = (p, e) => { const r = { ...p }; for (const k of ["bassin", "br", "ventre", "buste", "cou", "tete"]) if (e[k]) r[k] = plus(p[k], e[k]); for (const k of ["mG", "mD"]) if (e[k]) { const { p: d, d: dd, n: dn, f, ...x } = e[k]; r[k] = { ...p[k], ...x, p: plus(p[k].p, d), d: plus(p[k].d, dd), n: plus(p[k].n, dn), f: f ?? p[k].f }; } for (const k of ["pG", "pD"]) if (e[k]) r[k] = { ...p[k], p: plus(p[k].p, e[k].p), pointe: (p[k].pointe ?? 0) + (e[k].pointe ?? 0) }; return r; };
const fondu = (a, b, k) => { const m = (u, v) => (typeof u === "number" ? u + ((v ?? u) - u) * k : Array.isArray(u) ? u.map((x, i) => m(x, v?.[i])) : u && typeof u === "object" ? Object.fromEntries(Object.keys(u).map((q) => [q, m(u[q], v?.[q])])) : u); return m(a, b); };
/** Le souffle commun : le buste s'ouvre, le bassin descend à peine, la tête suit avec retard. */
const souffle = (t, n = 1, a = 1) => { const s = Math.sin(TAU * n * t), r = Math.sin(TAU * n * t - 0.9); return { bassin: [0, 0, -0.0035 * a * (1 - s) / 2], ventre: [0.5 * a * s, 0, 0], buste: [-1.3 * a * s, 0, 0], tete: [0.9 * a * r, 0, 0] }; };
const somme = (...l) => { const r = {}; for (const e of l) for (const [k, v] of Object.entries(e)) r[k] = Array.isArray(v) ? plus(v, r[k]) : v; return r; };
const bosse = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)) ** 2);
const P = POSES, onde = (t, n = 1, d = 0) => Math.sin(TAU * (n * t + d));

const CLIPS = {
  attention: [96, 6, (t) => { const q = bosse(t, 0.08, 0.26) + bosse(t, 0.26, 0.46); return varier(P.attention, somme(souffle(t, 1), { buste: [1.5 * q, 0, 0], tete: [0, 0, onde(t) * 0.8], mD: { p: [0, 0.028 * q, 0.004 * q] } })); }],
  ready: [96, 6, (t) => { const q = bosse(t, 0.05, 0.22) + bosse(t, 0.22, 0.42); return varier(P.ready, somme(souffle(t, 1), { bassin: [0, 0, -0.010 * q], buste: [0, -1.5 * q, 0], tete: [-1 * q, 0, 1.6 * q + 0.8 * onde(t)], mD: { p: [0.004 * q, 0.004, -0.030 * q] } })); }],
  analyse: [144, 8, (t) => { const q = bosse(t, 0.30, 0.42) + bosse(t, 0.42, 0.54); return varier(P.analyse, somme(souffle(t, 2, 0.8), { tete: [1.5 * onde(t), 3 * onde(t, 1, 0.1), -2.5 * bosse(t, 0.6, 0.98)], mD: { p: [0, 0, 0], d: [-0.05 * q, 0, 0], f: [0.15 + 0.20 * q, 0.95, 0.95, -0.35] } })); }],
  technique: [120, 6, (t) => { const q = bosse(t, 0.10, 0.24) + bosse(t, 0.24, 0.38), o = bosse(t, 0.5, 0.95); return varier(P.technique, somme(souffle(t, 1), { tete: [0, 4 * q - 3 * o, 1.2 * onde(t)], mD: { p: [0.006 * q, 0.014 * q, 0.010 * q] }, mG: { p: [0.006 * o, 0.010 * o, 0.018 * o], n: [0, 0.15 * o, 0] } })); }],
  planification: [120, 6, (t) => { const q = bosse(t, 0.12, 0.27) + bosse(t, 0.27, 0.42); return varier(P.planification, somme(souffle(t, 1, 0.7), { tete: [0, 5 * bosse(t, 0.08, 0.5), 1.2 * onde(t)], mD: { p: [0.024 * q, 0.004 * q, 0] } })); }],
  // Curl alterné : un bras monte pendant que l'autre descend, coudes fixes.
  training: [96, 6, (t) => { const u = (1 - Math.cos(TAU * t)) / 2, a = P.training; const bas = { p: [-0.318, 0.070, 0.420], c: [-0.9, -0.6, 0.2], d: [-0.16, 0.10, -1], n: [0.42, 0.88, -0.1], f: a.mD.f }, haut = { p: [0.330, 0.150, 0.645], c: [0.7, 0, -1], d: [0.12, 0.10, 1], n: [-0.42, -0.88, 0.1], f: a.mG.f };
    const arcM = (x, y, k, s) => { const m = { p: [s * 0.345, 0.205, 0.520], c: [s * 0.8, -0.3, -0.5], d: [s * 0.05, 1, 0.05], n: [-s * 0.35, 0, k > 0 ? 1 : 1], f: x.f }; const A = { ...x }, B2 = { ...y }; return k < 0.5 ? fondu(A, m, k * 2) : fondu(m, B2, k * 2 - 1); };
    const g0 = { ...a.mG, n: [-0.45, 0.85, 0.1] }; return varier({ ...a, mD: arcM(a.mD, bas, u, -1), mG: arcM(g0, haut, u, 1) }, somme(souffle(t, 2, 0.6), { buste: [0, 0, 2.0 * Math.cos(TAU * t)], tete: [0, 0, 1.2 * onde(t)] })); }],
  repos: [168, 8, (t) => varier(P.repos, somme(souffle(t, 1, 1.9), { tete: [1.5 + 1.8 * onde(t, 1, -0.2), 0, 1.5 * onde(t, 1, 0.1)] }))],
  encouragement: [96, 6, (t) => { const q = bosse(t, 0.05, 0.25) + 0.6 * bosse(t, 0.25, 0.42); return varier(P.encouragement, somme(souffle(t, 1), { bassin: [0, 0, -0.008 * q], tete: [-1.5 * q, 0, 2.5 * q + 0.8 * onde(t)], mD: { p: [0, 0.030 * q, 0.012 * q] } })); }],
  progres: [48, 4, (t) => { const s = Math.abs(Math.sin(TAU * t)), k = Math.max(0, Math.sin(TAU * t)); return varier(P.progres, { bassin: [0, 0, -0.020 + 0.024 * s], buste: [-2 * s, 0, 1.6 * onde(t)], tete: [-2 * s, 0, 2.2 * onde(t, 1, -0.06)], mD: { p: [0, 0, 0.022 * k] }, mG: { p: [0, 0, 0.022 * Math.max(0, -Math.sin(TAU * t))] } }); }],
  calibration: [120, 5, (t) => { const e = bosse(t, 0.04, 0.60), r = bosse(t, 0.62, 0.96); return varier(P.calibration, somme(souffle(t, 1, 0.7), { tete: [3 * e - 5 * r, 2 * e - 5 * r, 0.8 * onde(t)], mD: { p: [e * 0.009 * onde(t, 5), 0, e * 0.006 * onde(t, 9)] } })); }],
  debrief: [120, 6, (t) => { const q = bosse(t, 0.08, 0.22) + 0.7 * bosse(t, 0.22, 0.36), o = bosse(t, 0.45, 0.92); return varier(P.debrief, somme(souffle(t, 1), { tete: [5 * q, 4 * o, 1.0 * onde(t)], mG: { p: [0.004 * o, 0.014 * o, 0.014 * o] } })); }],
  intervention: [96, 6, (t) => { const e = bosse(t, 0.05, 0.62), w = e * Math.sin(TAU * 3 * t); return varier(P.intervention, somme(souffle(t, 1), { tete: [1.5 * e, 0, 1.6 * w], mD: { p: [0.010 * w, 0.004 * e, 0], d: [0.16 * w, 0, 0] } })); }],
  beast: [96, 6, (t) => { const q = bosse(t, 0.04, 0.34) + bosse(t, 0.44, 0.74); return varier(P.beast, somme(souffle(t, 1, 0.8), { buste: [-2.5 * q, 0, 1.2 * onde(t)], tete: [-2 * q, 0, 1.5 * onde(t)], mD: { p: [0.022 * q, 0.006 * q, -0.012 * q] }, mG: { p: [-0.022 * q, 0.006 * q, -0.012 * q] } })); }],
  // --- Gestes brefs, depuis la pose « ready » détendue.
  salut: [60, 4, (t) => { const e = Math.min(1, Math.max(0, Math.min(t / 0.18, (1 - t) / 0.20))), k = e * e * (3 - 2 * e), w = k * Math.sin(TAU * 3 * t); const cible = varier(P.attention, { bassin: [0, 0, 0.004], tete: [-2, 0, 3], mD: { p: [0.01 * w, 0.01, 0.045], d: [0.30 * w, 0, 0], e: 1.6 } }); return varier(fondu({ ...P.ready }, cible, k), { tete: [0, 0, 2 * w] }); }],
  hochement: [36, 3, (t) => { const q = bosse(t, 0, 0.5) + 0.7 * bosse(t, 0.5, 1); return varier(P.ready, { cou: [3 * q, 0, 0], tete: [8 * q, 0, 0], buste: [1.5 * q, 0, 0] }); }],
  saut: [44, 2, (t) => { const k = Math.min(1, Math.max(0, Math.min(t / 0.24, (1 - t) / 0.22))), s = k * k * (3 - 2 * k), v = t > 0.26 && t < 0.62 ? 4 * ((t - 0.26) / 0.36) * (1 - (t - 0.26) / 0.36) : 0, fl = 0.055 * bosse(t, 0.04, 0.28) + 0.050 * bosse(t, 0.60, 0.86); const h = 0.062 * v; return varier(fondu(P.ready, P.progres, s), { bassin: [0, 0, h - fl], buste: [2 * (fl / 0.05) - 4 * v, 0, 0], pG: { p: [0, 0, h * 0.94], pointe: -16 * v }, pD: { p: [0, 0, h * 0.94], pointe: -16 * v } }); }],
  surprise: [36, 3, (t) => { const q = bosse(t, 0, 0.45), r = 0.35 * bosse(t, 0.45, 1); return varier(P.ready, { bassin: [0, 0, -0.030 * r + 0.012 * q], buste: [-5 * q + 2 * r, 0, 0], tete: [-7 * q + 3 * r, 0, -3 * q], mD: { p: [-0.012 * q, 0.02 * q, 0.022 * q] } }); }],
};
rig.animation_data_create(); for (const a of [...D.actions]) D.actions.remove(a);
const bilan = {};
for (const [nom, [T, pas, f]] of Object.entries(CLIPS)) { if (params.seuls && !params.seuls.includes(nom)) continue; const a = D.actions.new(nom); a.use_fake_user = true; rig.animation_data.action = a; for (let i = 0; i <= T; i += pas) { poser(rig, f(i / T), i); } a.use_frame_range = true; a.frame_start = 0; a.frame_end = T; if (![...["salut", "hochement", "saut", "surprise"]].includes(nom)) a.use_cyclic = true; bilan[nom] = T / 24; }
sc.frame_start = 0; sc.frame_end = 168; bilan;
