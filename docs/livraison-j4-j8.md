# SachaRbone Fit • Jalons 4 à 8

Branche locale `codex/fit-j4-j8` sur Fit `4b624a9`, après J3 `7cf88fd`. Livraison de recette sur données fictives. Aucun changement de production. L’ancienne application et les données personnelles restent en place.

## 4 • Street Workout dans Fit

Programme et Mon espace donnent accès à `/programme/street`. La section a sa propre semaine, ses critères de passage, son inventaire et ses séances libres avec ou sans circuit. Le carnet, les séries, les lieux et le suivi de récupération restent ceux de Fit. Les informations nutritionnelles de ce lot sont des apports quotidiens en énergie et protéines.

Le catalogue et les modules métier de From Zero to Hero proviennent de la révision `c0a962a`. Les 73 fiches ont des identifiants distincts. Dix correspondances utilisent des identifiants existants de Fit. Les autres variantes gardent une identité propre. La résolution des fiches et des instances a lieu à la demande. Les mouvements introduits par Street dans un lieu ne doivent pas modifier la calibration d’une autre salle. Les rôles musculaires sont textuels. Les variantes sans dessin vérifié conservent leurs instructions. Le laboratoire anatomique 3D reste inchangé.

La capacité du matériel, les vérifications de stabilité, les prérequis, les retours de technique et de douleur, l’historique et la récupération influencent les propositions. La semaine 215 seule ne débloque aucune figure avancée. La progression de Street s’appuie sur le carnet de Fit et des règles propres au programme. L’équivalence complète avec le moteur de musculation reste à évaluer, ainsi que l’inventaire par lieu, les dix rapprochements et la progression sur plusieurs années de pratique réelle.

### Import et restauration

La fonction opérateur `importerStreet(uid, gymId, fichier)` de `src/services/import-street.ts` produit par défaut un inventaire sans écriture métier. Elle traite les séances lisibles de schéma 2 avec identifiants explicites. Une date déjà occupée appelle un rapprochement. Les mesures impossibles à convertir sont signalées. L’import explicite avec le quatrième paramètre à vrai est transactionnel et rejouable sur les mêmes données. Le test a retrouvé 40 m avec 5 kg à gauche et 8 kg à droite, sans duplication au rejeu.

Les sauvegardes compactes, objectifs, records antérieurs, réglages, journaux séparés et photos demandent une reprise dédiée. Conserver intégralement les originaux. Ne pas lancer l’import sur le compte réel. La copie et la restauration PostgreSQL de recette au jalon 4 ont conservé le nombre et l’empreinte des 95 séries. Refaire la répétition sur un export représentatif et sur le schéma final avant toute bascule.

## 5 • Dot

Le serveur MCP HTTP de Fit utilise le SDK officiel. Les 14 outils de lecture couvrent notamment les statistiques, les analyses partagées et le bilan hebdomadaire. Sept écritures couvrent création et modification de séance, proposition d’adaptation, performance communiquée, objectif, récupération et matériel. Les propositions restent distinctes des opérations appliquées. Les déclarations explicites et clés de rejeu sont vérifiées côté serveur. Le client reste responsable de recueillir une déclaration humaine authentique.

Pour la recette distante, définir `FIT_MCP_ORIGIN` avec l’origine HTTPS de Fit sans barre finale, puis `FIT_DOT_REDIRECTS` avec les adresses HTTPS exactes fournies par Dot, séparées par des virgules sans espaces. Le client doit accepter l’enregistrement dynamique avec une seule redirection autorisée, OAuth avec PKCE S256 et la ressource `/mcp`. Sans configuration, le serveur reste fermé. Se connecter à Fit dans le navigateur, puis autoriser Dot en lecture avant de tester séparément l’écriture. Révocation dans `/settings/dot`.

Les essais ont utilisé un client MCP HTTP sur boucle locale et une identité Fit de recette simulée. Redirection non autorisée, preuve PKCE incorrecte, réutilisation d’un code, écriture en lecture seule, rejeu identique et divergent, second compte, rotation après expiration forcée et révocation ont été contrôlés. Il reste à tester le vrai Dot, son renouvellement après une heure révolue et la révocation distante. Aucun accès à Apple Santé ou au planning n’a été établi. La mascotte existante reste visible en séance.

## 6 et 7 • Analyse et lecture vidéo

