# Mannequin et mouvements 3D

Les animations, le matériel, le squelette articulé et la carte des muscles sont originaux.
Le corps est adapté de MHR, le modèle humain de Meta (Apache 2.0, voir `ATTRIBUTION.txt`).
La liste des
exercices suit les identifiants de la base ouverte MoveKit (CC BY 4.0, voir
`src/lib/movekit/ATTRIBUTION.md`), dont seules les métadonnées sont utilisées.

| Fichier | Rôle |
| --- | --- |
| `mannequin.bin` | Corps, poids d'articulation, grille filaire. |
| `relief.webp`, `ombre.webp` | Détails de la version sculptée (310 000 points), cuits pour un corps de 17 000 points. |
| `muscles.png` | Rouge : numéro de zone × 14. Vert : distance au bord, pour un contour net. |
| `vignettes/*.webp` | Images de la bibliothèque. Produites par `npx tsx src/scripts/vignettes-3d.ts`. |

Les quatre premiers fichiers sortent de `src/scripts/mannequin/construire.sh` (mode d'emploi
en tête). Pour modifier un muscle : `src/scripts/mannequin/muscles.py`.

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
