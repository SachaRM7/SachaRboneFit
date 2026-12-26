"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { changerPratique } from "@/app/(app)/changer-pratique";
import type { Pratique } from "@/lib/pratique";
import { Barbell, Loader2, Portique } from "@/components/ui/icons";
import styles from "./SelecteurPratique.module.css";

const modes = [
  { id: "salle", nom: "Salle", icone: Barbell },
  { id: "street", nom: "Street Workout", icone: Portique },
] as const;

export function SelecteurPratique({ pratique, origine }: {
  pratique: Pratique;
  origine?: Parameters<typeof changerPratique>[1];
}) {
  const [enCours, transition] = useTransition();
  return (
    <div role="group" aria-label="Mode d’entraînement" aria-busy={enCours} className={styles.choix}>
      {modes.map(({ id, nom, icone: Icone }) => (
        <button
          key={id}
          type="button"
          aria-pressed={pratique === id}
          disabled={enCours}
          onClick={() => {
            if (pratique === id) return;
            transition(async () => {
              try {
                await changerPratique(id, origine);
              } catch {
                toast.error("Changement impossible. Vérifie ta connexion et réessaie.");
              }
            });
          }}
        >
          {enCours && pratique !== id
            ? <Loader2 className="animate-spin" size={18} aria-hidden />
            : <Icone size={20} strokeWidth={1.7} aria-hidden />}
          {nom}
        </button>
      ))}
    </div>
  );
}
