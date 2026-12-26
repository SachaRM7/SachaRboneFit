"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Sun, Moon, SunMoon } from "@/components/ui/icons";

/** Sombre par défaut ; le choix clair ou système reste mémorisé. */

const OPTIONS = [
  { valeur: "light", libelle: "Clair", Icone: Sun },
  { valeur: "dark", libelle: "Sombre", Icone: Moon },
  { valeur: "system", libelle: "Système", Icone: SunMoon },
] as const;

export function ChoixTheme() {
  // Le serveur ne connaît pas le choix mémorisé : rien n'est marqué actif avant
  // l'hydratation, sinon son HTML et le premier rendu client se contredisent.
  const { theme, setTheme } = useTheme();
  const monte = useSyncExternalStore(() => () => {}, () => true, () => false);

  return (
    <div className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ valeur, libelle, Icone }) => {
        const actif = monte && theme === valeur;
        return (
          <button
            key={valeur}
            type="button"
            onClick={() => setTheme(valeur)}
            aria-pressed={actif}
            className={`flex flex-col items-center gap-1.5 rounded-lg border px-3 py-3 text-sm transition-colors ${
              actif
                ? "border-accentue-bord bg-accentue-fond text-accentue"
                : "border-filet bg-papier-2 text-encre-2 hover:text-encre"
            }`}
          >
            <Icone className="h-4 w-4" />
            {libelle}
          </button>
        );
      })}
    </div>
  );
}
