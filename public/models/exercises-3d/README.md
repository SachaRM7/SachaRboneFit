# Mannequin et mouvements 3D

Les animations, le matériel et le squelette articulé sont originaux. Le corps est une
peau tendue sur l'anatomie de BodyParts3D (CC BY-SA 2.1 Japon, voir `ATTRIBUTION.txt`) :
cette licence s'applique au modèle et aux vignettes, pas au code. La liste des
exercices suit les identifiants de la base ouverte MoveKit (CC BY 4.0, voir
`src/lib/movekit/ATTRIBUTION.md`), dont seules les métadonnées sont utilisées.

| Fichier | Rôle |
| --- | --- |
| `mannequin.bin` | Corps, poids d'articulation, zones musculaires, maillage filaire. Produit par `src/scripts/sculpter-mannequin.ts` (mode d'emploi en tête du fichier). |
| `vignettes/*.webp` | Images de la bibliothèque. Produites par `npx tsx src/scripts/vignettes-3d.ts`. |

## Où est quoi (`src/lib/exercises-3d`)

- `squelette.ts` : cinématique inverse. Une pose décrit des **contacts** (mains, pieds,
  bassin) ; coudes et genoux en découlent.
- `familles/` : gestes paramétrés (squat, développé, rowing, gainage…).
- `repertoire.ts` : un identifiant → une famille et ses réglages. C'est là qu'on ajoute
  un exercice.
- `accessoires.ts` : barres, disques, bancs, poulies, machines, selon la charge.
- `mouvement.ts` : erreurs simulées. `correction.ts` : angles et correcteur caméra.

`src/lib/exercises-3d/exercises-3d.test.ts` vérifie chaque mouvement : appuis atteints,
rien sous le sol, boucles sans saut.

Les gestes sont des démonstrations simplifiées, relues visuellement mais **non validées
par un professionnel**. La couleur indique les muscles ciblés, pas une activité mesurée.
