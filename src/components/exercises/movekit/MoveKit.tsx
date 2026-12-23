import { apercuMoveKit, pageMoveKit, type ExerciceMoveKit } from "@/lib/movekit";

/** Exigée par la licence CC BY 4.0 partout où les données sont affichées. */
export function CreditMoveKit() {
  return (
    <p className="text-xs text-encre-3">
      Données d’exercices :{" "}
      <a
        className="underline"
        href="https://movekit.com"
        target="_blank"
        rel="noopener noreferrer"
      >
        MoveKit
      </a>
      ,{" "}
      <a
        className="underline"
        href="https://creativecommons.org/licenses/by/4.0/deed.fr"
        target="_blank"
        rel="noopener noreferrer"
      >
        CC BY 4.0
      </a>
      , adaptées.
    </p>
  );
}

/**
 * L'animation MoveKit d'un exercice.
 *
 * En préproduction : l'aperçu filigrané, lu chez MoveKit. En production : un lien
 * vers la page officielle, tant qu'aucun pack n'est acheté.
 */
export function DemonstrationMoveKit({
  exercice,
}: {
  exercice: ExerciceMoveKit;
}) {
  const apercu = apercuMoveKit(exercice.slug);
  return (
    <section
      className="rounded-xl border border-filet bg-carte p-4 space-y-3"
      aria-label={`Animation MoveKit : ${exercice.nom}`}
    >
      <h2 className="text-lg font-semibold text-encre">{exercice.nom}</h2>
      {apercu && (
        <>
          <video
            className="aspect-video w-full rounded-lg bg-papier-2"
            src={apercu.video}
            poster={apercu.image}
            controls
            loop
            muted
            playsInline
            preload="none"
          >
            Ton navigateur ne peut pas lire cette vidéo.
          </video>
          <p className="text-xs text-encre-3">
            Aperçu filigrané, visible en préproduction seulement.
          </p>
        </>
      )}
      {exercice.description && (
        <p className="text-sm leading-relaxed text-encre-2">
          {exercice.description}
        </p>
      )}
      <a
        className="inline-flex min-h-11 items-center text-sm font-semibold text-encre underline"
        href={pageMoveKit(exercice.slug)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Voir l’animation sur MoveKit ↗
      </a>
      <CreditMoveKit />
    </section>
  );
}
