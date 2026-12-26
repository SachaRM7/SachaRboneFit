// Les treize états du Coach, relevés sur les planches de `assets/coach-mascot/masters`.
const H = 0.105;
export const APPUI = { pG: { p: [0.204, 0.0, H], cap: 28 }, pD: { p: [-0.226, 0.0, H], cap: -28 } };
const pend = (k) => ({ p: [k * 0.292, 0.050, 0.412], c: [k, -0.45, 0.1], d: [k * -0.12, 0.10, -1], n: [-k, 0.25, 0], f: [0.95, 0.95, 0.95, 0.9] });
export const TETE = [9, -1, 8];
export const BASE = { bassin: [-0.006, 0, -0.012], br: [0, 3, 0], ventre: [0, 2, 0], buste: [0, 3, 0], cou: [0, -4, 0], tete: TETE, mG: pend(1), mD: pend(-1), ...APPUI };
export const POSES = {
  attention: { emotion: "neutre", ...BASE, mD: { p: [-0.366, 0.075, 0.632], c: [-0.9, -0.1, -1], d: [-0.03, 0.05, 1], n: [0.12, 1, 0], f: [0, 0, 0, 0] } },
  ready: { emotion: "joyeux", ...BASE, mD: { p: [-0.350, 0.045, 0.650], c: [-0.95, 0, -1], d: [0.08, 0.02, 1], n: [1, 0.12, 0], f: [1, 1, 1, 0.95] }, mG: { p: [0.262, 0.075, 0.415], c: [1, -0.45, 0.45], d: [-0.78, 0.12, -0.60], n: [-0.55, -0.75, 0.3], f: [0.95, 0.95, 0.95, 0.9] } },
};
