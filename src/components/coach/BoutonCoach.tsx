"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Eclats } from "@/components/ui/icons";
import { useCoach } from "./ContexteCoach";
import { CoachDrawer } from "./CoachDrawer";
import { MascotteCoach } from "./MascotteCoach";
import { pageOccupee, pageOccupeeServeur, suivreScene } from "./mascotte3d/scene";
import { resoudreMascotteEcran } from "@/lib/coach/resoudre-mascotte";

/** Accès central sur mobile et latéral sur ordinateur, masqué pendant la séance. */
export function BoutonCoach() {
  const { ouvert, fermer, contexte } = useCoach();
  const chemin = usePathname();
  const dejaLa = useSyncExternalStore(suivreScene, pageOccupee, pageOccupeeServeur);
  const enSeance = contexte?.ecran === "seance";

  return (
    <>
      {!enSeance && chemin !== "/coach" && (
        <Link
          href="/coach"
          prefetch={false}
          aria-label="Demander au coach"
          className="coach-trigger"
          style={{
            // Posé dans la pilule, dont il dépasse.
            bottom: "calc(var(--pose-nav) + 10px)",
          }}
        >
          <span className="coach-trigger-icon">
            {/* La page montre déjà le Coach : le bouton garde ses éclats. Sinon, il est là. */}
            {dejaLa ? <Eclats size={24} aria-hidden /> : <MascotteCoach etat={resoudreMascotteEcran(chemin)} presence="normale" compagnon alt="" className="coach-trigger-mascotte" />}
          </span>
          <span>Coach</span>
        </Link>
      )}
      <CoachDrawer open={ouvert} onClose={fermer} />
    </>
  );
}
