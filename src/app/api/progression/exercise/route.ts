import { seriesDeForce } from "@/lib/engine/mesures";
import { NextResponse } from "next/server";
import { estimer1RMDepuisRpe } from "@/lib/engine/records";
import { db } from "@/db/client";
import { exerciseInstances, sessionLogs, setLogs } from "@/db/schema";
import { porteeDeLaMesure } from "@/lib/engine/charges";
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";

/**
 * Charges séance après séance, pour un exercice.
 *
 * La version précédente chargeait TOUTES les séries de l'instance — sans
 * condition d'utilisateur en SQL — puis interrogeait la base une fois par
 * série pour retrouver sa séance et vérifier le propriétaire en mémoire. Le
 * filtrage était correct au final, mais il lisait les lignes d'autrui pour
 * les écarter ensuite, et coûtait une requête par série. La jointure fait les
 * deux d'un coup, et exclut au passage les séances archivées.
 */
export async function GET(request: Request) {
  const userId = await getAuthenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parametres = new URL(request.url).searchParams;
  const instanceId = parametres.get("instanceId");
  if (!instanceId) return NextResponse.json({ error: "instanceId required" }, { status: 400 });

  const mois = Math.min(24, Math.max(1, Number(parametres.get("months") ?? 3)));
  const debut = new Date();
  debut.setMonth(debut.getMonth() - mois);
  const depuis = debut.toISOString().slice(0, 10);

  /**
   * Ce que le nombre mesure sur CET appareil.
   *
   * La courbe s'appelait « 1RM estimé » quelle que soit l'entrée. Sur une pile
   * sélectorisée, le nombre n'est pas une masse : il ne se compare ni à une
   * autre marque, ni à une barre. Il reste parfaitement lisible comme indice
   * de cette entrée — et c'est ce que la réponse dit désormais, pour que
   * l'écran ne promette pas des kilos qu'il n'a pas mesurés.
   */
  const instance = await db.query.exerciseInstances.findFirst({
    where: eq(exerciseInstances.id, instanceId),
    columns: { natureCharge: true, conventionCharge: true },
  });
  if (!instance) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const portee = porteeDeLaMesure(instance);

  const lignes = await db
    .select({
      sessionLogId: setLogs.sessionLogId,
      date: sessionLogs.date,
      charge: setLogs.charge,
      reps: setLogs.repsEffectuees,
      rpe: setLogs.rpeEffectif,
    })
    .from(setLogs)
    .innerJoin(sessionLogs, eq(sessionLogs.id, setLogs.sessionLogId))
    .where(
      and(
        eq(setLogs.exerciseInstanceId, instanceId),
        eq(sessionLogs.userId, userId),
        isNull(sessionLogs.archiveLe),
        gte(sessionLogs.date, depuis),
      ),
    )
    .orderBy(asc(sessionLogs.date)).then(seriesDeForce);

  const parSeance = new Map<
    string,
    { date: string; best1RM: number; totalVolume: number; bestSet: { charge: number; reps: number } }
  >();

  for (const l of lignes) {
    // Sur une assistance, la performance est l'assistance elle-même, et elle
    // BAISSE. Un maximum estimé y désignerait la séance où l'on a eu le plus
    // besoin d'aide : on retient donc la série la moins assistée, et l'écran
    // dit dans quel sens la lire.
    const estimation = portee === "assistance"
      ? -l.charge
      : estimer1RMDepuisRpe(l.charge, l.reps, l.rpe);
    const volume = l.charge * l.reps;
    const actuel = parSeance.get(l.sessionLogId);
    if (!actuel) {
      parSeance.set(l.sessionLogId, {
        date: l.date,
        best1RM: estimation,
        totalVolume: volume,
        bestSet: { charge: l.charge, reps: l.reps },
      });
      continue;
    }
    if (estimation > actuel.best1RM) {
      actuel.best1RM = estimation;
      actuel.bestSet = { charge: l.charge, reps: l.reps };
    }
    actuel.totalVolume += volume;
  }

  const resultat = [...parSeance.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({
      date: r.date,
      best1RM: Math.round(portee === "assistance" ? -r.best1RM : r.best1RM),
      totalVolume: Math.round(r.totalVolume),
      bestSet: r.bestSet,
    }));

  return NextResponse.json({ portee, points: resultat });
}
