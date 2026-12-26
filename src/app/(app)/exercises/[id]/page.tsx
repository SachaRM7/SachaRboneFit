import { redirect, notFound } from "next/navigation";
import { Lecteur3D } from "@/components/exercises/three/Lecteur3D";
import { mouvement3dPour, zonesDe } from "@/lib/exercises-3d";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { db } from "@/db/client";
import { exercises, exerciseInstances, sessionLogs, setLogs } from "@/db/schema";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { PilierBadge } from "@/components/exercises/PilierBadge";
import { DemonstrationExercice } from "@/components/exercises/DemonstrationExercice";
import { TechniqueExercice } from "@/components/exercises/TechniqueExercice";
import Link from "next/link";
import { ArrowLeft } from "@/components/ui/icons";
import { EquiperDansSalle } from "@/components/exercises/EquiperDansSalle";
import { FICHES_TECHNIQUES, TEMPOS_PAR_DEFAUT } from "@/lib/referentiels/fiches-techniques";
import { ficheRenseignee, lireTempo } from "@/lib/engine/execution";
import { CATALOGUE_PAR_SLUG } from "@/lib/referentiels/catalogue";
import { Badge } from "@/components/ui/badge";
import {
  libelleProfilTension,
  libelleTypeMouvement,
  libelleMuscles,
} from "@/lib/referentiels/libelles";
import { LIBELLES_CONVENTION } from "@/lib/validators/exercise-instance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Mannequin } from "@/components/anatomie/Mannequin";
import { versMuscles } from "@/lib/referentiels/muscles";

