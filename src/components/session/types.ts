import type { MotifProgression } from "@/lib/engine/double-progression";
import type { EstimationPremiereCharge } from "@/lib/engine/cold-start-strength";
import type { PrescriptionParDefaut } from "@/db/schema";
/**
 * Description d'un exercice tel qu'il est prescrit pour la séance du jour.
 *
 * Ce type vivait dans `BlocExercice`, le composant qui affichait un exercice à
 * la fois. Cet écran ayant été remplacé par un tableau de séries, le type est
 * isolé ici pour ne plus dépendre d'un composant supprimé.
 */

export interface ExercicePrescrit {
  cibleStreet?: string | null;
  formatEffort?: import("@/lib/engine/mesures").FormatEffort | null;
  id: string;
  planItemId?: string;
  nom: string;
  /**
   * Le MOUVEMENT, distinct de `id` qui désigne l'appareil.
   *
   * La fiche technique et le tempo par défaut appartiennent à l'exercice ;
   * les réglages et la note, au couple personne × appareil. Sans cet
   * identifiant, l'écran ne saurait pas où chercher la première moitié.
   */
  exerciseId?: string | null;
  machineNom: string;
  slug?: string | null;
  /** Muscles principalement sollicités, quand le plan les expose au Live. */
  musclesPrincipaux?: string[];
  seriesCibles: number;
  seriesPrevuesAvantAjustement?: number | null;
  fourchetteRepsMin: number;
  fourchetteRepsMax: number;
  rpeCible?: number | null;
  tempo?: string | null;
  reposSecondes?: number | null;
  incrementsPossibles: number[];
  /** La grille complète de l'appareil : les paliers priment sur les incréments. */
  paliersCharges?: number[] | null;
  chargeMinimale?: number | null;
  chargeMax?: number | null;
  poidsNonCompte?: number | null;
  /** Ce que le nombre saisi signifie sur cet appareil. */
  /** Muscles seulement sollicités : ils distinguent une zone visée d'une zone traversée. */
  musclesSecondaires?: string[];
  conventionCharge?: string | null;
  natureCharge?: string | null;
  chargeSuggeree?: number | null;
  /** Charge déclarée dans le programme. Elle ne remplace jamais l'historique. */
  chargeCible?: number | null;
  /** Champs opérationnels proposés par défaut parce que l'utilisateur les a omis. */
  prescriptionParDefaut?: PrescriptionParDefaut;
  /** Cold-start traçable ; absent sur les anciens payloads mis en cache. */
  premiereCharge?: EstimationPremiereCharge;
  repsSuggerees?: number[] | null;
  messageProgression?: string | null;
  /** La nature de `messageProgression`, pour la peindre sans la relire. */
  motifProgression?: MotifProgression | null;
  raisonSubstitution?: string | null;
  historique?: { charge: number; reps: number }[];
  historiqueMesures?: import("@/services/plan-seance").HistoriqueMesure[];
  historiqueSeances?: {
    sessionLogId: string;
    date: string;
    sets: { numero: number; charge: number; reps: number; rpe: number | null }[];
  }[];
}
