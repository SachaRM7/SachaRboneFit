"use client";

import Link from "next/link";
import "@/app/(app)/session/preparation.css";
import { DeclarerContexte } from "@/components/coach/ContexteCoach";
import { ArrowLeft, ArrowRight, Eclats } from "@/components/ui/icons";
import { dureeEstimeeMinutes } from "@/lib/engine/validation-seance";
import { CarteExercice } from "./CarteExercice";
import { phraseAdaptation } from "./phrase-adaptation";
import type { ExercicePrescrit } from "./types";

/**
 * La séance, avant de commencer.
 *
 * Rien ici ne crée quoi que ce soit : l'écran montre ce qui attend, dit ce que
 * le check-in a changé, et laisse un seul geste.
 */
export function SeancePrete({ nom, salleNom, exercices, volumeAjustePct, volumeAjusteRaison, modifierHref, ouverture, onRetour, onDemarrer }: {
  nom: string;
  salleNom?: string | null;
  exercices: ExercicePrescrit[];
  volumeAjustePct?: number | null;
  volumeAjusteRaison?: string | null;
  modifierHref: string;
  ouverture: boolean;
  onRetour: () => void;
  onDemarrer: () => void;
}) {
  const adaptation = phraseAdaptation({ volumeAjustePct, volumeAjusteRaison, exercices });
  const duree = dureeEstimeeMinutes(exercices.map((e) => ({ series: e.seriesCibles, reposSecondes: e.reposSecondes ?? 120 })));
  const meta = [
    salleNom,
    `${exercices.length} exercice${exercices.length > 1 ? "s" : ""}`,
    exercices.length > 0 && `~${duree} min`,
  ].filter(Boolean).join(" · ");

  return (
    <div className="ecran-plein">
      <DeclarerContexte ecran="seance" />
      <header className="barre-ecran">
        <button type="button" className="rond" aria-label="Retour" onClick={onRetour}>
          <ArrowLeft size={20} aria-hidden />
        </button>
        <Link href={modifierHref} prefetch={false} className="pilule">Modifier</Link>
      </header>

      <div className="prete">
        <p className="surtitre">Prête à démarrer</p>
        <h1 className="affiche" data-long={nom.length > 16}>{nom}</h1>
        <p className="prete-meta">{meta}</p>

        {adaptation && (
          <p className="surface surface-coach prete-adaptation">
            <Eclats size={19} aria-hidden />
            <span><strong>Séance adaptée</strong> · {adaptation}</span>
          </p>
        )}

        <ol className="prete-grille">
          {exercices.map((e, i) => (
            <li key={e.id} className="surface surface-lisere carte-exercice">
              <CarteExercice rang={i + 1} exercice={e} />
            </li>
          ))}
        </ol>
      </div>

      <div className="pied-ecran">
        <button type="button" className="geste" disabled={ouverture || exercices.length === 0} onClick={onDemarrer}>
          {ouverture ? "Ouverture…" : "Démarrer la séance"}
          <ArrowRight size={18} aria-hidden />
        </button>
        <p className="prete-note">Rien n&apos;est enregistré tant que tu n&apos;as pas commencé.</p>
      </div>
    </div>
  );
}
