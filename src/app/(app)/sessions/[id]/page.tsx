import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { RetourSerie } from "@/components/session/RetourSerie";
import { afficherMesure } from "@/lib/engine/mesures";
import { notFound, redirect } from "next/navigation";
import { seancesRealisees } from "@/db/archivage";
import { db } from "@/db/client";
import { sessionLogs, setLogs, gyms, seanceTemplates } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SessionDebrief } from "@/components/coach/SessionDebrief";
import { Feu } from "@/components/carnet/Feu";

export default async function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const userId = await getAuthenticatedUserId();
  if (!userId) redirect("/login");

  // La requete n'etait pas scopee : n'importe quel compte authentifie pouvait
  // consulter la seance d'un autre en connaissant son identifiant.
  const session = await db.query.sessionLogs.findFirst({
    where: and(eq(sessionLogs.id, id), seancesRealisees(userId)),
  });

  if (!session) notFound();

  const gym = session.gymId ? await db.query.gyms.findFirst({ where: eq(gyms.id, session.gymId) }) : null;
  const template = session.seanceTemplateId ? await db.query.seanceTemplates.findFirst({ where: eq(seanceTemplates.id, session.seanceTemplateId) }) : null;

  const sets = await db.query.setLogs.findMany({
    where: eq(setLogs.sessionLogId, id),
    orderBy: asc(setLogs.numeroSerie),
  });

  const exerciseInstanceIds = [...new Set(sets.map(s => s.exerciseInstanceId))];
  const instances = await db.query.exerciseInstances.findMany({
    where: (ei, { inArray }) => inArray(ei.id, exerciseInstanceIds),
  });

  const exercises = await db.query.exercises.findMany({
    where: (ex, { inArray }) => inArray(ex.id, instances.map(i => i.exerciseId)),
  });

  const instanceMap = new Map(instances.map(i => [i.id, { ...i, exercise: exercises.find(e => e.id === i.exerciseId) }]));

  // Group sets by exercise
  const groupedSets = sets.reduce((acc, set) => {
    const exId = set.exerciseInstanceId;
    if (!acc[exId]) acc[exId] = [];
    (acc[exId] as typeof sets).push(set);
    return acc;
  }, {} as Record<string, typeof sets>);


  return (
    <div className="px-5 py-4 space-y-4">
      <EnTeteSecondaire
        titre={new Date(`${session.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())}
        vers="/historique"
        libelleRetour="Retour à l’historique"
      />

      <Card className="bg-carte border-filet">
        <CardContent className="pt-4 space-y-2">
          {gym && <p className="text-encre-2 text-sm">Lieu · {gym.nom}</p>}
          {template && <p className="text-encre-2 text-sm">{session.street ? "Street Workout" : "Séance"} · {template.nom}</p>}
          {session.dureeMinutes && <p className="text-encre-2 text-sm">Durée · {session.dureeMinutes} min</p>}
          {session.energieFin && <p className="text-encre-2 text-sm">Énergie en fin de séance · {session.energieFin}/10</p>}
          {session.notesSeance && <p className="text-encre-3 text-sm mt-2">{session.notesSeance}</p>}
        </CardContent>
      </Card>

      {/* Coach Debrief */}
      {session.feuBiologiqueTendance && (
        <div className="border border-filet rounded-lg p-3 bg-carte">
          <p className="text-sm text-encre-3 italic">Feu de tendance</p>
          <Feu niveau={session.feuBiologiqueTendance} avecLibelle className="mt-1.5" />
        </div>
      )}

      {/* Plus conditionné au gabarit : une séance libre a aussi droit à son
          débrief, et le composant lit ce qui est enregistré. */}
      <SessionDebrief sessionLogId={id} />

      <div className="space-y-4">
        {Object.entries(groupedSets).map(([exId, exSets]) => {
          const first = (exSets as typeof sets)[0];
          if (!first) return null;
          const inst = instanceMap.get(exId);
          const exName = inst?.exercise?.nom || "Exercice";
          const machineNom = inst?.machineNom || "";

          return (
            <Card key={exId} className="bg-carte border-filet">
              <CardHeader className="pb-2">
                <CardTitle className="text-encre text-sm">{exName}</CardTitle>
                {machineNom && machineNom !== exName && <p className="text-encre-3 text-xs">{machineNom}</p>}
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {exSets.map((set) => (
                    <div key={set.id}><div className="flex justify-between items-center text-sm">
                      <span className="text-encre-3">Série {set.numeroSerie}</span>
                      <span className="text-encre font-medium">
                        {set.mesure ? afficherMesure(set.mesure) : instanceMap.get(exId)?.conventionCharge === "sans_charge" ? `${set.repsEffectuees} rép.` : `${set.charge} kg × ${set.repsEffectuees}`}
                        {set.rpeEffectif && <span className="text-encre-3"> — RPE {set.rpeEffectif}</span>}
                      </span>
                    </div><RetourSerie serie={{id:set.id,retour:set.retour,rpeEffectif:set.rpeEffectif}} /></div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
