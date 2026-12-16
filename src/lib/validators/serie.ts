import { z } from "zod";
import { mesureSchema } from "@/lib/engine/mesures";

export const serieSchema = z.object({
  exerciseInstanceId: z.string().uuid(),
  numeroSerie: z.number().int().positive(),
  repsEffectuees: z.number().int().nonnegative().nullable(),
  charge: z.number().nonnegative().nullable(),
  mesure: mesureSchema.nullish(),
  rpeEffectif: z.number().min(1).max(10).nullish(),
  tempoRespecte: z.boolean().nullish(),
  reposReelSecondes: z.number().int().nonnegative().nullish(),
  notes: z.string().nullish(),
});
