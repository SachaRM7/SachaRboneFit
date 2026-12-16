import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { dailyStates, sessionLogs, setLogs, streetProfiles } from "@/db/schema";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { preferencesSchema } from "@/lib/street/fit";
import { depart, ouvrirStreet, profilStreet, Refus } from "@/services/street";
import { dayKey } from "@/lib/street/adaptive/common";

const action = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("ouvrir"), plan: depart }),
  z.strictObject({
    type: z.literal("choisir"),
    preferences: preferencesSchema,
  }),
  z.strictObject({
    type: z.literal("niveau"),
    stage: z.int().min(0).max(5),
    delta: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.strictObject({
    type: z.literal("nutrition"),
    kcal: z.number().nonnegative(),
    proteines: z.number().nonnegative(),
  }),
  z.strictObject({
    type: z.literal("retour"),
    id: z.uuid(),
    quality: z.enum(["Propre", "À revoir", "Dégradée"]).optional(),
    rir: z.int().min(0).max(20).optional(),
    rpe: z.number().min(1).max(10).optional(),
    pain: z.boolean().optional(),
  }),
]);
export async function POST(request: Request) {
  const uid = await getAuthenticatedUserId();
  if (!uid) return Response.json({}, { status: 401 });
  const result = action.safeParse(await request.json().catch(() => null));
  if (!result.success)
    return Response.json(
      { error: "Vérifie les champs renseignés." },
      { status: 400 },
    );
  const a = result.data;
  try {
    return Response.json(
      await db.transaction(async (tx) => {
        if (a.type === "ouvrir")
          return { url: await ouvrirStreet(uid, a.plan, tx) };
        if (a.type === "choisir") {
          await tx
            .insert(streetProfiles)
            .values({ userId: uid, preferences: a.preferences })
            .onConflictDoUpdate({
              target: streetProfiles.userId,
              set: { preferences: a.preferences },
            });
        } else if (a.type === "niveau") {
          await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${uid}))`);
          const { view } = await profilStreet(uid, tx);
          const stage = a.stage + a.delta;
          if (
            !view.active ||
            view.stage !== a.stage ||
            stage < 0 ||
            stage > 5 ||
            (a.delta === 1 && !view.progress.qualified)
          )
            throw new Refus("Vérifie les conditions de passage.");
          await tx
            .update(streetProfiles)
            .set({
              stage,
              stageAt: new Date(),
              decisions: sql`${streetProfiles.decisions} || ${JSON.stringify([{ stage, date: Date.now() }])}::jsonb`,
            })
            .where(eq(streetProfiles.userId, uid));
        } else if (a.type === "nutrition") {
          const nutrition = { kcal: a.kcal, proteines: a.proteines };
          await tx
            .insert(dailyStates)
            .values({ userId: uid, date: dayKey(), nutrition })
            .onConflictDoUpdate({
              target: [dailyStates.userId, dailyStates.date],
              set: { nutrition },
            });
        } else {
          const retour = JSON.stringify({
            quality: a.quality,
            rir: a.rir,
            pain: a.pain,
          });
          if (retour === "{}" && a.rpe === undefined)
            throw new Refus("Indique au moins un ressenti.");
          const changed = await tx
            .update(setLogs)
            .set({
              retour:
                retour === "{}"
                  ? undefined
                  : sql`coalesce(${setLogs.retour}, '{}'::jsonb) || ${retour}::jsonb`,
              rpeEffectif: a.rpe,
            })
            .from(sessionLogs)
            .where(
              and(
                eq(setLogs.id, a.id),
                eq(sessionLogs.id, setLogs.sessionLogId),
                eq(sessionLogs.userId, uid),
                isNotNull(sessionLogs.dureeMinutes),
                isNull(sessionLogs.archiveLe),
              ),
            )
            .returning({ id: setLogs.id });
          if (!changed.length) throw new Refus("Série introuvable.");
        }
        return { ok: true };
      }),
    );
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Refus
            ? e.message
            : "Enregistrement impossible. Réessaie.",
      },
      { status: e instanceof Refus ? 409 : 500 },
    );
  }
}
