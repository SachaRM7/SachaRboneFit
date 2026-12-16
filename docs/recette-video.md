# Laboratoire de mouvement — validation intermédiaire

## Validation des images réelles

L’essai de profil utilise un extrait de 8 s, à partir de 57,1 s, du film de l’US Army [Hand-Release Push-Up, Event 3](https://commons.wikimedia.org/wiki/File:Army_Combat_Fitness_Test-_Hand-Release_Push-Up_(HRP)_(Event_3).webm), domaine public aux États-Unis. Recadrage sur le sujet, vidéo muette. Le geste comprend une pause mains décollées en bas. Ce fichier éprouve la chaîne vidéo et ne valide pas les seuils de la pompe classique. Le bras très replié à la dépose modifie fortement l’angle apparent. Le minimum angulaire ne décrit donc pas ici la fin de la descente.

À 10 échantillons/s, 80 images ont fourni les points nécessaires. Le détecteur a isolé un retour complet en extension entre 1,1 et 4,7 s. Les fractions de cycle qui encadrent ce retour sont exclues. Aucune régularité ne peut être déduite d’un seul cycle. La vidéo annotée de 800 × 386 a été exportée dans Chromium puis relue jusqu’à son terme. FFprobe confirme 160 images H.264 en 8 s. Le test du composant à 390 × 844 confirme aussi la sauvegarde chiffrée, la réouverture et l’effacement local après rechargement.

Pour trois tests séparés, les neuf premières secondes des vidéos de Goulart sur wger, sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), ont été décodées à 640 × 360 sans son. Aucun de ces fichiers ni leur transformation n’est distribué.

| Extrait | Images retenues | Résultat et réserve |
|---|---:|---|
| [Squat](https://wger.de/media/exercise-video/615/341081aa-218d-4011-8e71-fe3ffde3a20e.mp4) | 88/90 | Un cycle complet estimé. La présence d’une charge exclut une validation du squat libre. |
| [Tractions](https://wger.de/media/exercise-video/475/11ab2a25-ca6b-481f-9161-1043c17e2534.mp4) | 75/90 | Les interruptions empêchent de compter les répétitions de façon fiable. |
| [Dips](https://wger.de/media/exercise-video/194/d039ec90-474d-47a9-a3ad-bf0b00828c82.MP4) | 33/90 | Rapport limité, couverture insuffisante. |

La qualité affichée porte sur la visibilité et la continuité, sans valeur médicale. Il reste à comparer les résultats à un comptage manuel sur plusieurs vidéos de chaque exercice, et à tester iOS sur appareil réel.

## Exécution et solution de repli

Les scripts predev et prebuild copient le moteur WASM depuis le paquet installé. Le modèle Lite est fourni avec son empreinte dans public/pose. Le navigateur lit la vidéo par URL blob et décode une image toutes les 100 ms. Le canevas dessine uniquement les points estimés sur les images visibles. Les annotations sont échantillonnées, les images de fond à 20 Hz proviennent du fichier original. Le MP4 est muet. Le fichier et les points restent locaux. Le volet de sauvegarde repose sur AES-GCM, avec clé dérivée d'une phrase secrète et purge des copies expirées à la prochaine ouverture.

Si WebCodecs ne prend pas en charge H.264, l’application signale cette limite. L’alternative prévue est un encodeur FFmpeg local sur ordinateur. Le lecteur transmettrait les images composées à un processus lié à la boucle locale via un canal authentifié éphémère, avec contrôle d’origine, taille et cadence bornées, sans accès réseau sortant. La sortie serait vérifiée par FFprobe avant remise à l’utilisateur et les fichiers temporaires supprimés après lecture ou annulation. Ce second encodeur reste à implémenter. Aucun service vidéo externe n’est configuré.
