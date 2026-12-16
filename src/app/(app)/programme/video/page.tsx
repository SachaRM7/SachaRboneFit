import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { db } from "@/db/client";
import {
  exercises,
  exerciseInstances,
  sessionLogs,
  setLogs,
} from "@/db/schema";
import { catalogue, parSlug } from "@/lib/street/fit";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { Labo } from "./Labo";
import "../street/street.css";
export default async function Page() {
  const uid = await getAuthenticatedUserId();
  if (!uid) redirect("/login");
  const sessions = await db
    .select({
      id: sessionLogs.id,
      date: sessionLogs.date,
      serie: setLogs.id,
      numero: setLogs.numeroSerie,
      slug: exercises.slug,
    })
    .from(sessionLogs)
    .leftJoin(setLogs, eq(setLogs.sessionLogId, sessionLogs.id))
    .leftJoin(
      exerciseInstances,
      eq(setLogs.exerciseInstanceId, exerciseInstances.id),
    )
    .leftJoin(exercises, eq(exerciseInstances.exerciseId, exercises.id))
    .where(and(eq(sessionLogs.userId, uid), isNull(sessionLogs.archiveLe)))
    .orderBy(
      desc(sessionLogs.date),
      desc(sessionLogs.createdAt),
      setLogs.numeroSerie,
    )
    .limit(500);
  return (
    <section className="street">
      <EnTeteSecondaire titre="Caméra en direct" vers="/programme/street" />
      <Labo
        uid={uid}
        options={catalogue.map((x) => ({ id: x.id, nom: x.fr }))}
        sessions={sessions.map((s) => ({
          ...s,
          exercice: parSlug.get(s.slug ?? "")?.id,
        }))}
      />
    </section>
  );
}
