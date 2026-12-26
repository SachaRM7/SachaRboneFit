"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Eclats } from "@/components/ui/icons";
import { useCoach } from "./ContexteCoach";
import { CoachDrawer } from "./CoachDrawer";

/** Accès central sur mobile et latéral sur ordinateur, masqué pendant la séance. */
export function BoutonCoach() {
  const { ouvert, fermer, contexte } = useCoach();
  const chemin = usePathname();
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
            <Eclats size={24} aria-hidden />
          </span>
          <span>Coach</span>
        </Link>
      )}
      <CoachDrawer open={ouvert} onClose={fermer} />
    </>
  );
}
