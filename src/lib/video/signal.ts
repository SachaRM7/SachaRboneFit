import { z } from "zod";
import { version } from "./mesures";
export const mesures = z.strictObject({
  confidence: z.enum(["exploitable", "limitée", "insuffisante"]),
  coverage: z.number().min(0).max(1),
  repetitions: z.int().nonnegative().max(250).nullable(),
  amplitude: z.number().min(0).max(180).nullable(),
  coefficient: z.number().nonnegative().max(2000).nullable(),
  ecart: z.number().min(0).max(180).nullable(),
});
export type Mesures = z.infer<typeof mesures>;
export type Signal = {
  mouvement: number;
  mesures: Mesures;
  version: string;
  applique: boolean;
  createdAt: Date;
};
export function proposition(m: Mesures) {
  if (
    m.confidence !== "exploitable" ||
    m.coverage < 0.9 ||
    (m.repetitions ?? 0) < 3
  )
    return null;
  if ((m.ecart ?? 0) > 15) return "L’amplitude visible varie de plus de 15°.";
  if ((m.coefficient ?? 0) > 20)
    return "Les durées varient de plus de 20 % autour de leur moyenne.";
  return null;
}
export function maintien(s: Signal, now: number) {
  const age = now - s.createdAt.getTime();
  return s.applique && s.version === version && age >= 0 && age < 14 * 86400000
    ? proposition(s.mesures)
    : null;
}
