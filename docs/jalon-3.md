# Jalon 3 — moteur de séance commun

Travail local sur la base de 4b624a9. Aucun déploiement de Fit et aucun transfert de données personnelles. Le site des 14 écrans est une maquette séparée.

## Ce que couvre ce lot

- Dans la calibration, un mouvement libre pouvait être sélectionné par le moteur puis refusé au moment de créer sa ligne en inventaire complet. La création lui affectait aussi une charge totale. Le besoin réel est maintenant résolu avant ce contrôle. Un exercice qui exige une barre ou une machine garde ses conditions. Les anciennes fiches mal classées ne sont pas réécrites.
- En modes Focus et Liste, les répétitions au poids du corps se saisissent sans champ de charge. La valeur interne est zéro. Une variante lestée doit avoir sa propre convention. Le ressenti est facultatif hors calibration. Le moteur conserve la réalisation, même en dehors de la cible.
- Six formats supplémentaires sont pilotés par exercises.format_effort. La série porte une mesure structurée avec les unités réelles. Un portage peut comporter deux charges distinctes. Les estimations de force ignorent les mesures sans couple charge et répétitions.
- La sauvegarde en cours de séance et la clôture vérifient le format côté serveur. Les deux connexions PostgreSQL utilisent la même sérialisation JSON. La correction ne réécrit pas les objets historiques éventuellement doublement encodés.
- La pause est persistée dans le navigateur. Les temps de pause sont déduits de la durée. L’accueil et le plan distinguent l’absence de données de récupération. Un effort moyen de 9,5 sur 10 ou plus conduit à consolider même en haut de fourchette.

## Vérification et déploiement

Les migrations 0019 à 0021 protègent quatre tables contre un accès direct, ajoutent les mesures et alignent les contraintes du débrief. La comparaison sur bases vides a retrouvé 419 éléments identiques après 22 migrations. Avant déploiement, vérifier les rôles du serveur sur une copie de recette, les droits et les contraintes déjà présentes. Tester une sauvegarde et sa restauration sur une base isolée. Conserver la version applicative et le schéma précédents. Si des séries avec mesures ont déjà été écrites, suspendre les écritures et les sauvegarder avant toute restauration. Ne jamais supprimer la colonne pour revenir en arrière.

Les essais Chromium à 390 × 844 utilisent les composants réels avec réseau simulé, fermeture et réouverture d’onglet. Les tests PostgreSQL séparés exercent les routes avec identité de recette. Ces contrôles ne couvrent pas encore une séance complète sur Safari iOS.

Le catalogue de 73 mouvements, la programmation Street Workout et la migration des historiques restent au jalon 4. Les formats spécialisés sont testés avec des fiches de recette. Aucun objectif de durée ou de distance personnalisé n’est encore produit par le moteur de charge. La validation sur appareil, une semaine débutant, les remplacements en situation et les tests de restauration sont encore à faire.
