# SachaRbone Fit • Jalon 9

Recette locale de la branche `codex/fit-j9`, basée sur J8 `b2c38b7`. Les données sont fictives. Aucun déploiement, transfert de vidéo personnelle, changement du compte réel ou retrait de From Zero to Hero.

## Correctifs et contrôles

- **Progression de Fit**. Pour deux séries à effort modéré, le moteur demandait 10 et 8 après 9 et 8. Il rattrape maintenant la série en retrait pour viser 9 et 9. L’effort maximal conserve sa règle de consolidation. Le coach distingue la dernière séance terminée d’une séance active ou archivée. Street continue d’utiliser ses propres prérequis, sa semaine et ses règles de récupération.
- **Saisie**. Hors calibration, les pompes lestées se valident en un geste. Une consigne d’effort ne remplit plus l’effort ressenti. La dernière série ne déclenche plus de repos bloquant. Les objectifs Street précisent le nombre de séries, la cible par série et le repos. Le tempo générique de musculation ne s’applique plus aux distances et maintiens. Le détail et le bilan distinguent le poids du corps, les secondes et le portage.
- **Ressenti**. La douleur seule peut être déclarée. Un retour ultérieur sur la technique, la réserve ou l’effort conserve les valeurs précédentes des autres champs. Un autre compte ne peut pas modifier la série. La recommandation de prudence reste visible.
- **Remplacements**. Le serveur réévalue les prérequis et le matériel. Dans la liste des instances déjà présentes au lieu choisi, il compare le type de mouvement, l’unité et la convention de charge. Le remplacement repart de la cible de base de la variante. Une pompe inclinée sans support vérifié et un gainage à la place de pompes sont refusés. Cette vérification concerne le remplacement en séance. La couverture des changements de lieu et des variantes encore absentes du lieu reste à élargir.
- **Régression**. 1 580 tests unitaires, 193 tests de composants et 671 tests d’intégration réussis. L’intégration utilise une base PostgreSQL jetable recréée par les migrations. Les scénarios obsolètes ont été actualisés pour appeler les générateurs déterministes en place, isoler les catalogues des tests et vérifier la rotation hebdomadaire. Les rejets, la séparation des comptes et les sorties vides restent testés. Le passage au vert ne signifie donc pas que 27 anomalies de production existaient.
- **Semaine débutant**. Six journées enregistrées et relues via les services de Fit et PostgreSQL, suivies du repos prévu. La semaine 215 seule ne débloque pas de figure avancée. Ces scénarios accélérés ne prouvent pas les effets physiologiques à long terme.

## Parcours navigateur

Application Next.js construite avec Webpack, authentification locale simulée et vraie base de recette. Playwright WebKit sous Linux à 375 × 812 avec interaction tactile. La vérification des valeurs a porté sur le stockage local, le récapitulatif et PostgreSQL.

| Parcours | Résultat observé |
|---|---|
| Pompes au sol | 2 puis 7 répétitions dans deux séances distinctes, pour une cible de 3. Aucun équipement demandé. |
| Pompes lestées | 4 à 5 kg, effort non renseigné en base. |
| Marche du fermier | 32 m avec 8,5 kg à gauche et 10 kg à droite. Les trois valeurs se retrouvent à la séance suivante. |
| Mobilité générale | 53 secondes, sans charge ni répétition. |
| Remplacement et interruption | Pompes au sol remplacées par des murales, nouvelle cible de 6, pause puis reprise. Après 8 répétitions, fermeture du navigateur, nouveau profil vierge et reconnexion. La séance est retrouvée avec 8 répétitions, sous le bon mouvement. |

Le bouton de validation a été vérifié en interaction tactile à 320 × 568, 375 × 812 et 430 × 812 sur les quatre mouvements. Aucun débordement horizontal constaté. Un message WebKit « Load failed » au changement de page et des erreurs de préchargement sur une navigation rapide restent à surveiller. Les nouvelles passes de reprise, d’analyse et de saisie sous la cible ont abouti sans ces messages après stabilisation de la page. La cause exacte reste inconnue.

## Migration et restauration

L’importateur lit les séries explicites et le stockage compact `sets1` du schéma 2. Le test utilise `makeItem`, `begin`, `advance`, `serialize` et `migrate` de Hero, révision `c0a962a`. Le jeu de données livré contient 100 séances fictives sur 100 jours, dont 10 archivées. Chaque séance comprend neuf pompes, 75 secondes de repos et un portage de 32 m réparti en 12 et 20 m. Fit conserve le trajet total et les charges par main. Le fichier initial garde le détail aller et retour.

