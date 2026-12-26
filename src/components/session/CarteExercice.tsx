import { Miniature } from "@/components/exercises/Miniature";

export interface ExerciceEnCarte {
  nom: string;
  slug?: string | null;
  machineNom?: string | null;
  seriesCibles: number;
  fourchetteRepsMin: number;
  fourchetteRepsMax: number;
  reposSecondes?: number | null;
}

/** Le contenu d'une carte de séance ; `precisions` ajoute des pastilles à la dose. */
export function CarteExercice({ rang, exercice, precisions = [] }: {
  rang: number; exercice: ExerciceEnCarte; precisions?: string[];
}) {
  const { nom, slug, machineNom, seriesCibles, fourchetteRepsMin: min, fourchetteRepsMax: max, reposSecondes } = exercice;
  return (
    <>
      <span className="rang">{rang}</span>
      <Miniature slug={slug} nom={nom} petite className="carte-exercice-image" />
      <strong>{nom}</strong>
      {machineNom && machineNom !== nom && <small>{machineNom}</small>}
      <span className="carte-exercice-dose">
        <span>{seriesCibles}×{min === max ? min : `${min}-${max}`}{reposSecondes ? ` · ${reposSecondes}s` : ""}</span>
        {precisions.map((texte) => <span key={texte} data-second>{texte}</span>)}
      </span>
    </>
  );
}