Depuis Street Workout, ouvrir Analyser un mouvement. La route `/programme/video` permet l’import ou la capture via le sélecteur de l’appareil, avec une limite de deux minutes et 128 Mo. L’association à une séance ou une série récente est facultative. Le modèle MediaPipe est livré localement sous `public/pose`. Le moteur et les bibliothèques WebAssembly sont préparés par les scripts npm. Le lecteur propose les annotations, le ralenti, l’accès aux cycles et leur comparaison. Les corrections dépendent des éléments observables. Aucun score médical ou de sécurité.

Voir [le protocole vidéo](recette-video.md) pour les sources et leurs limites. La démonstration porte sur une pompe avec décollement des mains. Les seuils de la pompe classique, des squats, tractions et dips nécessitent encore une validation par comptage humain sur plusieurs captations représentatives. Safari iOS et la capture sur appareil physique restent à tester. Le repli par FFmpeg est décrit et reste à développer.

## 8 • Effet des mesures sur la progression

La conservation chiffrée locale, l’ajout de mesures au profil Fit, la diffusion à Dot et l’application d’une consolidation sont des choix distincts. Les vidéos, photos et points anatomiques ne sont jamais transmis au MCP. Les rapports liés à une séance archivée sont écartés du moteur et du partage.

La règle expérimentale exige un rapport de la version courante, une qualité exploitable, une couverture minimale de 90 % et au moins trois cycles. Une dispersion d’amplitude supérieure à 15° ou une variation relative de durée supérieure à 20 % permet de proposer un maintien de cible. Il expire 14 jours après l’ajout du rapport et peut être annulé. Une mauvaise capture ne change rien au programme. Deux séances synthétiques ont fait passer la cible de quatre à cinq, puis la consolidation acceptée l’a maintenue à quatre. L’annulation a rétabli cinq sans modifier l’historique.

## Reproduire sur une copie de recette

1. Partir de la révision Fit indiquée. Appliquer le patch J3 si nécessaire puis celui des jalons 4 à 8 par `git am`. Utiliser Node 24, `npm ci` et les paramètres de recette indiqués dans `.env.example`. Ne pas reprendre de secrets de production.
2. Sur un serveur PostgreSQL jetable, appliquer dans l’ordre les migrations SQL de `src/db/migrations` absentes de la copie. J3 ajoute 0019 à 0021. Ce lot ajoute 0022 à 0025. Comparer les rôles et restrictions d’accès. La commande `npm run verifier:migrations` requiert une base d’administration jetable et recrée ses deux bases temporaires.
3. Exécuter `npm test`, `npm run test:composants` et sur une base distincte jetable `npm run test:integration`. La suite d’intégration écrit et efface des données. Rejouer aussi les scénarios de deux comptes et de nouveau départ après les tests Street sur la même base. Construire via `npm run build -- --webpack`.
4. Avant une migration réelle, figer les écritures, sauvegarder Fit et les exports Hero, restaurer dans un environnement isolé et comparer les comptes, identifiants, séries, unités et dates. Pour revenir en arrière, conserver aussi le delta des écritures, restaurer la copie vérifiée avec la version Fit correspondante et rapprocher le delta avant réouverture. Ne supprimer aucune colonne ni application.

## Résultats de recette locale

- Compilation Next.js avec Webpack réussie. Les deux exports incompatibles avec les conventions de route et de page de Next.js ont été corrigés. ESLint sur les fichiers de la dernière correction sans avertissement.
- 1 579 tests unitaires et 191 tests de composants réussis. Une semaine fictive de six séances et un jour de repos a été enregistrée et relue via les services PostgreSQL. Le scénario de 30 tests sur deux comptes et le redémarrage d’un programme a été rejoué après Street et réussit.
- Sur la suite complète, 641 tests d’intégration sur 668 passent. Les 27 noms en échec correspondent exactement à ceux de Fit avant le jalon 3 dans cet environnement. Seize concernent les tâches programmées, quatre les débriefs, trois la progression, deux l’archivage, un le lieu et un la vue du programme. Ces écarts restent ouverts avant une mise en production.
- 26 migrations sur une base vide et comparaison de 484 éléments avec le schéma Drizzle sans divergence. Sur le schéma final, copie puis restauration dans une autre base PostgreSQL jetable du même serveur. Les décomptes et empreintes des 29 tables publiques concordent, dont 43 séries et huit séances. Une restauration depuis un support externe reste à tester.
- Chromium, 390 × 844, authentification simulée et vraie base locale. Choix de Street, lundi de force, pause, reprise, sept pompes murales pour une cible de six, fermeture de l’onglet et réouverture. Sept répétitions retrouvées dans le navigateur et dans PostgreSQL. Aucun débordement horizontal mesuré sur Street ou le rapport vidéo. Cette fenêtre mobile ne reproduit pas Safari sur un iPhone.
