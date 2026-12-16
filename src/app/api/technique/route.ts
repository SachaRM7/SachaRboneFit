import { rapportActif, seancesActives } from "@/db/archivage";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import {
  techniqueReports,
  sessionLogs,
  setLogs,
  exerciseInstances,
  exercises,
} from "@/db/schema";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { mesures, proposition } from "@/lib/video/signal";
import { version } from "@/lib/video/mesures";
import { slug } from "@/lib/street/fit";
const schema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("ajouter"),
    id: z.uuid(),
    session: z.uuid().optional(),
    serie: z.uuid().optional(),
    mouvement: z.union([
      z.literal(20),
      z.literal(7),
      z.literal(2),
      z.literal(15),
    ]),
    version: z.literal(version),
    mesures,
  }),
  z.strictObject({
    type: z.literal("partage"),
    id: z.uuid(),
    actif: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("appliquer"),
    id: z.uuid(),
    actif: z.boolean(),
  }),
  z.strictObject({ type: z.literal("effacer"), id: z.uuid() }),
]);
const non = () =>
  Response.json({ error: "Rapport ou association invalide." }, { status: 400 });
export async function GET() {
  const uid = await getAuthenticatedUserId();
  if (!uid) return new Response(null, { status: 401 });
  return Response.json(
    await db.query.techniqueReports.findMany({
      where: eq(techniqueReports.userId, uid),
      columns: { userId: false },
      orderBy: desc(techniqueReports.createdAt),
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(req: Request) {
  const uid = await getAuthenticatedUserId();
  if (!uid) return new Response(null, { status: 401 });
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return non();
  const a = input.data;
  const own = and(
    eq(techniqueReports.userId, uid),
    eq(techniqueReports.id, a.id),
  );
  if (a.type === "effacer") {
    await db.delete(techniqueReports).where(own);
    return Response.json({ ok: true });
  }
  if (a.type === "ajouter") {
    if (
      a.session &&
      !(await db.query.sessionLogs.findFirst({
        where: and(eq(sessionLogs.id, a.session), seancesActives(uid)),
      }))
    )
      return non();
    if (a.serie) {
      if (!a.session) return non();
      const [s] = await db
        .select({ slug: exercises.slug })
        .from(setLogs)
        .innerJoin(
          exerciseInstances,
          eq(setLogs.exerciseInstanceId, exerciseInstances.id),
        )
        .innerJoin(exercises, eq(exerciseInstances.exerciseId, exercises.id))
        .where(
          and(eq(setLogs.id, a.serie), eq(setLogs.sessionLogId, a.session)),
        );
      if (s?.slug !== slug(a.mouvement)) return non();
    }
    const created = await db
      .insert(techniqueReports)
      .values({
        userId: uid,
        id: a.id,
        sessionId: a.session,
        serieId: a.serie,
        mouvement: a.mouvement,
        mesures: a.mesures,
        version: a.version,
      })
      .onConflictDoNothing()
      .returning({ id: techniqueReports.id });
    if (!created.length) return non();
  } else {
    const r = await db.query.techniqueReports.findFirst({
      where: a.actif ? and(own, rapportActif(uid)) : own,
    });
    if (!r) return non();
    if (
      a.type === "appliquer" &&
      a.actif &&
      (!proposition(r.mesures) ||
        r.version !== version ||
        Date.now() - r.createdAt.getTime() >= 14 * 86400000)
    )
      return non();
    await db
      .update(techniqueReports)
      .set(a.type === "partage" ? { partage: a.actif } : { applique: a.actif })
      .where(own);
  }
  return Response.json({ ok: true });
}