1. Copier la base de recette isolée. L’état de référence compte 117 séances et 239 séries.
2. Appeler `importerStreet(uid, gymId, fichier)` sur le compte de recette vide. Les 100 entrées sont prêtes et aucune séance n’est créée.
3. Sur cette copie, ajouter le quatrième argument `true`. Le total atteint 217 séances et 439 séries. Les 90 séances non archivées sont visibles dans l’historique Street du compte. Au second passage, les 100 entrées sont reconnues sans ajout.
4. Recréer une base depuis la copie initiale. Les nombres de lignes et empreintes des contenus triés des 29 tables publiques concordent. La copie repose sur PostgreSQL TEMPLATE au sein d’une même instance. Une restauration depuis un fichier externe sur l’hébergeur cible reste à tester.

Les dates ambiguës, unités incohérentes et efforts sans détail latéral restent à rapprocher. La clé de reprise dérive de l’horodatage. Comparer manuellement deux versions modifiées d’une séance au même instant. Les notes et durées exactes sont conservées pour les séances acceptées. L’import complet du profil, des records indépendants, des objectifs, des préférences, des journaux séparés et des photos reste à réaliser. Conserver les originaux intégraux. Ne pas appliquer cette recette aux données personnelles.

## Vidéo et Dot

Sur le même extrait réel de 8 s, WebKit et Chromium détectent un cycle complet sur 80 images analysées. L’amplitude apparente varie de 115° à 135° selon le navigateur. Cette différence ne décrit aucun changement de technique. Aucune régularité ne peut être déduite d’un seul cycle. Les exports H.264 contiennent 160 images à 20 images/s en 800 × 386. Le MP4 issu de WebKit se lit jusqu’au bout dans les deux moteurs. Celui de Chromium s’est lu une première fois sous WebKit, puis la lecture a calé à six images, y compris lors de trois relances isolées. Les encodages ont des plages de couleurs différentes. Le lien causal reste à établir.

**Secours local**. Avec Node 24 et FFmpeg incluant libx264, exécuter `node scripts/mp4-local.mjs export.mp4 copie.mp4` sur l’ordinateur qui détient le fichier annoté. Cet outil en ligne de commande convertit la piste vidéo en H.264 Baseline 4:2:0 sans son. Il ne fonctionne pas directement dans Safari et ne permet pas l’export initial sur un navigateur dépourvu de WebCodecs. Il refuse d’écraser une destination existante. Le même fichier Chromium converti a été relu jusqu’à 8 s avec 160 images rapportées à deux reprises dans WebKit et une fois dans Chromium. Source, licence et protocole dans [recette vidéo](recette-video.md).

Le client MCP officiel a exercé les routes HTTP locales, PKCE, la séparation des droits, le rejeu, la rotation des jetons, la révocation et l’isolation de deux comptes. L’identité de recette est simulée. La validation distante requiert l’origine HTTPS de Fit et les URI de redirection exactes du Dot, puis une connexion avec le Dot personnel, une lecture et une écriture autorisée, une vérification après expiration du premier jeton et un essai de révocation.

## Avant accord utilisateur

- Tester Safari sur iPhone physique, y compris les zones sûres, le clavier décimal, le retour d’arrière-plan, la caméra, le stockage et la lecture dans Photos.
- Comparer plusieurs séries de pompes classiques autorisées et annotées manuellement aux résultats. Le clip fourni est une variante avec décollement des mains. Contrôler séparément squats, tractions et dips. La preuve de concept du laboratoire anatomique 3D à cinq mouvements reste distincte.
- Vérifier le rapprochement des dix fiches communes, les autres données Hero et la sauvegarde restaurable sur l’hébergeur. Terminer l’essai du Dot distant et la validation utilisateur avant toute décision de retrait.

## Rejouer les tests

Sur une copie de Fit à la révision `4b624a9`, utiliser le bundle cumulatif ou appliquer dans l’ordre les trois patchs J3, J4–J8, J9. Si J8 est déjà installé, appliquer uniquement J9. Voir [livraison J4–J8](livraison-j4-j8.md) pour les migrations et la configuration. Aucune migration SQL supplémentaire pour J9. Après installation des dépendances sous Node 24, exécuter `npm test`, `npm run test:composants`, `npm run test:integration` sur une base jetable et `npm run build -- --webpack`.
