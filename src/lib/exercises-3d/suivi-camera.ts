import type { PointMonde, SuiviCamera } from "@/lib/video/camera";
import { anglesDe, correcteur, type Reference, type Repetition } from "./correction";
import type { V } from "./maths";

/** Indices MediaPipe des points utilisés par le correcteur. */
const POINTS: Record<string, number> = {
  epauleG: 11, epauleD: 12, coudeG: 13, coudeD: 14, poignetG: 15, poignetD: 16,
  hancheG: 23, hancheD: 24, genouG: 25, genouD: 26, chevilleG: 27, chevilleD: 28,
};
const TRAITS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]] as const;
const VISIBLE = 0.55;

/**
 * Branche le correcteur sur la caméra de l'app. Les angles viennent des points 3D :
 * ils restent justes même si le téléphone n'est pas exactement de profil.
 */
export function suiviCorrection(ref: Reference): SuiviCamera & { reps: Repetition[] } {
  const c = correcteur(ref);
  return {
    reps: c.reps,
    couper: () => c.couper(),
    ajouter({ t, p }, _w, _h, monde: PointMonde[]) {
      const lire = (nom: string): V | null => {
        const m = monde[POINTS[nom]!];
        // MediaPipe : Y vers le bas, Z vers la caméra en négatif.
        return m && m.visibility >= VISIBLE ? [m.x, -m.y, -m.z] : null;
      };
      const vu = monde.length > 0;
      const r = c.ajouter(anglesDe(lire), t);
      const derniere = c.reps.at(-1);
      const bon = !derniere?.conseils.length;
      return {
        total: c.reps.length,
        nouveau: r.nouvelle !== null,
        indication: vu ? r.indication : "Place-toi en entier dans le cadre.",
        observation: r.angle === null ? null : { deg: Math.round(r.angle) },
        dernier: derniere ? { flexion: derniere.duree, extension: 0 } : null,
        tracer(ctx) {
          ctx.lineCap = "round";
          ctx.lineWidth = 4;
          ctx.strokeStyle = bon ? "#ffffff" : "#ffb08f";
          for (const [a, b] of TRAITS) {
            const u = p[a], v = p[b];
            if (!u || !v || u.visibility < VISIBLE || v.visibility < VISIBLE) continue;
            ctx.beginPath();
            ctx.moveTo(u.x, u.y);
            ctx.lineTo(v.x, v.y);
            ctx.stroke();
          }
          ctx.fillStyle = "#ff6a35";
          for (const i of Object.values(POINTS)) {
            const q = p[i];
            if (!q || q.visibility < VISIBLE) continue;
            ctx.beginPath();
            ctx.arc(q.x, q.y, 6, 0, Math.PI * 2);
            ctx.fill();
          }
        },
      };
    },
  };
}
