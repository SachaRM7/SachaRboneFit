import { Vignette3D } from "./Vignette3D";
import { IllustrationExercice } from "./IllustrationExercice";
import { Barbell } from "@/components/ui/icons";
import { mouvement3dPour } from "@/lib/exercises-3d";
import { imagesAffichables } from "@/lib/referentiels/illustrations";

/**
 * L'image d'un exercice dans une liste : la 3D, sinon le dessin, sinon l'haltère.
 *
 * Décorative : le nom de l'exercice est toujours écrit à côté.
 */
export function Miniature({ slug, nom, petite = false, className = "" }: {
  slug?: string | null; nom: string; petite?: boolean; className?: string;
}) {
  const id = mouvement3dPour(slug);
  const dessin = slug && imagesAffichables(slug).length > 0
    ? <IllustrationExercice slug={slug} nom={nom} className="h-full w-full" />
    : <Barbell size={22} aria-hidden />;
  return (
    <span className={`miniature ${petite ? "miniature-s" : ""} ${className}`} aria-hidden>
      {id ? <Vignette3D key={id} id={id} secours={dessin} /> : dessin}
    </span>
  );
}