export default async function ExerciseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  // Mémoïsé pour la durée du rendu : le layout vient de faire cet
  // aller-retour vers le serveur d'authentification, inutile de le refaire.
  const userId = await getAuthenticatedUserId();
  if (!userId) redirect("/login");

  const { id } = await params;
  const { from } = await searchParams;
  const retour = from?.startsWith("/sessions/new/") ? from : "/exercises";
  const retourLabel = retour === "/exercises" ? "Banque d’exercices" : "Retour à la séance";

  const exercise = await db.query.exercises.findFirst({
    where: eq(exercises.id, id),
  });

  if (!exercise) notFound();

  const instances = await db.query.exerciseInstances.findMany({
    where: eq(exerciseInstances.exerciseId, id),
    with: { gym: true },
  });

  // L'illustration n'etait affichee que dans la liste et les records : la fiche
  // d'un exercice, seul endroit ou l'on vient justement verifier un mouvement,
  // n'en montrait aucune.
  const fiche = exercise.slug
    ? CATALOGUE_PAR_SLUG.get(exercise.slug)
    : undefined;

  // Passés par le référentiel : de vieilles lignes portent encore le
  // vocabulaire d'avant, et une clé inconnue n'a rien à faire dans le dessin.
  // La même règle qu'en séance (`services/execution.ts`) : la fiche livrée avec
  // l'application d'abord, la base pour les mouvements hors catalogue.
  const technique = (exercise.slug ? FICHES_TECHNIQUES[exercise.slug] : null)
    ?? (ficheRenseignee(exercise.ficheTechnique) ? exercise.ficheTechnique : null);

  const principaux = versMuscles(exercise.musclesPrincipaux);
  const mouvement3d = mouvement3dPour(exercise.slug);
  const secondaires = versMuscles(exercise.musclesSecondaires);

  // Le modèle s'ouvre sur la dernière charge réellement soulevée, pas sur un défaut.
  const [derniere] = mouvement3d
    ? await db
        .select({ charge: setLogs.charge })
        .from(setLogs)
        .innerJoin(sessionLogs, eq(setLogs.sessionLogId, sessionLogs.id))
        .innerJoin(exerciseInstances, eq(setLogs.exerciseInstanceId, exerciseInstances.id))
        .where(
          and(
            eq(sessionLogs.userId, userId),
            isNull(sessionLogs.archiveLe),
            eq(exerciseInstances.exerciseId, id),
            isNotNull(setLogs.charge),
          ),
        )
        .orderBy(desc(sessionLogs.date), desc(setLogs.createdAt))
        .limit(1)
    : [];

  return (
    <div className="movement-page px-5 py-4 space-y-6">
      <Link href={retour} className="movement-back">
        <ArrowLeft size={18} aria-hidden /> {retourLabel}
      </Link>

      <div>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <PilierBadge pilier={exercise.pilier} />
          <Badge variant="outline" className="border-filet text-encre-3">
            {libelleProfilTension(exercise.profilTension)}
          </Badge>
          <Badge variant="outline" className="border-filet text-encre-3">
            {libelleTypeMouvement(exercise.type)}
          </Badge>
        </div>
        <h1 className="text-xl font-bold text-encre">{exercise.nom}</h1>
      </div>

      {mouvement3d && (
        <Lecteur3D
          id={mouvement3d}
          nom={exercise.nom}
          cibles={zonesDe(principaux)}
          aides={zonesDe(secondaires)}
          chargeInitiale={derniere?.charge || null}
          tempo={lireTempo(exercise.slug ? TEMPOS_PAR_DEFAUT[exercise.slug] : null)}
        />
      )}
      {fiche && exercise.slug && (
        <DemonstrationExercice
          slug={exercise.slug}
          nom={exercise.nom}
          nbFrames={fiche.nbFrames}
        />
      )}

      {/*
        Le MÊME mannequin que la fiche d'exécution, pas une seconde
        représentation. La bibliothèque et la séance doivent montrer la même
        chose du même exercice : deux dessins finiraient par diverger, et
        l'athlète ne saurait plus lequel croire.

        Les muscles secondaires étaient renseignés pour 114 exercices sur 120,
        consommés par le calcul de volume et par l'adaptation sur douleur — et
        affichés nulle part. Cette fiche ne montrait que les principaux, en une
        ligne de texte.
      */}
      {(principaux.length > 0 || secondaires.length > 0) && (
        <section className="rounded-xl border border-filet bg-carte p-4">
          <h2 className="text-lg font-semibold text-encre mb-1">
            Muscles travaillés
          </h2>
          <p className="text-encre-2 text-sm">{libelleMuscles(principaux)}</p>
          {secondaires.length > 0 && (
            <p className="text-encre-3 text-sm">
              Aussi sollicités : {libelleMuscles(secondaires)}
            </p>
          )}
          <div className="mt-3">
            <Mannequin
              mode="exercice"
              musclesPrincipaux={principaux}
              musclesSecondaires={secondaires}
            />
          </div>
          <p className="text-xs text-encre-3 mt-2">
            Teinte pleine : ce que l&apos;exercice vise. Teinte légère : ce qui
            participe sans être visé.
          </p>
        </section>
      )}

      <TechniqueExercice fiche={technique} />
      <div>
        <h2 className="text-lg font-semibold text-encre mb-3">Où le faire</h2>
        {instances.length === 0 ? (
          <p className="text-encre-3 mb-3">
            Cet exercice n&apos;est équipé dans aucune de tes salles.
          </p>
        ) : (
          <div className="space-y-3">
            {instances.map((inst) => (
              <Card key={inst.id} className="bg-carte border-filet">
                <CardHeader className="pb-2">
                  <CardTitle className="text-encre text-sm">
                    {inst.machineNom}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <p className="text-encre-2 text-xs">{inst.gym?.nom}</p>
                  <p className="text-encre-3 text-xs">
                    {LIBELLES_CONVENTION[
                      inst.conventionCharge as keyof typeof LIBELLES_CONVENTION
                    ] ?? inst.conventionCharge}{" "}
                    · incréments {inst.incrementsPossibles?.join(", ")} kg
                  </p>
                  {inst.poidsNonCompte && (
                    <p className="text-encre-3 text-xs">
                      Plateforme {inst.poidsNonCompte} kg non comptée
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* La bibliothèque comptait 121 exercices consultables et 9
            programmables, sans chemin entre les deux : il fallait deviner qu'un
            exercice ne devient utilisable qu'une fois équipé dans une salle. */}
        <div className="mt-3">
          <EquiperDansSalle
            exerciseId={exercise.id}
            exerciceNom={exercise.nom}
            sallesDejaEquipees={instances
              .map((i) => i.gymId)
              .filter((id): id is string => Boolean(id))}
          />
        </div>
      </div>
    </div>
  );
}
