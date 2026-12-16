import { createHash } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { sessionLogs, setLogs, gyms } from "@/db/schema";
import { mouvement, format, convention } from "@/lib/street/fit";
import { mesureSchema } from "@/lib/engine/mesures";
import { instanceStreet, Refus } from "./street";
import { motifSerieInvalide } from "@/lib/engine/serie-realisee";
const number = z.union([
  z.number(),
  z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .transform(Number),
]);
// Colonnes du sérialiseur fzth-2, src/storage.js. Chaque valeur présente
// est enveloppée dans un tableau à un élément. null signifie « absent ».
const colonnes = [
  "index",
  "eid",
  "title",
  "unit",
  "timed",
  "count",
  "duration",
  "target",
  "planned",
  "rest",
  "restGoal",
  "kg",
  "quality",
  "rpe",
  "rir",
  "pain",
] as const;
function deplier(row: unknown) {
  if (
    !Array.isArray(row) ||
    row.length !== colonnes.length + 1 ||
    !row[0] ||
    typeof row[0] !== "object" ||
    Array.isArray(row[0])
  )
    throw new Refus("Série compacte illisible");
  const values = { ...row[0] };
  for (const [i, k] of colonnes.entries()) {
    const cell = row[i + 1];
    if (Object.hasOwn(values, k)) throw new Refus("Valeur en double");
    if (cell === null) continue;
    if (!Array.isArray(cell) || cell.length !== 1)
      throw new Refus("Série compacte illisible");
    values[k] = cell[0];
  }
  return values;
}
const ligne = z.object({
  eid: z.int(),
  count: number,
  timed: z.boolean().optional(),
  unit: z.string().optional(),
  kg: number.nullish(),
  leftKg: number.nullish(),
  rightKg: number.nullish(),
  out: number.nullish(),
  back: number.nullish(),
  rest: number.nullish(),
  quality: z.enum(["Propre", "À revoir", "Dégradée"]).optional(),
  pain: z.boolean().optional(),
  rir: number.nullish(),
  rpe: number.nullish(),
});
const source = z.object({
  date: z.int().positive(),
  archived: z.boolean().optional(),
  notes: z.string().max(10000).optional(),
  seconds: z.int().positive(),
  title: z.string().max(250),
  partial: z.boolean().optional(),
  logs: z.array(ligne).min(1),
});
function convertir(l: z.infer<typeof ligne>) {
  const r = mouvement(l.eid),
    type = format(r);
  if (
    (l.timed != null && l.timed !== (r.unit === "s")) ||
    (l.unit != null &&
      (r.unit === "rep"
        ? !["rep", "rép.", "rép", "reps"].includes(l.unit)
        : l.unit !== r.unit))
  )
    throw new Refus("Unité ambiguë");
  if (l.rest != null && (!Number.isInteger(l.rest) || l.rest < 0))
    throw new Refus("Repos invalide");
  if (l.rir != null && (!Number.isInteger(l.rir) || l.rir > 20 || l.rir < 0))
    throw new Refus("Réserve invalide");
  if (type === "portage") {
    if (
      (l.out == null) !== (l.back == null) ||
      (l.out != null &&
        l.back != null &&
        (l.out < 0 ||
          l.back < 0 ||
          Math.abs(l.out + l.back - l.count) > 1e-6)) ||
      (l.kg != null &&
        l.leftKg != null &&
        l.rightKg != null &&
        Math.abs(l.kg - l.leftKg - l.rightKg) > 1e-6)
    )
      throw new Refus("Portage incohérent");
  }
  const m =
    type === "duree"
      ? { type, secondes: l.count }
      : type === "fractionne"
        ? { type, secondes: l.count, recuperation: l.rest }
        : type === "marche_lestee"
          ? { type, metres: l.count, kg: l.kg }
          : type === "maintien"
            ? {
                type,
                secondes: l.count,
                kgGauche: l.leftKg,
                kgDroite: l.rightKg,
              }
            : type === "portage"
              ? {
                  type,
                  metres:
                    l.out != null && l.back != null ? l.out + l.back : l.count,
                  kgGauche: l.leftKg,
                  kgDroite: l.rightKg,
                }
              : null;
  if (type && !m) throw new Refus("Détail par côté absent");
  const serie = {
    charge: type
      ? null
      : convention(r) === "sans_charge" && !l.kg
        ? 0
        : (l.kg ?? null),
    repsEffectuees: type ? null : l.count,
    mesure: m ? mesureSchema.parse(m) : null,
    rpeEffectif: l.rpe ?? null,
    reposReelSecondes: l.rest ?? null,
    retour:
      l.quality || l.pain != null || l.rir != null
        ? { quality: l.quality, rir: l.rir ?? undefined, pain: l.pain }
        : null,
  };
  if (
    motifSerieInvalide(serie, {
      formatEffort: type,
      conventionCharge: convention(r),
    })
  )
    throw new Refus("Série non convertible");
  return { eid: l.eid, serie };
}
// Outil opérateur. Par défaut, une lecture seule et aucune copie du fichier dans la base.
export async function importerStreet(
  uid: string,
  gymId: string,
  file: unknown,
  apply = false,
) {
  const backup = z
    .object({
      schema: z.literal(2),
      layout: z.literal("sets1").optional(),
      log: z.array(z.unknown()),
    })
    .parse(file);
  return db.transaction(async (tx) => {
    if (
      !(await tx.query.gyms.findFirst({
        where: and(
          eq(gyms.id, gymId),
          eq(gyms.userId, uid),
          isNull(gyms.archiveLe),
        ),
      }))
    )
      throw new Refus("Lieu inconnu");
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${uid}))`);
    const previous = await tx
      .select({ date: sessionLogs.date, street: sessionLogs.street })
      .from(sessionLogs)
      .where(eq(sessionLogs.userId, uid));
    const result: { index: number; status: string; id?: string }[] = [];
    for (const [index, entry] of backup.log.entries()) {
      let unpacked = entry;
      if (backup.layout === "sets1") {
        try {
          const packed = z
            .looseObject({ logs: z.array(z.unknown()) })
            .parse(entry);
          unpacked = { ...packed, logs: packed.logs.map(deplier) };
        } catch {
          result.push({ index, status: "format compact à revoir" });
          continue;
        }
      }
      const valid = source.safeParse(unpacked);
      if (!valid.success || valid.data.date > Date.now()) {
        result.push({ index, status: "à revoir" });
        continue;
      }
      const x = valid.data,
        date = new Date(x.date).toISOString().slice(0, 10);
      const key = createHash("sha256").update(String(x.date)).digest("hex");
      if (previous.some((p) => p.street?.key === key)) {
        result.push({ index, status: "déjà importée" });
        continue;
      }
      if (previous.some((p) => p.date === date)) {
        result.push({ index, status: "rapprochement manuel" });
        continue;
      }
      let rows;
      try {
        rows = x.logs.map(convertir);
      } catch {
        result.push({ index, status: "mesure ambiguë" });
        continue;
      }
      const street = {
        source: "fzth-2",
        title: x.title,
        week: 0,
        day: 0,
        key,
        partial: x.partial,
        seconds: x.seconds,
      };
      previous.push({ date, street });
      if (!apply) {
        result.push({ index, status: "prête" });
        continue;
      }
      const [s] = await tx
        .insert(sessionLogs)
        .values({
          userId: uid,
          gymId,
          date,
          street,
          dureeMinutes: Math.round(x.seconds / 60),
          notesSeance: x.notes,
          archiveLe: x.archived ? new Date() : null,
          createdAt: new Date(x.date),
        })
        .returning();
      const counts = new Map<number, number>();
      for (const { eid, serie } of rows) {
        const instance = await instanceStreet(tx, uid, gymId, eid);
        const numeroSerie = (counts.get(eid) ?? 0) + 1;
        counts.set(eid, numeroSerie);
        await tx.insert(setLogs).values({
          sessionLogId: s!.id,
          exerciseInstanceId: instance.id,
          numeroSerie,
          ...serie,
        });
      }
      result.push({ index, status: "importée", id: s!.id });
    }
    return result;
  });
}
