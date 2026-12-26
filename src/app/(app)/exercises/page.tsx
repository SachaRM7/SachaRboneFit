import { redirect } from "next/navigation";
import Link from "next/link";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { ChevronRight } from "@/components/ui/icons";
import { db } from "@/db/client";
import { exercises, exerciseInstances, gyms } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import {
  ExerciseLibrary,
  type ExerciceAvecInstances,
} from "@/components/exercises/ExerciseLibrary";

export default async function ExercisesPage() {
  const userId = await getAuthenticatedUserId();
  if (!userId) redirect("/login");

  // Les instances sont chargees pour permettre le filtrage par salle : sans elles,
  // la bibliotheque affichait le catalogue entier quelle que soit la salle.
  const [tousExercices, instances, salles] = await Promise.all([
    db.query.exercises.findMany(),
    db.query.exerciseInstances.findMany({
      where: isNull(exerciseInstances.archiveLe),
    }),
    db.query.gyms.findMany({ where: isNull(gyms.archiveLe) }),
  ]);

  const instancesParExercice = new Map<
    string,
    ExerciceAvecInstances["instances"]
  >();
  for (const i of instances) {
    const liste = instancesParExercice.get(i.exerciseId) ?? [];
    liste.push({ id: i.id, machineNom: i.machineNom, gymId: i.gymId });
    instancesParExercice.set(i.exerciseId, liste);
  }

  const avecInstances: ExerciceAvecInstances[] = tousExercices.map((e) => ({
    ...e,
    instances: instancesParExercice.get(e.id) ?? [],
  }));

  return (
    <div className="pb-4">
      <div className="px-5 py-4 pb-0">
        <EnTeteSecondaire
          titre="Banque d’exercices"
          vers="/settings"
          libelleRetour="Retour à Mon espace"
        />
      </div>
      <p className="px-5 pb-5 text-sm text-encre-2">
        Explore les mouvements, les muscles sollicités et les consignes
        disponibles pour chaque exercice.
      </p>
      <Link href="/exercises/3d" className="surface surface-lisere home-session mx-5 mb-4 !flex-row items-center gap-3 !py-4">
        <span className="min-w-0 flex-1">
          <span className="surtitre">577 mouvements</span>
          <strong className="affiche mt-1 block text-[24px] leading-8">Exercices en 3D</strong>
          <span className="mt-0.5 block text-[13px] text-encre-2">Tous les angles, ta charge, et les erreurs à éviter.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-encre-3" aria-hidden />
      </Link>
      <ExerciseLibrary
        exercises={avecInstances}
        salles={salles.map((g) => ({ id: g.id, nom: g.nom }))}
      />
    </div>
  );
}
