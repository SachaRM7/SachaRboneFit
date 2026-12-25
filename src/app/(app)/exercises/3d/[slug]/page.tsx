import { notFound, redirect } from "next/navigation";
import { CreditMoveKit } from "@/components/exercises/three/CreditMoveKit";
import { Lecteur3D } from "@/components/exercises/three/Lecteur3D";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { en3d, zonesDe } from "@/lib/exercises-3d";
import { exerciceMoveKit } from "@/lib/movekit";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";

export default async function Mouvement3DPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await getAuthenticatedUserId())) redirect("/login");
  const { slug } = await params;
  const e = exerciceMoveKit(slug);
  if (!e || !en3d(slug)) notFound();
  const lignes = [
    ["Muscles visés", e.muscles], ["Aussi sollicités", e.secondaires], ["Matériel", e.materiel], ["Type de mouvement", e.mouvement], ["Niveau", [e.niveau]],
  ] as const;
  return (
    <div className="space-y-5 px-4 pb-8">
      <EnTeteSecondaire titre={e.nom} vers="/exercises/3d" libelleRetour="Retour aux exercices en 3D" />
      <Lecteur3D id={slug} nom={e.nom} cibles={zonesDe(e.muscles)} aides={zonesDe(e.secondaires)} />
      {e.description && <p className="text-sm leading-relaxed text-encre-2">{e.description}</p>}
      <dl className="rounded-xl border border-filet bg-carte px-4">
        {lignes.filter(([, v]) => v.length > 0).map(([libelle, v]) => (
          <div key={libelle} className="flex justify-between gap-4 border-b border-filet py-3 text-sm last:border-0">
            <dt className="text-encre-3">{libelle}</dt>
            <dd className="text-right text-encre">{v.join(", ")}</dd>
          </div>
        ))}
      </dl>
      <CreditMoveKit />
    </div>
  );
}
