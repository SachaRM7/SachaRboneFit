# Le Coach en 3D

Construit pièce par pièce, comme un jouet articulé, dans [Baku](https://github.com/anomalyco/baku) (Blender sans écran), d'après les dessins de `assets/coach-mascot/masters/`.

| Étape | Fichier | Rôle |
|---|---|---|
| 1 | `1-corps.js`, `bras.js` | plaques du tronc, bras, mains, jambes : chaque pièce à part, puis emboîtée avec un jeu |
| 2 | `2-tete.js` | casque, cadre, vitre, oreilles, antennes, emblème |
| 3 | `3-squelette.js` | maillages légers, dépliage, squelette et contrôleurs |
| 4 | `5-visage.js`, `expressions.js` | seize expressions et le clignement |
| 5 | `4-studio.js`, `6-textures.js` | lumière, relief et ombres cuits |
| 6 | `7-accessoires.js` | haltères, chevalet, plan, planchettes, gourde, éclats |
| 7 | `8-animations.js`, `poses.js`, `poser.js` | treize boucles d'état, quatre gestes |
| 8 | `9-exporter.js`, `empaqueter.py` | `public/coach-mascot/3d/` |
| 9 | `affiches.mjs` | images fixes tirées du modèle |

Chaque script s'applique à la session ouverte, dans cet ordre : `1, 2, 3, 5, 4, 6, 7, 8, 9`.

```sh
ba --session coach script.run --path 1-corps.js --root . --params '{}'
ba --session coach script.run --path 6-textures.js --root . --params '{"sortie":"/tmp/coach","T":2048,"ao":16}'
ba --session coach script.run --path 9-exporter.js --root . --params '{"sortie":"/tmp/coach/coach.glb"}'
python3 empaqueter.py /tmp/coach/coach.glb /tmp/coach/relief.png /tmp/coach/ombre.png ../../../public/coach-mascot/3d
node affiches.mjs
```

Après un changement du modèle, augmenter `VERSION` dans `public/sw.js` : les fichiers de la mascotte sont servis depuis le cache.
