import { notFound, redirect } from "next/navigation";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { DemonstrationMoveKit } from "@/components/exercises/movekit/MoveKit";
import { exerciceMoveKit } from "@/lib/movekit";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";

export default async function MouvementMoveKitPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if (!(await getAuthenticatedUserId())) redirect("/login");
  const exercice = exerciceMoveKit((await params).slug);
  if (!exercice) notFound();
  const lignes = [
    ["Muscles visés", exercice.muscles],
    ["Aussi sollicités", exercice.secondaires],
    ["Matériel", exercice.materiel],
    ["Type de mouvement", exercice.mouvement],
    ["Niveau", [exercice.niveau]],
  ] as const;
  return (
    <div className="space-y-5 px-4 pb-8">
      <EnTeteSecondaire
        titre="Fiche MoveKit"
        vers="/exercises/movekit"
        libelleRetour="Retour à la bibliothèque MoveKit"
      />
      <DemonstrationMoveKit exercice={exercice} />
      <dl className="rounded-xl border border-filet bg-carte px-4">
        {lignes
          .filter(([, valeurs]) => valeurs.length > 0)
          .map(([libelle, valeurs]) => (
            <div
              key={libelle}
              className="flex justify-between gap-4 border-b border-filet py-3 text-sm last:border-0"
            >
              <dt className="text-encre-3">{libelle}</dt>
              <dd className="text-right text-encre">{valeurs.join(", ")}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
