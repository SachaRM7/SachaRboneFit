import type { FicheTechnique } from "@/lib/engine/execution";
import { FICHES_BRAS } from "./fiches/bras";
import { FICHES_DOS } from "./fiches/dos";
import { FICHES_EPAULES } from "./fiches/epaules";
import { FICHES_HANCHES } from "./fiches/hanches";
import { FICHES_JAMBES } from "./fiches/jambes";
import { FICHES_PECTORAUX_ABDOS } from "./fiches/pectoraux-abdos";
import { FICHES_PREMIERES } from "./fiches/premieres";

/**
 * Ce qu'on explique devant la machine — et rien qu'on ne sache pas.
 *
 * POURQUOI CE FICHIER EXISTE
 *
 * `exercises.fiche_technique` attendait du contenu depuis la PR #4. Le
 * catalogue en compte cent vingt et n'en portait AUCUN : `ficheRenseignee`
 * rendait donc `false` partout, la section « Comment faire » ne s'affichait
 * jamais, et l'athlète ouvrait « Réglages et technique » pour y trouver une
 * note vide. La plomberie était juste ; il n'y avait rien à faire passer
 * dedans.
 *
 * POURQUOI À CÔTÉ DU CATALOGUE, ET PAS DEDANS
 *
 * Ce n'est pas une seconde base : c'est la même, rangée par concern. Les clés
 * sont les slugs du catalogue — un test échoue si l'une d'elles n'y existe
 * pas — et c'est le seed qui les écrit dans `exercises.fiche_technique`.
 * `illustrations.ts` suit déjà exactement ce patron, pour la même raison :
 * mille cinq cents lignes de catalogue plus les fiches rédigées dans le même
 * fichier ne se relisent plus.
 *
 * RIEN D'INVENTÉ
 *
 * Les cent vingt exercices ont leur fiche, et chacune cite les pages lues pour
 * l'écrire dans `fiches/sources.ts`. Une seconde lecture l'a comparée à ces
 * pages. Quand elles se contredisent, la fiche garde ce qui fait consensus ou
 * la version la plus prudente ; ce qu'aucune ne dit n'est pas écrit. Pour
 * changer une consigne, on change d'abord de source.
 *
 * LA FRONTIÈRE QUI TIENT TOUT
 *
 *   MOUVEMENT   ce qui est vrai sur n'importe quelle machine qui le fait.
 *               « Règle le siège pour que la poignée arrive à hauteur de
 *               poitrine. » C'est ici.
 *
 *   APPAREIL    « Siège 5. » Le nombre dépend de la machine ET du gabarit de
 *               la personne. Il appartient aux `instance_reglages` de la
 *               PR #12, et il n'a rien à faire dans une fiche commune : posé
 *               ici, il serait faux pour tous les autres appareils et pour
 *               tous les autres corps.
 *
 * Aucune fiche ci-dessous ne contient de numéro de cran, d'angle exact, de
 * plage de pile, de poids de chariot ni de référence de poignée. Un test le
 * vérifie sur le texte, parce que c'est le genre de détail qui se glisse dans
 * une rédaction sans qu'on y pense.
 */

/**
 * Les fiches, par slug du catalogue, rangées par famille dans `fiches/`.
 *
 * Chaque section reste courte : on les lit debout, entre deux séries, avec les
 * mains moites. Une consigne qu'on ne lit pas ne protège personne.
 */
export const FICHES_TECHNIQUES: Record<string, FicheTechnique> = {
  ...FICHES_PREMIERES,
  ...FICHES_PECTORAUX_ABDOS,
  ...FICHES_DOS,
  ...FICHES_JAMBES,
  ...FICHES_HANCHES,
  ...FICHES_BRAS,
  ...FICHES_EPAULES,
};

/**
 * Tempos propres à un mouvement, par slug.
 *
 * DÉLIBÉRÉMENT COURT. `tempoEffectif` applique déjà une politique canonique
 * quand rien de plus précis n'existe, et l'écran l'annonce comme un « repère
 * général ». Remplir cent vingt tempos pour faire disparaître des `null`
 * transformerait cette honnêteté en fausse prescription : un `3-1-1-0` posé
 * par défaut sur chaque exercice se lirait comme une consigne réfléchie.
 *
 * N'entrent donc ici que les mouvements où le tempo dit vraiment quelque chose
 * que la famille — polyarticulaire ou isolation — ne dit pas déjà. Trois cas,
 * et chacun a sa raison écrite.
 */
export const TEMPOS_PAR_DEFAUT: Record<string, string> = {
  /*
   * 3 s de descente · 1 s de pause en bas · 1 s de remontée · pas de pause en
   * haut. La pause étirée est le sujet : c'est le rebond en position basse
   * qu'on cherche à supprimer, et le retour terrain du 6 septembre le nommait.
   */
  "hack-squat": "3-1-1-0",
  /*
   * 2 s pour laisser les bras revenir vers l'avant · aucune pause étirée · 1 s
   * pour tirer les coudes en arrière · 1 s de dos contracté. C'est cette
   * dernière seconde qui empêche le balancier, l'erreur fréquente de
   * l'exercice — et elle porte bien sur le QUATRIÈME chiffre.
   */
  "seated-row": "2-0-1-1",
  /*
   * 3 s pour le retour vers le haut · aucune pause étirée · 1 s pour enrouler
   * le buste vers le bas · 1 s de contraction tenue en bas.
   *
   * Le premier chiffre est bien l'EXCENTRIQUE, qui remonte ici : dire
   * « descente longue » serait faux à l'envers. C'est le freinage du retour
   * qui est long, et l'enroulement qui est court.
   */
  "cable-crunch": "3-0-1-1",
};
