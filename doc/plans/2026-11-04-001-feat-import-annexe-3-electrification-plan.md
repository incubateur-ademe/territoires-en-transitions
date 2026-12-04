---
title: 'feat: Import du plan Électrification'
type: feat
status: in-progress
date: 2026-11-04
---

# Import du plan Électrification

Dernière mise à jour : 2026-12-03.

## Recette du 3 décembre : une seule PR

Décision : [ADR 0026](../adr/0026-tolerances-lecture-import-electrification.md).
Cette section remplace les anciennes règles de lecture du plan ; les preuves
plus anciennes restent datées.

- [x] Garder le vide et les séparateurs déterministes ; confier les formulations d'absence à l'interprétation IA existante, sans confondre absence, incertitude, zéro et Non.
- [x] Lire les dates courantes et les bornes des périodes ; signaler les dates omises ou anciennes.
- [x] Partager le mapping des statuts et préserver un statut explicite contradictoire.
- [x] Rapprocher les variantes de libellés par IA après comparaison normalisée au canevas : sections, puis champs et colonnes, puis dates. Accepter les axes ponctués et les sous-axes libres.
- [x] Conserver les engagements non chiffrés ; interpréter les réponses qualitatives sans exception de vocabulaire et conserver le texte en cas d'incertitude.
- [ ] Reporté : reconnaître une fiche exemple par son contenu lorsqu'elle est déplacée dans la section B. La section C dédiée aux exemples reste exclue ; aucune copie de l'exemple officiel n'est maintenue en configuration.
- [x] Supprimer la déduction d'unité par préfixe du titre : réutiliser l'assistance IA après lecture des valeurs, uniquement pour les indicateurs libres sans unité. Signaler l'unité retenue, bloquer les ambiguïtés et préserver la décision à la reprise.
- [x] Centraliser les déclarations de type et d'unité du titre, réutiliser le lecteur Oui/Non et retirer la déduction d'unité à partir d'un mot entre parenthèses. Refuser les déclarations contradictoires et conserver la priorité au catalogue.
- [x] Conserver les avertissements et décisions de lecture dans le checkpoint et le compte rendu.
- [x] Centraliser les libellés du compte rendu, les messages contextualisés et les paramètres du canevas ; réutiliser leurs définitions dans l'extraction, la résolution et la persistance.
- [x] Séparer la lecture des observations et la résolution des unités du lecteur d'indicateurs, avec les règles et contrats existants, sans modification de comportement.
- [x] Qualifier les suites existantes avec LLM simulé : 256 tests d'extraction, résolution et reprise, et 29 tests du parcours complet passent après report de la détection de l'exemple (4 décembre). Les unités implicites, les refus sans valeur par défaut, la priorité aux unités explicites et la reprise sont couverts. TypeScript, lint avec le graphe Nx, formatage et vérification du diff passent. Aucun appel IA réel.
- [ ] Déployer et reprendre la recette du document réel du 3 décembre avec lancement humain.

Ne pas prendre automatiquement le maximum d'une fourchette. Les références
inconnues, dates inversées et observations ambiguës restent bloquantes.
Les anciens checkpoints ne sont pas repris ; relancer l'import du document.

## Historique du découpage initial

Ce plan applique l'[ADR 0022](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md)
et l'[ADR 0024](../adr/0024-publier-donnees-electrification-sans-deploiement.md)
pour la publication des données métier sans déploiement.
Le découpage initial en quinze PRs est remplacé par les livraisons A et B.
La publication des configurations sans déploiement fait l'objet de la
[PR C dédiée — #5815][pr-publication], basée sur B : `feat/electrification-data-publication`. B conserve
ses données embarquées et reste déployable sans cette évolution. Les décisions,
sources et preuves des anciens lots restent dans
[l'historique de l'ADR](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#historique-des-décisions-et-des-prs).
Les PRs A et B suivent le périmètre élargi : A reprend aussi les refactorings
actifs sans changement de comportement ; B garde les évolutions fonctionnelles.
Au moment de ce découpage, l'import Électrification n'était pas activé en production. La
[décision du 19 novembre](../adr/0024-publier-donnees-electrification-sans-deploiement.md#contrat-unique-avant-activation-en-production---19-novembre-2026)
retire la rétrocompatibilité : seuls les formats courants du catalogue et du
checkpoint sont pris en charge.

Les [retours de recette TT-67 du 11 novembre][retours-tt67] sont intégrés au
périmètre de B. Leur validation locale est décrite ci-dessous ; la recette
de la version déployée reste à effectuer.

## Retours de recette TT-67 - 25 novembre 2026

Les [décisions du point produit](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#décisions-de-recette-du-25-novembre-2026)
remplacent les blocages du 24 novembre sur les formulations E05 et les
périodicités. Les cases de code ne valent pas validation en environnement déployé.

- [x] Conserver les liens d'indicateurs catalogue malgré une périodicité du
      document différente, sans écrire leurs résultats et objectifs.
- [x] Afficher un avertissement localisé avec les deux périodicités et les
      conséquences de l'omission. Préserver les valeurs existantes et importer
      normalement les autres indicateurs ; conserver les contrôles de validité
      des périodes, unités, références et de la définition publiée.
- [x] Remplacer la règle spécifique E05 par le rapprochement IA existant pour
      les libellés non reconnus, y compris les variantes E05 gaz/fioul non
      identiques au catalogue après normalisation. Signaler chaque rapprochement
      à vérifier ; appliquer `allowInterpretedEngagements`,
      activé pour cette recette, sans liste de codes ou de variantes métier dans
      le lecteur.
- [x] Signaler chaque rapprochement IA accepté avec les deux libellés. Conserver
      le rapprochement en checkpoint et réappliquer la politique à la reprise,
      sans nouvel appel IA ni conversion des valeurs.
- [x] Valider les suites e2e existantes : création réelle du plan et des liens,
      absence d'écriture incompatible, valeurs existantes préservées, variantes
      officielles avec avertissement, tolérance désactivée et reprise.
- [x] Exclure les sources propres aux plans et démarches du badge et du filtre
      open data, en réutilisant leur catégorie commune existante.
- [ ] Auditer les huit objectifs signalés sur la collectivité 5556 : retrouver
      leurs plans et jobs, distinguer plusieurs imports de nouveaux plans d'un
      éventuel doublon dans le même plan. Le stockage par plan et la conservation
      après suppression restent inchangés ; aucune déduplication automatique.
- [x] Recette de production de #6036 : V1 importé avec avertissement E05,
      badge open data corrigé sur 5556, contradiction E05 refusée sans plan.
      Les indicateurs trimestriels `1.2.1-a` et `1.2.1-b` restent liés sans
      nouvelles valeurs annuelles dans la variante du document 03 utilisant
      les codes d'engagement.
- [x] Distinguer une réponse IA invalide d'un refus documentaire, conserver
      les refus de contradictions et la politique de tolérance à la reprise.
- [x] Rejouer le V1 et le document 03 après #6045 : refus sur E05 puis E02,
      aucun plan créé. Cette livraison ne résout pas les refus intermittents.
- [x] Reproduire le refus E05 localement avec le catalogue de production et
      Albert `gpt-oss-120b`. Conserver les réponses structurées dans la CLI ;
      le modèle juge l'action et les objectifs incertains malgré un périmètre
      différent identifié.
- [x] Fournir le contexte du programme Électrification et séparer les écarts
      de périmètre de la comparaison des objectifs chiffrés, tout en conservant
      le refus des solutions explicitement contraires.
- [x] Décision du 25 novembre après les essais locaux non concluants : abandonner
      la classification fine des périmètres par IA. Afficher systématiquement
      "Rapprochement à vérifier" avec les deux libellés. Désactiver la tolérance
      bloque tous les rapprochements IA, y compris à la reprise d'anciens
      checkpoints ; les reconnaissances déterministes restent autorisées.
- [x] Contraindre le schéma envoyé au modèle aux codes candidats et à la citation
      exacte du document. Conserver le contrôle applicatif de ces réponses.
- [x] Qualifier ce correctif avant publication : V1 et document 03 deux fois,
      E10 reconnu, avertissement systématique pour chaque rapprochement IA ;
      maintien du gaz, solution explicitement non électrique et échéance
      contradictoire refusés.
      Sept évaluations humaines réussies le 25 novembre avec le catalogue de
      production et Albert `gpt-oss-120b` : 43 appels sans erreur technique.
      La CLI qualifie l'extraction sans création de plan ; les e2e vérifient
      le compte rendu et les écritures avec un faux LLM (249 tests réussis
      en 29,57 s sur le code qualifié).
- [ ] Après déploiement, confirmer ces résultats dans le navigateur, puis
      compléter la recette des quatre indicateurs trimestriels et des ambiguïtés.
- [ ] Clarifier avec Émeline la fréquence de mise à jour et la période mesurée.
      Cette clarification ne bloque plus l'import ; aucune conversion ou reprise
      automatique des valeurs ignorées n'est prévue.

Complément des [retours de Clément du 25 novembre au soir][retours-tt67],
intégré à #6047. Les décisions et limites sont détaillées dans
l'[ADR](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#complément-de-recette-de-clément-du-25-novembre-au-soir).

- [x] Regrouper plusieurs avertissements dans une section dépliable du compte
      rendu, avec leur nombre et tous leurs détails. Conserver les erreurs,
      données préservées et avertissements isolés visibles, sans règle propre
      à l'Électrification dans le composant commun.
- [x] Préciser les erreurs de cible avec la valeur saisie et les libellés,
      unités et échéances du catalogue, sans élargir la lecture sémantique.
      Les cas B8/B9 restent hors périmètre selon la décision produit.
- [x] Rappeler la décision annuelle déjà acceptée pour les deux recensements
      `9.1.1-a` et `11.1.1-a`, conforme au catalogue de production exporté
      le 25 novembre. Leur import avec valeurs annuelles reste inchangé.
- [x] Prendre en compte la recette de Clément sur les quatre trimestriels :
      liens conservés, valeurs annuelles omises, avertissements présents.
      Ce constat ne valide pas la nouvelle présentation de #6047.
- [ ] Confirmer la présentation et les diagnostics après déploiement de #6047,
      puis reprendre la qualification des formulations avec lancement humain.
- [ ] Vérifier le parcours avec les droits d'une collectivité hors super-admin
      et des documents réellement remplis.
- [ ] Nettoyer les 21 plans TEST signalés sur 5556, après identification des
      plans concernés ; aucune suppression réalisée dans cette PR.

Validation locale de ce complément : 251 tests réussis en 42,45 s dans les
deux suites backend existantes, avec PostgreSQL et lecteur DOCX réels, faux
LLM. Six scénarios Storybook réussis dans Chromium en 17,38 s, dont l'ouverture
des douze avertissements et la présence de tous leurs détails. Le cas e2e
mobile existant est complété pour conserver les erreurs visibles et consulter
les avertissements ; il n'a pas été exécuté localement. Aucun nouveau
fichier de tests ni appel IA réel. Les contrôles de typage frontend/backend
et le lint ciblé passent.

Validation locale historique de #6036 : 241 tests passaient dans les deux
suites e2e existantes (29 s), avec le vrai lecteur DOCX, PostgreSQL local et un
faux LLM. Le compte rendu persistant, la reprise et le refus lorsque la tolérance
est désactivée étaient vérifiés. Typage backend/specs, ESLint et Prettier ciblés
passaient.
Aucun nouveau fichier de tests ni appel à un modèle réel lors de cette validation
locale. La recette de production et ses limites sont détaillées dans
l'[ADR](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#décisions-de-recette-du-25-novembre-2026).

Validation locale du complément après recette : les deux suites passent avec
246 tests en 30 s, toujours avec le vrai lecteur DOCX, la base locale et un faux
LLM. Les cas existants couvrent désormais les trois dimensions, les réponses
techniques invalides et les avertissements E01/E02 ; le parcours complet
conserve son contrôle du compte rendu persisté. Aucun nouveau fichier de tests.
Typage backend/specs, ESLint et Prettier ciblés passent. Le modèle réel n'a pas
été relancé pour cette correction.

Validation du badge : régression reproduite avant correction, puis 64 tests
passants dans les suites e2e existantes de sources de plans et de liste
d'indicateurs (17 s). Les valeurs de production n'ont pas été auditées.

## Retours de recette TT-67 - 24 novembre 2026

Historique : les décisions sur les formulations et les périodicités sont
remplacées par celles du 25 novembre ci-dessus.

Les décisions et limites sont détaillées dans l'[ADR 0022](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#corrections-de-la-recette-du-24-novembre-2026).
Les corrections ci-dessous concernent le code ; leur déploiement et leur
recette restent à faire.

- [x] Lire sans IA les quantités explicitement nommées et "X dont Y", à partir
      des libellés, unités et relations d'inclusion du catalogue.
- [x] Ignorer les textes d'aide du modèle vierge V1 et conserver les contrôles
      sur les fiches remplies.
- [x] Accepter une action référencée par code sans sous-axe : la conserver sous
      son axe, tout en refusant un axe ou sous-axe explicite incompatible.
- [x] Réutiliser les contrôles d'engagements dès la lecture pour signaler les
      doublons, les pourcentages hors bornes et les sous-cibles supérieures au total,
      même si une autre cellule est invalide.
- [x] Préciser les erreurs simples : valeur approximative, code inconnu,
      lien d'une autre collectivité et périodicité attendue. Conserver les
      autorisations de partage et les erreurs par étapes.
- [x] Remplacer la détection locale des approximations par un motif de refus
      structuré dans l'appel IA existant, avec vérification de la cellule citée.
      Ne pas traiter un mot inconnu après un nombre comme une unité. Conserver
      la lecture déterministe des formats reconnus et le contrat de checkpoint.
- [x] Retenir Grist comme référence métier, selon la décision du 24 novembre,
      en remplacement de la demande d'aligner Grist sur le Word.
- [ ] Faire corriger et rediffuser le Word par l'équipe métier, notamment E05.
- [ ] Obtenir la confirmation d'Émeline sur l'annuel pour tous. Les quatre
      références trimestrielles sont `1.2.1-a`, `1.2.1-b`, `1.2.2-a` et `9.2.1-a`.
      Prévoir les définitions annuelles et mappings ou une migration dédiée,
      après inventaire des valeurs existantes ; ne pas changer leur périodicité
      par le seul import du Sheets.
      Cette ancienne condition de déblocage est remplacée par l'omission
      explicite des valeurs incompatibles décidée le 25 novembre.
- [ ] Compléter les URL d'aides dans Grist. Aucun changement de l'import attendu.
- [x] Relever la validation produit du plan maximal en production :
      109 actions + 58 sous-actions + 2 actions d'engagement = 169 fiches.
- [ ] Déployer ces corrections puis rejouer V1, V4 avec E07, les erreurs 02a/02b/02c
      et le cas sans sous-axe. Rejouer 03 après correction des périodicités.
      Le rejeu courant de 03 attend désormais un succès avec avertissements,
      conformément à la décision du 25 novembre.

Validation locale : 276 tests des trois suites e2e existantes de fiches,
engagements et références passent en 25 s. Les nouveaux cas réutilisent le
vrai lecteur DOCX et le faux LLM ; aucun nouveau fichier de tests ni appel
à un modèle réel. Typage backend/specs et lint ciblé vérifiés. La recette
déployée reste ouverte.

Après revue des approximations : 231 tests passent dans les suites de fiches
et de parcours complet (23 s, faux LLM), avec les refus structurés, les preuves
invalides, une approximation niée et la reprise depuis un checkpoint.
L'attente d'appel IA obsolète pour E07 est retirée du test de parcours complet.
Typage, ESLint et Prettier vérifiés ; la compréhension du modèle réel reste
à qualifier en recette.

## Retours de recette TT-67 - 20 novembre 2026

Les décisions produit du 19 novembre et la clarification du 20 novembre
sont intégrées à l'[ADR 0022](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#révision-de-la-lecture-documentaire---20-novembre-2026).
Les cases ci-dessous décrivent le code vérifié localement, pas une livraison.

- [x] Accepter les canevas Word V1 et V4 : socle commun, cellules fusionnées,
      champ de code d'action facultatif et deux objectifs datés de la V1.
- [x] Conserver les codes connus et les liens des cellules référence/titre
      fusionnées ; accepter la ponctuation des paramètres d'URL tout en
      refusant les listes de codes dans une cellule.
- [x] Isoler leurs différences structurelles dans les descriptions de formats
      et l'adaptateur de tableaux. Le lecteur métier reçoit des cellules nommées
      et conserve un contrat normalisé commun.
- [x] Remplacer la configuration globale du canevas par des définitions ciblées
      pour les engagements, actions et indicateurs, sans dupliquer les libellés.
- [x] Retirer `templateVersion` des jobs et checkpoints Électrification.
      Seul le contrat courant est accepté ; les anciens imports de recette
      ne sont pas repris, conformément à la décision du 20 novembre.
- [x] Garder le premier contrat de checkpoint en version 1, déclarée directement
      dans son schéma et réutilisée par l'admission, l'extraction et la reprise.
      Après la première mise en production, vérifier en revue la compatibilité
      de toute évolution de structure ou de sens des données persistées.
- [x] Préserver les deux objectifs sans écraser les valeurs existantes ;
      refuser les objectifs contradictoires pour la même année et le même
      indicateur catalogue, y compris entre fiches, avant toute écriture.
- [x] Utiliser l'unité publiée pour un indicateur référencé par code et
      distinguer une contradiction explicite d'une unité non répétée.
- [x] Corriger les faux positifs d'engagement provoqués par une autre erreur
      et préciser les diagnostics de champs, dates, axes et références.
      Conserver les erreurs indépendantes si le rapprochement IA échoue.
- [x] Ignorer le texte hors tableau et supprimer les avertissements d'aides
      sans URL. Garder les erreurs par étapes, selon la décision produit.
- [x] Remplacer la demande d'aligner Grist sur le Word par la décision du
      24 novembre : Grist fait référence ; correction du Word suivie ci-dessus.
- [ ] Homogénéiser les loaders et espacements ; retirer les cadres
      lecture/extraction du compte rendu d'échec ; vérifier la largeur de l'historique.
- [ ] Prévenir aussi par email en cas d'échec et adapter le texte de progression.
- [x] Éviter le doublon d'une sous-action documentaire et de son complément
      catalogue lorsque le titre est exact et unique, en conservant sa date.
- [x] Expliquer les décomptes 01 (11 actions + 8 sous-actions + 1 réponse Oui/Non + 1 action d'engagement = 21) et 04a (13 actions, modèle et exemple exclus).
- [ ] Rejouer 04b avec son catalogue admis pour vérifier le comptage après
      correction des doublons.
- [ ] Rejouer les documents de recette sur la version déployée.
- [x] Classer le chargement de 15 minutes comme non reproduit, selon la décision
      du 20 novembre. En cas de récidive, demander le lien avec `importJobId`.

Validation : 185 tests backend de lecture/résolution/persistance réussis en
41 s, dont des DOCX synthétiques reproduisant les cellules de la V1 ; les
73 tests d'engagements et du parcours complet ont également réussi sur les
corrections de diagnostics. Après ajout du rapprochement des sous-actions,
les 180 tests du résolveur passent en 34 s, dont les cas de titres ambigus.
IA simulée uniquement. Contrôle TypeScript backend
réussi. Le comportement probabiliste du modèle et les données publiées restent
à qualifier par une recette humaine.

Après réorganisation des configurations et déclaration de la version dans le schéma, les
252 tests e2e de lecture/résolution, admission et reprise passent en 59 s.
Les reprises Électrification incompatibles sont refusées ; les scénarios V1/V4
restent couverts. IA simulée, TypeScript backend et lint ciblé réussis.
Le contrôle Nx des frontières de modules reste à la CI (graphe local absent).

Après corrections de revue du 20 novembre : 198 tests de résolution/persistance
réussis en 46 s. Les nouveaux cas reproduisaient les défauts avant correction ;
aucun nouveau fichier de test. TypeScript backend et lint ciblé passent.

## Livraisons et avancement

| Livraison                                        | Base → branche                               | État                                                                                                                   |
| ------------------------------------------------ | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [PR A — Fondations][pr-foundations]              | `main` → `refactor/plans-import-foundations` | Fusionnée le 16 novembre après corrections de revue et CI verte ; un commit.                                           |
| [PR B — Import complet][pr-import]               | A → `feat/electrification-plan-import`       | Rebasée puis fusionnée le 16 novembre après CI verte ; un commit ; qualification métier restante.                      |
| [PR C — Publication des données][pr-publication] | B → `feat/electrification-data-publication`  | Données initiales publiées en préproduction ; reprise de la recette TT-67 et qualification avant production restantes. |

- [x] Fixer la séparation entre refactorings sans changement utilisateur et évolutions fonctionnelles.
- [x] Intégrer les données vérifiables : 41 sous-axes et métadonnées E07.
- [x] Valider puis fusionner A sans changement de comportement utilisateur.
- [x] Valider B sur A, y compris les chemins générique, PCAET et Excel, puis fusionner B.
- [ ] Valider C sur B et publier ses jeux initiaux dans chaque environnement cible.
- [ ] Compléter les données métier et vérifier leur déploiement.
- [ ] Qualifier le parcours complet en préproduction, puis ouvrir un pilote.

Une case cochée décrit une étape réalisée, pas un déploiement. Les vérifications
des anciennes PRs ne remplacent pas celles des compositions A, B et C.
Le socle de contrats et d'API de suivi #5702 est déjà dans `main`.

## Suivi et notifications TT-67 - 20 novembre 2026

Ce complément est livré séparément des corrections du lecteur Word
([#5949](https://github.com/incubateur-ademe/territoires-en-transitions/pull/5949)).
Les cases cochées décrivent le code validé localement, pas son déploiement.

- [x] Utiliser la taille commune des loaders et réduire l'espace avant les étapes.
- [x] Retirer les cadres lecture/extraction du compte rendu d'échec.
- [x] Annoncer les emails de succès et d'échec dans le suivi.
- [x] Créer la notification d'échec dans le circuit existant, avec un lien vers
      le compte rendu ; éviter les doublons lors d'un callback répété.
- [x] Préserver l'état échoué si la création de la notification échoue.
- [x] Rendre atomique la mise en échec du job et du plan, y compris après un
      refus de la queue ; notifier après commit pour préserver les reprises.
- [x] Vérifier la largeur de l'historique et les comptes rendus sur desktop et mobile.
- [ ] Vérifier la réception réelle des emails après déploiement.

Validation après revue : 113 tests backend passent en 30 s, avec IA simulée
et sans envoi d'email. Deux scénarios e2e ajoutés dans la suite existante
reproduisent le défaut avant correction, puis vérifient l'atomicité en base et
la reprise pendant une notification en attente. Ils réutilisent l'application
et la base de la suite ; des mocks seuls ne vérifieraient pas l'atomicité.
TypeScript backend et lint ciblé passent.

Validation initiale : 94 tests backend passent en 39 s, avec IA simulée et sans envoi
d'email ; 9 tests frontend de progression passent également. Les scénarios
existants sont étendus pour couvrir la notification, son lien et les callbacks
répétés. Les contrôles TypeScript frontend et backend passent.
Quatre scénarios navigateur passent (DOCX, nouvel essai, échec sans plan et
mobile). Dans le scénario d'historique, la largeur, la pagination et le compte
rendu passent ; la suite vers le plan est bloquée localement par son SVG dans
le serveur webpack de recette, la configuration du dépôt utilise Turbopack.

## PR A — Fondations sans changement utilisateur

**But :** livrer les contrats et refactorings réutilisés par B en conservant
le comportement actuel des utilisateurs, y compris sur les chemins backend
actifs.

**Contenu :**

- Contrats métier, catalogue `electrification-v1`, résolveurs des engagements,
  fiches et URL TeT, préparation sans écriture et éligibilité interne.
- Séparation du coordinateur des jobs et du générateur documentaire, contrat
  commun de résultat/échec et `CompletePlanImportService`. La transaction
  appartient toujours à l'appelant ; finalisation et effets après commit
  conservent leur ordre et leur comportement.
- Politique PCAET interne pour le choix actuel de `withSecteurs`. Les jobs
  PCAET restent publics `generic` ; aucun profil public supplémentaire dans A.
- Enum partagé `GENERIC`/`ELECTRIFICATION`, mêmes valeurs publiques `generic`
  et `annexe-3-electrification`. Électrification reste refusé. Messages d'erreur
  déplacés sans changer leur texte et schéma commun des tokens existants.
- Option de tracking `requireExplicitActivation` et caller du bypass diagnostic
  PCAET déplacés ensemble : son activation reste explicite ; aucun
  nouveau flag ni changement de défaut pour les autres appelants.
- Transaction appelante facultative pour la création des indicateurs et les
  sources, méthode interne de liens additifs. Les appels existants et les
  anciens upserts de liens conservent leurs contrats.

Le frontend, le schéma SQL, les lecteurs documentaires et les calculs restent
identiques à `main`. Des services actifs sont refactorisés ; leurs effets,
formats, erreurs et contrats restent identiques. Les résolveurs Électrification
et les nouvelles méthodes de liaison ne sont pas raccordés à un import public.
Le blocage actuel de création Électrification reste en place.

**Données métier :** 11 axes, 41 sous-axes et deux cibles E07 validées ; les
109 actions, 58 sous-actions et 113 codes d'indicateurs Grist sont intégrés.
Les correspondances TeT des 113 indicateurs restent `pending`, avec une
référence `null`. Le mapping lauréats contient
105 correspondances, dont 28 porteurs de groupements provisoires ; 4 cas
restent en attente.
Les neuf autres cibles restent `pending`, avec une périodicité `annuelle`.
L'unité canonique E09 est `nb`. Ces réponses sont intégrées au catalogue ;
les définitions déployées et les décisions encore ouvertes restent à vérifier.
Une donnée de test ne remplace pas une validation métier. La version v1 est
conservée jusqu'à la qualification initiale ; elle ne suit pas les numéros
des PRs ni la version de Grist.

**Organisation des configurations — 12 novembre 2026 :**

- [x] Regrouper les six configurations métier dans le dossier
      `packages/domain/src/plans/plans/electrification/config/` et les tokens
      d'injection dans le dossier `config/` Électrification du backend.
      Conserver les valeurs et les exports publics du domaine.
      Validation du déplacement : typage domaine/backend et specs, lint et
      132 e2e (engagements, fiches, éligibilité) réussis avec un faux LLM.

**Critères de validation de A élargie :**

- [x] Typage et lint des contrats/services ; données publiées, parents
      explicites, permissions et erreurs de configuration vérifiés.
- [x] Imports générique/PCAET identiques : mêmes formats, plan immédiat,
      secteurs, erreurs, finalisation et reprise des checkpoints historiques.
- [x] Transaction de création et propriétaire inchangés ; un échec de
      finalisation annule les écritures, les effets externes gardent leur ordre.
- [x] Bypass diagnostic PCAET toujours explicite et autres flags inchangés ;
      aucune nouvelle valeur de profil admise par l'API.
- [x] Primitives transactionnelles et liens additifs vérifiés ; anciens
      upserts et appelants sans transaction explicite inchangés.
- [x] Résolveurs Électrification non raccordés ; frontend, SQL, lecteurs et
      calculs identiques à `main`.
- [x] Checks de la PR sur son commit `5938e7d5fe`, indépendamment de B.
- [ ] Checks CI des nouveaux commits intégrant la relecture des specs du 11 novembre.

**Vérification de A élargie — 10 novembre 2026.** Le build Nx du domaine
et le build Nest du backend passent, ainsi que le typage des specs backend et
le lint des fichiers TypeScript modifiés ou créés. Les 47 tests unitaires du
service de génération, du worker, de création d'indicateurs et des sources
passent, ainsi que 221 e2e répartis sur dix suites : parcours complet
(16, dont deux nouveaux cas de rollback lors de la finalisation du plan/job),
admission (9), suivi (16), liens d'indicateurs (14), création d'indicateurs (14),
sources (4), fiches (54), engagements (43), URL (33) et éligibilité (18).

La suite PCAET supplémentaire de transmission pour avis compte trois succès
et onze échecs : huit définitions d'indicateurs nécessaires manquent dans le
dump local. Le test modifié du bypass diagnostic passe et vérifie l'activation
explicite. Ce résultat local ne vaut pas validation globale du parcours PCAET.
La CI du commit `5938e7d5fe` est verte, dont les tests backend et navigateur
sur la base CI complète. La comparaison avec `main` confirme l'absence de changement
du frontend, du SQL, des lecteurs de documents et des calculs d'indicateurs.
Aucun modèle externe réel n'a été appelé. Les 187 e2e du premier découpage
restent une preuve historique distincte dans l'ADR.

**Vérification des périodes, unités et aides — 11 novembre 2026.** A seule passe ses
105 e2e de résolution (45 engagements, 60 fiches), les builds domaine/backend,
le typage des specs et le lint ciblé. Frontend, SQL, lecteurs et calculs restent
identiques à `main`. La CI des nouveaux commits reste à vérifier.

**Vérification de la liste lauréats — 11 novembre 2026.** Les 21 e2e
d'éligibilité passent après intégration de la liste et de l'absence d'expiration,
sur une nouvelle copie isolée du dump. Builds domaine/backend, typage des specs,
lint ciblé et liens locaux passent. Les suites précédentes ne sont pas relancées
pour cet ajustement ; les IDs de préproduction restent à vérifier.

**Vérification du catalogue d'actions — 11 novembre 2026.** Les données livrées
ont été comparées aux six tables Grist. Les 111 e2e de A passent (66 fiches,
45 engagements), avec les actions réelles et les correspondances incomplètes.
Builds domaine/backend, typage des specs, lint ciblé et liens locaux passent.
Les tests utilisent une base isolée sans snapshots de scores et un modèle
simulé ; l'admission publique était encore fermée à ce stade.
Après rebase, les 148 e2e de fiches/extraction de B, son build backend et le
typage des specs passent également. La recette navigateur reste à effectuer.

**Déploiement :** A peut être livrée seule lorsque ces critères passent.
Aucun nouveau profil n'est ouvert, aucune migration ni nouvelle configuration
PostHog n'est requise. Un retour au code précédent conserve les contrats des
jobs et les données produites par les parcours existants.

**Revue du socle - 16 novembre 2026 :**

- [x] Renvoyer un échec localisé pour les exceptions de recherche d'indicateur,
      en distinguant refus d'accès et erreur technique.
- [x] Sérialiser les ajouts de liens d'axes avec la modification d'une fiche et
      les autres liaisons ; éviter la conversion concurrente de verrous de lecture.
- [x] Corriger les renvois embarqués : `4.2.1` vers `4.1.3` (usages du gaz),
      `4.3.1` vers `4.1.2` (réinvestissements).
- [x] Expliciter le traitement, le suivi et la reprise des jobs PCAET lors
      d'un rollback, indépendamment du flag Électrification.
- [ ] Faire corriger les mêmes renvois dans Grist avant publication par #5815.
      Aucun remplacement automatique de texte n'est ajouté au lecteur Grist.

Validation locale : 103 e2e existants passent en 16 s sur une copie isolée de la
base, avec LLM simulé. Les quatre cas ajoutés échouent sur l'ancien code.
Build domaine, typages backend/specs et lint ciblé vérifiés. Fusionner A, puis
rebaser B et C dans cet ordre, avec une CI verte sur chaque commit final.

## PR B — Import complet

**But :** reprendre les changements fonctionnels et raccorder les fondations
de A, puis qualifier le fonctionnement intégré. Les refactorings actifs qui
préservent le comportement actuel sont déjà dans A.

| Ensemble              | Contenu à revoir et vérifier                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Profils et PCAET      | Profil public PCAET distinct utilisant le moteur multiformat commun ; reprise des anciens jobs PCAET `generic` avec leurs options et checkpoints inchangés.                                      |
| Suivi et navigation   | Historique, accès persistant au job et aux erreurs, liens depuis le plan, absence de `planId` avant succès pour Électrification. Le générique/PCAET garde son plan immédiat.                     |
| Lecture et extraction | Conservation des liens/localisations, parser des DOCX officiels V1 et V4, assistance IA limitée aux valeurs numériques non comprises, checkpoints compatibles.                                   |
| Persistance commune   | Structure explicite, raccordement des primitives de A, complétion sans écrasement, isolation des calculs et effets externes après commit.                                                        |
| Schéma et provenance  | Migration additive sur `axe` et `fiche_action`, références catalogue et parent exact à l'import, engagements sélectionnés et métadonnée de source propre au plan. Aucune nouvelle entité métier. |
| Jobs et admission     | Résolveurs de A raccordés, transaction finale, compte rendu, concurrence, reprise, contrôles de droits, d'éligibilité et de configuration.                                                       |
| App et création       | Profils, capacités serveur, cibles séparées des objectifs locaux, flag de création pour tous les parcours Électrification.                                                                       |

Le regroupement ne réduit pas la migration à un détail de raccordement :
revoir explicitement ses contraintes, ses droits et son rollback avec les
services qui la consomment. Les champs durables ne sont pas déplacés dans le
JSON des jobs et ne sont pas abandonnés. Les décisions détaillées restent
celles de l'ADR, sections 3 et 4.

Une migration de données fournit aussi le type "Plan Électrification" sur
une base neuve. Elle conserve son ID s'il existe déjà et ne supprime pas ce
type au rollback. Les tests utilisent cette donnée livrée par la migration.

Les fichiers de B qui ne sont pas livrés dans A sont consultables sur la
[branche d'implémentation](https://github.com/incubateur-ademe/territoires-en-transitions/tree/feat/electrification-plan-import).

**Organisation des configurations — 12 novembre 2026 :**

- [x] Regrouper les constantes du canevas dans le dossier `config/`
      Électrification du backend et les paramètres du formulaire dans celui
      du frontend. Reprendre les emplacements du domaine livrés dans A.
      Validation du déplacement : typage domaine/backend/API/frontend et specs,
      lint et 168 e2e (extraction/résolution, parcours complet) réussis avec un
      faux LLM. Les sources ne diffèrent que par leurs chemins d'import.

**Critères de validation de B reconstruite :**

- [ ] Historique, navigation, création, édition et duplication vérifiés dans
      les e2e navigateur existants, avec permissions et erreurs réseau.
- [x] Nouveau profil PCAET et moteur multiformat commun vérifiés ; reprise
      des anciens jobs `generic` sans changement de profil ni ré-extraction.
- [x] Non-régression des imports générique, PCAET et Excel et des lectures,
      valeurs, calculs, créations et duplications de plans ordinaires.
- [x] Parser et assistance sur DOCX synthétiques avec faux LLM : références
      bloquantes, erreurs localisées, preuves contrôlées et aucun appel lorsque
      le parser suffit.
- [x] Full flow avec base locale et faux LLM : aucun plan Électrification
      avant validation, rollback total, liens seuls pour les URL, conservation
      des valeurs et absence de doublon après reprise ou concurrence.
- [x] Contraintes et usages de la migration vérifiés sur la base locale :
      droits, références durables, sélection initiale, parent catalogue exact,
      duplication sans provenance et métadonnées distinctes entre plans.
- [x] Compatibilité des contrats et checkpoints de chaque profil ; aucune
      ré-extraction ni réattribution de version automatique.
- [x] Flag fermé côté backend : nouveaux parcours Électrification bloqués,
      plans existants accessibles/modifiables, imports admis capables de terminer.
- [x] Admission avec un catalogue partiellement validé : les références non
      utilisées ne bloquent pas ; une référence utilisée incomplète, y compris
      un complément automatique, échoue avant création. Un catalogue incohérent
      reste refusé dès l'admission.
- [ ] Checks de la PR sur son commit final et recette de la version intégrée.

**Exception de quota pour la recette et le support — dans B :**

- [x] Vérifier dans les e2e existants qu'un super-admin actif peut dépasser
      le quota journalier, sans suppression de l'historique. Les profils
      générique, PCAET et Électrification partagent cette règle d'admission.
- [x] Vérifier le maintien du quota pour un éditeur et pour le support sans
      mode super-admin actif, y compris après des imports échoués, ainsi que
      des limites de concurrence globale et par collectivité.
- [x] Reporter la correction dans #5815.
- [x] Redéployer en préproduction et reprendre la recette TT-67 sur la
      démo 5460 en mode super-admin.
      Chaque import réel est lancé par un humain.

Validation locale du 12 novembre : 29 e2e HTTP d'admission, 33 tests du service
et 13 tests de permissions réussis. Queue et LLM simulés ; typage
domaine/backend/specs et lint ciblé réussis. Sur la préproduction au commit
`f9e07058a`, le lancement humain en mode super-admin a créé le job
`a9b0a5d6-eb8e-49f0-bdc8-882d0856e0c9` malgré le quota atteint. Le document
original TT-67 est refusé avec `MISSING_INDICATEUR_YEAR`, une localisation
par action/indicateur/champ et un seul message de correction, sans plan associé.
L'historique, les champs conservés après "Réessayer" et rechargement, le
remplacement du fichier et le formulaire vierge de "Nouvel import" sont
également vérifiés dans le navigateur. Les autres cas de recette restent ouverts.

**Ajustements après la recette produit du 11 novembre :**

- [x] Vérifier le texte d'upload "Annexe 3 de la convention signée sur Word",
      sans modifier les contrôles DOCX/taille, et l'usage d'"action" dans
      l'interface et les étapes de progression de l'import.
- [x] Vérifier qu'une relance après correction conserve titre, type et options,
      permet de remplacer le fichier et crée un nouvel import ; une reprise
      du même job conserve sa source et ses checkpoints.
- [x] Vérifier l'affichage unique des erreurs, leurs localisations métier
      (action, engagement, indicateur, sous-action) et une correction concrète,
      notamment pour un sous-axe inconnu ou une année de référence manquante.
- [x] Vérifier qu'une configuration manquante est à traiter par l'équipe,
      sans demander à la collectivité de modifier un document valide.
- [x] Vérifier l'omission d'une aide sans URL avec un avertissement, sans
      blocage de l'action ; une URL renseignée mais invalide reste bloquante.

Les quatre premiers points viennent de [TT-67][retours-tt67] ; le dernier
applique la [réponse de Clément du 11 novembre à 11:19 UTC][decision-aides].
Afficher toutes les erreurs du document en une fois reste une piste produit,
sans engagement de validation exhaustive dans ce lot. Les questions E08,
recharge ≥150 kW, unités et correspondances TeT restent ouvertes. Le suivi
annuel des deux recensements est retenu le 12 novembre et intégré dans la
configuration ; il ne valide pas leurs correspondances TeT.

**Retours complémentaires TT-67 du 12 novembre — PR B :**

- [x] Vérifier les nouveaux libellés de l'objectif et de son infobulle sur la
      page indicateur après un nouvel import.
- [x] Vérifier les cartes compactes sans blocs objectifs/cibles et la
      conservation des valeurs locales et conventionnelles.
- [x] Vérifier l'annonce de l'absence d'import des budgets et financements.
- [x] Vérifier qu'un import Électrification termine au statut actif sans
      auteur/date de validation humaine ; générique/PCAET restent à vérifier.
- [x] Vérifier la liste stable lecture/extraction/création, les coches et le
      loader pendant l'attente et le traitement, y compris après rechargement.
- [x] Masquer les étapes après échec en conservant compte rendu et actions de
      relance/reprise ; réafficher la progression pendant une reprise.
      Périmètre retenu pour le [retour de Clément à 17:28][retour-etapes-tt67],
      formulé dans le fil sur l'écran d'erreur.
- [x] Vérifier les titres "Erreur"/"Avertissement" et le cas d'une action
      résolue par code avec une aide sans URL, sans perdre ses sous-actions
      ni ses autres documents.
- [x] Clarifier les erreurs de configuration signalées par Ugo : contacter
      le support TeT, puis relancer l'import avec le même document une fois
      le catalogue corrigé. Ne pas suggérer qu'une prise en charge automatique
      est déjà en cours ; conserver les corrections du Word pour ses erreurs.
- [x] Retenir le suivi annuel proposé par Émeline et [confirmé par Clément
      à 17:28][decision-annuelle-tt67]. Le défaut annuel existant est conservé,
      sans changement de configuration. Conserver les validations `pending`
      tant que les correspondances et définitions concernées ne sont pas confirmées.
- [ ] Rejouer en préproduction le nouveau Word de Clément avec les codes.
      L'absence d'URL de ChargeFrance reste une donnée source à compléter,
      sans bloquer son action ni inventer de lien.
- [ ] Vérifier dans la cible la publication des définitions d'engagement avec
      leur périodicité annuelle ; l'accord produit ne prouve pas que
      le Sheets ou la base déployée ont été mis à jour.

[retour-etapes-tt67]: https://app.notion.com/p/4156523d57d780a9bf20ec12b9bae893?d=4156523d57d78155988c001ccc7ff90f
[decision-annuelle-tt67]: https://app.notion.com/p/4156523d57d780a9bf20ec12b9bae893?d=4156523d57d781408015001cc3cbcce5

**Validation du 13 novembre :** 3 scénarios Playwright existants réussis
(Électrification, échec générique après rechargement, reprise), 4 tests du
composant existant, lint ciblé et liens locaux vérifiés. Les appels d'import
sont interceptés et le backend de test utilise un faux LLM. La publication
des définitions annuelles et la recette en préproduction restent à vérifier.

- [x] Autoriser la recette sur une collectivité non lauréate en mode super-admin
      actif, avec la même règle pour les capacités, l'admission et la création.
      Conserver le flag, les validations et les refus pour les sessions ordinaires
      ou limitées ; ne pas modifier la liste des lauréats. Vérifié par le parcours
      e2e complet avec faux LLM et les scénarios d'éligibilité existants :
      47 tests réussis sur B. Invalider les requêtes du frontend lors du
      changement de mode pour recalculer les capacités du formulaire : un
      scénario Playwright vérifiait leur rechargement et le retrait du formulaire
      sans reload manuel. Typages backend/API/frontend/specs et lint vérifiés.

- [x] Ajustement du 17 novembre : garder le formulaire et tous ses types
      accessibles depuis la création et l'historique. En cas d'indisponibilité,
      afficher le message et désactiver le lancement, y compris après retrait
      du mode super-admin. Conserver les contrôles backend ; adapter les
      scénarios Playwright existants (capacités absentes/désactivées,
      retrait du mode super-admin et suivi après fermeture).

- [x] Réserver les nouveaux imports aux types PCAET et Électrification,
      y compris en super-admin. Appliquer le refus côté serveur et les
      capacités dans le formulaire, avec un message pour les autres types.
      Conserver le suivi et la reprise des imports génériques déjà admis.
- [x] Centraliser la liste des profils autorisés, les flags et les droits
      côté serveur, pour les capacités comme pour le lancement. Réutiliser
      cette décision dans le formulaire et le parcours PCAET ; proposer
      l'import accompagné par mail/chat si l'import IA n'est pas disponible.
- [x] Construire les messages à partir des profils autorisés côté API et des
      profils disponibles dans le formulaire, avec des libellés partagés.
- [x] Regrouper les règles PCAET dans son validateur (type, disponibilité et
      options d'admission). Garder les permissions, la liste autorisée et le
      routage dans le validateur commun.
- [x] Faire implémenter `ImportProfileAdapter` aux adapters PCAET et
      Électrification. Injecter leur registre dans le coordinateur ; déléguer
      disponibilité, admission, format source et reprise sans branchement par
      profil. Les contrôles de flags suivent la règle unifiée ci-dessous.
- [x] Appliquer le flag global d'import à tous les profils et ajouter le flag
      de création pour Électrification. Unifier le contournement super-admin
      actif via les autorisations existantes, sans ouvrir les profils exclus ni
      lever les contrôles métier ; conserver la reprise après fermeture.
- [ ] Valider les scénarios HTTP et navigateur de cette restriction, puis
      déployer le backend et le frontend. Les flags existants restent inchangés.

- [x] Étendre l'exception super-admin à l'absence de liste publiée, sans
      contourner une publication invalide ou une panne de stockage. Tracer le
      rôle dans la décision d'admission, sans source ni version fictive.
- [ ] Vérifier cette extension dans les e2e d'éligibilité et le parcours complet
      existants avec faux LLM, puis la déployer pour débloquer la recette sans liste.

**Correction CI du 13 novembre :** les deux assertions de finalisation
générique utilisent désormais le contrat `{ planId, requiresVerification }`,
avec vérification humaine requise. Les 35 tests existants du service et le
lint ciblé passent. L'échec du job navigateur précédent venait de
`actions/setup-node` avant lancement des tests ; vérifier le nouveau run CI.

Vérification ciblée des précisions Ugo/Émeline : 194 e2e existants de résolution
réussis, typage backend, lint ciblé et liens locaux vérifiés. Aucun appel IA
réel ni publication de données ; recette des messages en préproduction restante.

Les plans de recette déjà créés peuvent être recréés ; aucun rattrapage ni
changement de schéma, conformément au choix du 12 novembre.
Le suivi annuel des deux recensements est déjà intégré ; les correspondances
Grist/TeT encore inconnues restent une dépendance métier.

**Validation des retours du 12 novembre :** 200 e2e backend réussis (149
résolution/extraction, 20 parcours Électrification et 31 génériques/PCAET),
16 tests frontend existants et 5 scénarios Playwright. Typages domaine,
backend/API/frontend et specs backend, build Nest, lint et liens locaux
vérifiés. Les lancements navigateur sont interceptés, le backend emploie un
faux LLM ; aucun appel IA payant. La recette du document réel reste ouverte.

**Validation locale de ces ajustements — 11 novembre 2026.** 199 e2e backend
réussis (149 extraction/résolution, 19 parcours complets, 31 suivi/historique),
16 tests frontend existants et cinq scénarios Playwright : DOCX/libellé,
relance après rechargement avec fichier remplacé et options conservées,
relance depuis l'historique et nouvel import vierge, import PCAET depuis les
documents, fermeture/réouverture de la modale PCAET. Une nouvelle erreur
technique reste affichée même si un ancien rapport existe. IA simulée et
requêtes d'import navigateur interceptées ; aucun appel payant. Build backend,
typage domaine/backend/specs/app et lint ciblé réussis. Le typage global e2e
reste bloqué par deux erreurs `TS2883` dans les fixtures de mobilisation
existantes, hors fichiers modifiés. Ces contrôles locaux sous Node 26 ne
remplacent pas la CI sur la version supportée ni la recette préproduction.

L'harmonisation des messages exposés par le pipeline générique vers "actions"
est également vérifiée : 98 tests existants passent, sans nouveau fichier de
tests ni modification des titres importés.

**Vérification de l'admission ciblée — 11 novembre 2026.** 187 e2e passent
(148 fiches/extraction, 14 parcours complets, 25 admission HTTP). Le catalogue
livré permet E03/E12 et `1.4.1` ; une cible ou un complément indicateur utilisé
encore en attente bloque sans écriture métier. Les tests HTTP utilisent le
stockage simulé et des JWT signés localement, avec les guards et quotas réels.
Build backend et dépendances, typage des specs, lint/formatage ciblés et liens
locaux passent. La recette de préproduction et l'ouverture du flag restent à faire.

**Vérification de B reconstruite — 10 novembre 2026.** 404 tests backend
passent sur 14 suites (386 e2e et 18 tests du lecteur documentaire), dont
les nouveaux profils/checkpoints PCAET et les deux rollbacks de finalisation.
Les deux assertions de reprise corrigées comptaient deux fois le même appel
de classification ; les 31 tests de leur suite ont été rejoués avec succès.
S'ajoutent 73 tests unitaires existants de génération/worker/admission et
18 tests frontend sur quatre suites. Builds domaine/backend/API, typages
backend/app/specs/Storybook/e2e et lint ciblé passent. La migration a passé
son deploy et son verify sur la base locale.

La suite navigateur d'import compte 15 succès et un échec intermittent :
après fermeture du compte rendu PCAET, la modale a réaffiché le résultat
terminé au lieu du formulaire. Le même scénario a ensuite passé cinq relances
tracées sans modification. Le nouveau cas de chargement retardé du type PCAET
passe. La cause de l'échec intermittent reste à établir ; aucune attente
artificielle ni correction spéculative n'a été ajoutée.

Le deploy, le verify et le revert SQL passent. Les colonnes temporaires de
test ont été retirées, les 21 jobs running initiaux conservés et les services
locaux remis à l'arrêt. La CI finale de B et la recette intégrée en préproduction
restent requises. Les 396/18 tests du premier découpage sont des preuves historiques
distinctes dans l'ADR. Aucun modèle externe réel n'a été appelé.

Ces tests vérifient le code avec des fixtures. Ils ne démontrent pas la fidélité
du modèle réel ni la couverture de documents réellement remplis, encore
indisponibles lors de la conception. Privilégier les e2e existants ; aucun
nouveau fichier de test unitaire n'est requis pour ce regroupement.

**Vérification des ajustements du 11 novembre 2026.** Les 245 e2e ciblés
(engagements, fiches/extraction, agrégat, persistance, parcours complet) et les
16 tests unitaires existants de l'agrégat passent sur B. Builds domaine/backend,
typage des specs et lint ciblé passent. Les tests utilisent une copie isolée
du dump, avec upload Storage et modèle IA simulés. Les vérifications plus
larges ci-dessus datent du 10 novembre ; la recette navigateur n'a pas été rejouée.

**Ordre de déploiement de B :** déployer tous les workers capables de lire le
profil `pcaet` avant l'API et le frontend qui le produisent. Si API et workers
partagent un déploiement, suspendre les nouveaux enfilements pendant leur
remplacement. Les workers de A ne reconnaissent pas ce nouveau profil.
Le flag Électrification ne protège pas cette évolution PCAET. Un retour vers A
nécessite d'arrêter les nouvelles admissions et de laisser terminer les jobs
`pcaet` déjà admis avec les workers de B ; ne pas les réétiqueter `generic`.

**Rebase du 16 novembre 2026 :** A est fusionnée après CI verte. B conserve
les corrections du résolveur et des liens, les migrations récentes de `main`
et la protection des plans rattachés à un PCAET. Les fiches existantes sont
verrouillées par identifiant croissant lors de la création de l'agrégat.
Un cas ajouté à l'e2e existant reproduit un deadlock sans ce tri lorsque deux
imports relient les mêmes fiches dans un ordre inverse.
Validation locale : 225 e2e réussis en 105 s, puis le seul cas SQL échoué
rejoué avec succès après restauration des droits manquants de la copie locale.
Le nouveau cas de concurrence passe en 1,8 s. Build domaine, typages
backend/API/frontend/specs, lint ciblé et liens locaux vérifiés, avec LLM simulé.

### Mesure d'usage des imports dans B

La [PR B][pr-import] complète les événements PostHog existants pour les trois
profils et la navigation qu'elle introduit. Ce suivi reste indépendant de la
publication des données de #5815 et ne modifie pas le parcours d'import.
Le contrat des événements et leur interprétation figurent dans
[l'ADR](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#7-mesurer-lusage-des-imports-dans-posthog).

- [x] Partager le profil, les identifiants, la tentative et les versions sur
      les événements serveur ; qualifier les refus par profil demandé.
- [x] Suivre les clics vers l'historique, le détail et le plan, et rattacher
      les clics de reprise/nouvel essai au job concerné.
- [x] Ajouter l'environnement aux captures frontend/backend pour distinguer
      production, préproduction, staging et tests locaux.
- [x] Vérifier les parcours générique/PCAET/Électrification, les échecs et
      reprises avec les e2e existants et un faux LLM, sans capture PostHog réelle
      pour les nouvelles assertions.
- [ ] Après déploiement, vérifier la réception en préproduction des événements
      serveur et des clics, leur profil, leur groupe collectivité et leur environnement.
- [ ] Configurer les vues produit dans PostHog : adoption par profil/collectivité,
      résultats par job/tentative, refus, reprises et accès aux comptes rendus.
      Filtrer la production explicitement ; ne pas compter une reprise comme un
      nouvel import ni un clic comme une consultation effective.

## PR C — Publication des données sans déploiement

**Rebase du 16 novembre 2026 :** C est rebasée sur `main` après fusion de A
et B, chacune avec une CI verte. Les tests de résolution conservent les
exceptions localisées et le cas de concurrence entre imports. Le catalogue
embarqué corrigé dans A reste supprimé : Grist devient la source des descriptions,
et ses deux renvois inversés doivent être corrigés avant publication.
Les cinq tests de régression passent sur C en 12 s avec un faux LLM : exceptions
localisées, ajout/modification concurrents et imports avec ordre de fiches inversé.
Build domaine, typages backend/API/frontend/specs, lint ciblé et liens locaux
vérifiés. La CI complète du commit rebasé reste requise avant fusion.

**Corrections de revue du 16 novembre 2026 :**

- [x] Garder les versions immuables dans Storage et rendre leur activation
      transactionnelle dans `electrification_data_selection`, avec une révision UUID
      pour détecter aussi une restauration concurrente A → B → A. Migration intégrée
      à C, avec reprise des sélections publiées et procédure de rollback compatible.
- [x] Refuser une synchronisation préparée depuis un catalogue remplacé entre-temps,
      pour préserver les derniers compléments TeT. Appliquer la même protection
      à une liste de lauréats publiée pendant sa préparation Grist.
- [x] Conserver le document source si le catalogue devient temporairement illisible
      entre l'autorisation et l'extraction, avant le checkpoint.
- [x] Isoler les suites qui remplacent les références globales et limiter le cleanup
      du scénario d'engagement à sa propre référence. Inclure explicitement
      le projet `global-catalogues` dans la sélection CI.
- [x] Découpler la clé Grist du document des lauréats dans les deux déploiements Koyeb.
- [x] Mettre à jour le CLI de CI pour bénéficier du contrôle d'immuabilité de Storage,
      reconstruire le cache de base lors d'un changement de runtime et conserver le
      contrat JWT actuel. Mutualiser le cleanup des métadonnées Storage synthétiques
      et retirer du modèle Drizzle la colonne interne `level` supprimée par Storage.
- [x] Corriger le guide : publier le fichier effectivement relu, tester la démo
      en super-admin sans variante de liste, conserver la trace de la liste partielle.
- [x] Vérifier localement 59 scénarios de publication, 25 parcours
      Électrification et les trois scénarios de publication des références (82 s
      pour la sélection incluant les résolveurs). Le test de panne du catalogue
      utilise un faux LLM. Cycle SQL deploy/revert/redeploy, reprise des sélections
      existantes et permissions vérifiés ; 12 scénarios shell de déploiement passent.
      Critère de fusion : obtenir une CI verte du commit final. Les parcours REST génériques
      restent à confirmer dans la CI complète : le Storage local fonctionne mais
      cette recette locale ne dispose pas du service Auth utilisé par ces requêtes.

**Base :** `main`, après fusion de A et B →
`feat/electrification-data-publication`.

C remplace les constantes runtime du catalogue et des lauréats par des données
publiées. Les contrats et règles restent en code. Grist fournit les contenus ;
les références d’indicateurs sont publiées depuis Sheets dans une table générique,
avec la migration `indicateur/references-externes`. Les 12 engagements viennent
des colonnes existantes des axes Grist ; leurs cibles utilisent aussi les
références publiées. Réutiliser le stockage Supabase, l'authentification
tRPC et les validations existantes. A et B conservent leurs périmètres ; B reste déployable
avec ses données embarquées sans attendre C.

- [x] Regrouper les correspondances TeT initiales et les paramètres Grist/stockage
      dans le dossier `config/` Électrification du backend. Reprendre les
      déplacements de A et B ; préserver les identités Grist, les versions
      publiées, les clés de stockage et les imports publics du domaine.
      Validation du regroupement le 12 novembre : 343 e2e réussis (36 publication,
      307 import/éligibilité), typage domaine/backend/API/frontend et specs,
      build Nest, CLI compilée (`--help`), lint et 52 liens/ancres locaux vérifiés.
      Aucun appel IA réel ni publication de données dans un environnement distant.
- [x] Retirer les copies JSON du catalogue et des lauréats du dépôt, ainsi que
      leur configuration de build. Utiliser des fixtures synthétiques et conserver
      les versions immuables dans le stockage privé pour les reprises.
      Validation du 12 novembre : 343 e2e réussis (36 publication, 307 résolution,
      admission, persistance, parcours complet, historique et éligibilité), build,
      typages backend/specs et lint ciblé. Sources et IA simulées, stockage local.
- [x] Vérifier les endpoints admin d'export, vérification et publication,
      avec contrôle `SUPER_ADMIN` en base et refus des accès non autorisés.
- [x] Préparer le catalogue depuis le Grist ADEME sans activation ; préserver
      les identités des sous-actions. Résoudre les indicateurs
      depuis les références externes publiées dans la cible.
- [x] Limiter l'entrée de l'adaptateur aux données utilisées : Grist, références
      publiées et actions précédentes éventuelles. Vérifier la première
      publication et la conservation des compléments TeT lors d'une mise à jour.
      Validation ciblée le 12 novembre : 37 e2e de publication/synchronisation,
      typages backend/specs et lint ciblé réussis ; 45 liens/ancres des ADR et
      du plan vérifiés. Sources simulées, base et stockage locaux uniquement.
- [x] Lire les colonnes existantes de l'annuaire Grist et résoudre les communes
      par code INSEE et les EPCI par SIREN, sans mapping métier codé en dur,
      modification de Grist ou repli sur les anciens porteurs. Compter les
      exclusions ; partager l'accès HTTP et la résolution des libellés de colonnes.
- [x] Livrer le workflow GitHub manuel uniquement (`workflow_dispatch`), avec
      choix staging/préprod/prod, jeu et vérification ou publication uniquement.
      Aucun cron ni déclenchement au déploiement.
- [x] Calculer la version depuis le contenu validé, mappings TeT compris ; dater
      automatiquement la première publication des lauréats. Conserver version,
      date et audit si le contenu actif est inchangé, y compris après un retry.
      Vérifier les reprises concurrentes et réactivations d'un ancien contenu.
- [x] Partager préparation, validation et stockage avec l'administration
      existante ; exécuter un module de maintenance sans worker ni IA.
- [x] Retirer le connecteur Sheets des lauréats et ses boutons ; conserver l'API/CLI admin
      pour inspection, corrections TeT, première publication et restauration.
- [x] Vérifier le moteur du workflow avec sources simulées, base et stockage
      locaux : vérification sans écriture, publication, rerun, conflits,
      première publication, version active corrompue et erreurs de source.
      Les 36 e2e passent après automatisation des métadonnées le 12 novembre.
      Contrôler aussi le YAML et la CLI compilée ; la recette GitHub réelle reste ouverte.
- [x] Comparer les trois extractions partagées par Nicolas le 12 novembre aux
      105 correspondances et 4 exclusions : 76 identifiants publics concordants,
      un écart commune/agglomération pour Saint-Quentin et 32 groupements
      rapprochés par leurs libellés, sans porteur TeT désigné ; voir
      l'[ADR 0024](../adr/0024-publier-donnees-electrification-sans-deploiement.md#annuaire-des-lauréats--12-novembre-2026).
- [ ] Pour couvrir 100 % des 109 territoires : faire désigner les porteurs des
      32 groupements dans la source métier avec un identifiant public exploitable,
      puis adapter le lecteur au contrat validé. D'ici là, ces groupements sont
      exclus ; les 28 anciens porteurs provisoires ne sont pas repris.
- [ ] Confirmer le choix de la CA du Saint-Quentinois désignée dans Grist et
      vérifier les correspondances uniques dans chaque base cible. Les exports
      contiennent 77 identifiants publics, sans garantie de 77 correspondances
      dans tous les environnements.
- [ ] Configurer les accès Grist et secrets DB/Storage propres à chaque
      environnement GitHub, puis qualifier un lancement manuel en préprod.
      Aucun changement du fichier Sheets des indicateurs.
- [x] Qualifier la publication administrative du catalogue en préprod le
      13 novembre : migrations appliquées, 1 004 définitions publiées sans
      recalcul, préparation Grist valide et relecture du catalogue publié
      identique. Les trois rapprochements d'indicateurs restent à confirmer
      et les 11 cibles sont en attente ; voir les preuves dans l'ADR 0024.
- [x] Configurer la variable du document des lauréats dans GitHub `preprod`.
- [x] Raccorder la préparation administrative au déploiement Koyeb normal et de
      test : secret Grist existant et identifiant du document issu de la variable
      GitHub commune au workflow de synchronisation. Sans document configuré,
      retirer seulement son identifiant et conserver la clé du catalogue privé.
      Validation locale : 24 scénarios shell avec CLI Koyeb simulée, autres
      arguments conservés, lint et formatage des workflows.
- [ ] Qualifier ce déploiement et la lecture authentifiée des lauréats en préprod.
      Le workflow manuel reste dans C ; vérifier ses secrets, exécuter `verify`
      après sa livraison. Si les exclusions doivent être revues, préparer puis
      publier le même fichier administratif. Le 13 novembre, la publication
      partielle de deux communes a remplacé les 106 entrées, démo comprise.
      La démo non lauréate reste testable en mode super-admin. Vérifier la
      version active sur la cible avant une nouvelle recette.
- [x] Vérifier structure, doublons, rattachements, définitions d'indicateurs
      validées et IDs de collectivités ; les références `pending` restent explicites.
- [x] Vérifier l'immuabilité, la réactivation d'une version antérieure et
      l'absence de changement actif après un échec d'enregistrement.
- [x] Vérifier la correction de concurrence révélée par la CI du 12 novembre :
      une seule écriture de version pour deux publications concurrentes de
      contenus différents, pour le catalogue et les lauréats ; l'autre appel
      reçoit un conflit et la version active correspond au contenu accepté.
- [x] Vérifier qu'un job admis avant publication continue et reprend avec
      son catalogue d'origine ; l'éligibilité utilise la liste courante.
      Utiliser une correction de catalogue nécessite un nouvel import.
- [x] Vérifier l'indisponibilité Électrification sans données publiées et
      l'indépendance des parcours générique/PCAET.
- [x] Publier et réexporter les deux jeux initiaux en préproduction : catalogue
      `electrification-v1`, lauréats `2026-09-30-revision-2026-11-11-demo`.
- [ ] Publier les deux jeux initiaux en production avant
      d'admettre des imports ; conserver les versions nécessaires aux reprises.

**Validation du 13 novembre — source des lauréats :** 55 e2e de publication et
synchronisation réussis sur la base et le stockage locaux, Grist simulé. Les
contrats des colonnes, la résolution par identifiant public, les exclusions,
les erreurs et la non-conservation des anciens porteurs sont vérifiés. L'accès
API privé et le lancement GitHub réel restent ouverts. Après rebase de B,
les 104 e2e (publication, éligibilité et import complet) passent, avec typages
backend/specs, lint ciblé et 55 liens/ancres locaux vérifiés.

La [procédure d'administration](../development/publish-electrification-data.md)
décrit le workflow manuel Grist et la CLI administrative de reprise. Les deux
sources sont lues uniquement lors d'une demande explicite ; aucun changement
Grist ne déclenche de publication et aucun import ne dépend de son accès réseau.
Les vérifications des constantes et la recette de B ne
constituent pas une preuve de ce nouveau mécanisme.

Le 12 novembre, 25 e2e de publication et l'e2e existant du catalogue indicateurs
passent après ajout des sources, avec base/stockage locaux et sources simulées.
La lecture seule du Grist réel reproduit le catalogue initial. La CLI et les
boutons étaient vérifiés avec des API simulées avant le choix de Grist pour les
lauréats et du workflow manuel. Ces preuves historiques ne valident pas le
nouveau parcours. Détail dans
l'[ADR 0024](../adr/0024-publier-donnees-electrification-sans-deploiement.md#vérification-des-sources--12-novembre-2026).

**Rebase sur les retours de recette du 12 novembre.** Les corrections de B
sont reprises dans C, sans modification de la synchronisation Grist. Après
résolution des imports et du tableau de dépendances : 92 e2e réussis (36
publication, 23 parcours Électrification et 33 admission HTTP), typages
domaine/backend/API/frontend et specs backend, lint et 52 liens/ancres locaux
vérifiés. Le frontend et ses tests navigateur sont identiques à B. Aucune
publication distante ni migration de rattrapage des anciens plans de recette.

**Qualification Grist/workflow — 12 novembre.** Les 33 e2e de publication
passent avec sources simulées, base et stockage locaux. Le module interne du
workflow est exécuté dans ces tests, sans worker ni LLM réel. Build backend,
typage backend/specs, lint, formatage, YAML/Bash du workflow et arguments de
la CLI compilée sont vérifiés. Le workflow n'a pas été lancé sur GitHub et
aucune source ni version distante n'a été modifiée.

La première publication préproduction du 11 novembre est décrite dans
l'[ADR 0024](../adr/0024-publier-donnees-electrification-sans-deploiement.md#première-publication-en-préproduction--11-novembre-2026).
Les exports actifs sont conformes aux fichiers publiés. La recette TT-67,
initialement arrêtée au quota, a repris avec l'exception super-admin : le
cas de l'année manquante est vérifié ci-dessus. Après le reset quotidien,
contrôler et republier les données si les métadonnées de publication ont disparu.

**Correction de concurrence — 12 novembre 2026.** 73 tests ciblés d'admission
et de publication, puis 212 e2e de résolution, parcours complet, historique et
publication passent localement. Faux LLM, stockage et base locaux ; build
TypeScript domaine/backend, typage des specs et lint ciblé réussis. La CI et
le déploiement de ce verrou restent à vérifier sur le nouveau commit.

**Qualification locale du mécanisme — 11 novembre 2026.** 449 tests ciblés
réussis avant la séparation de C en PR dédiée : 10 nouveaux e2e de publication sur le stockage et la base locaux,
373 tests de parcours/résolution/reprise et 66 tests existants d'admission et
de traitement. Les appels IA sont simulés. Build backend, typage du domaine,
du backend et des specs, lint et formatage ciblés réussis. La CLI compilée et
ses opérations ont été vérifiées avec un serveur HTTP de test. La publication
dans les environnements cibles et la recette navigateur restent à faire pour
ce mécanisme ; voir les limites et preuves dans l'[ADR 0024](../adr/0024-publier-donnees-electrification-sans-deploiement.md).

**Validation après rebase sur les retours TT-67 — 11 novembre 2026.** 211 e2e
backend réussis : 149 fiches/extraction, 22 parcours complets, 30 suivi/historique
et 10 publication. Build backend, typage domaine/backend/specs, lint et
formatage ciblés réussis. Cette vérification de C complète les preuves
historiques ci-dessus ; elle ne remplace pas la recette de l'environnement
déployé.

### Références externes des indicateurs dans C

- [x] Ajouter le contrat générique `identifiantReferentiel / source / codeExterne / lienSource`
      dans l’import Sheets existant, sans gestion du WIP.
- [x] Publier les références et leur version dans la même transaction que les
      définitions, relations, objectifs et recalculs. Garantir l’unicité en base.
- [x] Refuser les doublons, les identifiants absents des définitions et les
      en-têtes manquants ; laisser les correspondances sans identifiant en attente.
- [x] Résoudre les codes Grist depuis la base cible, avec unités et périodicités
      TeT ; retirer les exceptions annuelles et les mappings de fiches initiaux.
- [x] Vérifier localement les doublons, lignes incomplètes, suppressions, isolation
      des sources, version, rollback et résolution Grist : 40 e2e et 33 tests
      existants réussis. Typage backend/specs et lint ciblé réussis. Déploiement,
      vérification et rollback SQL testés directement ; le cycle Sqitch complet
      reste à vérifier en CI, l’historique local ayant un ancien identifiant
      de `plan_action/type_electrification`. Aucune publication distante.
- [ ] Appliquer la migration et qualifier le cycle Sheets → base cible →
      synchronisation Grist en préproduction. Les trois rapprochements préremplis
      nécessitent une validation métier ; ne pas les publier automatiquement.
- [x] Construire les engagements depuis `Code_signe` et `Parametre_signe` de
      `V1_3_Axes`, sans modification de Grist ni nouvel onglet. Scinder `E01+E02`
      et refuser les codes inconnus, dupliqués ou manquants.
- [x] Résoudre les 11 cibles via la source `engagements-electrification` de
      l'onglet existant, avec les unités et périodicités TeT. Retirer
      `electrification-initial-mappings.config.ts` ; conserver seulement le
      contrat du canevas en code. Ne pas réutiliser un mapping supprimé.
- [x] Utiliser le titre d'axe "Recharge des poids lourds" pour l'action E12,
      dont le paramètre Grist comporte un blanc à remplir.
- [x] Supprimer les copies de libellé, unité et périodicité dans "Références
      externes". Conserver les mappings, observations et liens des 113 lignes,
      puis aligner le lecteur sur A:F. Les sources métier restent inchangées.
- [x] Auditer les sources par champ et retirer le fallback d'unité/périodicité
      Grist pour les indicateurs sans référence TeT. Les colonnes documentaires
      `observation` et `lienDefinitionTeT` sont ignorées ; les métadonnées absentes restent `null`.
      Documenter séparément le contrat Word et les compléments TeT du catalogue
      dans la [répartition des sources](../development/publish-electrification-data.md#source-faisant-autorité-pour-chaque-donnée).
      Validation ciblée : 49 e2e de publication et d'import des références
      réussis le 12 novembre, sans écriture distante ni appel IA.
- [x] Vérifier la reconstruction des engagements, l'isolation des sources de
      références, leur suppression, les cibles annuelles et les versions
      immuables : 396 e2e réussis le 12 novembre (46 publication, 46 engagements,
      2 import des références et 302 parcours connexes), avec sources et LLM
      simulés. Typages backend/specs, lint, formatage et liens locaux vérifiés.
- [x] Publier `lienSource`, y compris sur les références en attente, dans la
      table existante. Résoudre le document catalogue depuis ces liens ; retirer
      les IDs Grist codés en dur. Accepter plusieurs pages d'un document,
      refuser les sources incohérentes et conserver la publication active en cas d'échec.
- [x] Configurer le document des lauréats via `ELECTRIFICATION_LAUREATS_GRIST_DOCUMENT_ID`,
      en réutilisant la configuration d'environnement et le workflow manuel.
- [x] Vérifier le changement de document, les liens vers plusieurs pages, les
      sources absentes/incohérentes, les références en attente et le rollback
      d'un import partiel : 53 e2e et 33 tests existants réussis le 12 novembre,
      avec sources simulées. Aucune publication distante.
- [ ] Renseigner cette variable par cible, puis qualifier le changement d'adresse
      Sheets → publication des indicateurs → vérification/publication Grist.
      Les liens des deux espaces de références doivent désigner le même document.
- [ ] Renseigner et valider les 11 correspondances de cibles dans "Références
      externes", puis les publier dans l'environnement cible. Elles ne sont
      pas déduites des indicateurs rattachés au même axe. Une cible non publiée
      bloque seulement les imports qui l'utilisent.
- [x] Adapter le contrat de lecture aux trois colonnes présentes dans les exports
      de l'annuaire, sans modifier Grist. Résoudre les identifiants publics et
      compter les exclusions ; retirer l'attente de colonnes TeT supplémentaires.
- [ ] Qualifier ces colonnes via l'API authentifiée de l'annuaire et désigner
      les porteurs des groupements pour couvrir les 109 territoires.

### Déploiement de C

Suivre la [première publication](../development/publish-electrification-data.md#première-publication-dans-un-environnement)
du guide courant. Les versions de recette d'un format retiré ne sont pas
converties ; initialiser les jeux au contrat courant et relancer les imports
concernés avant l'ouverture.

**Validation du 13 novembre — source des lauréats :** 55 e2e de publication et
synchronisation réussis sur la base et le stockage locaux, Grist simulé. Les
contrats des colonnes, la résolution par identifiant public, les exclusions,
les erreurs et la non-conservation des anciens porteurs sont vérifiés. L'accès
API privé et le lancement GitHub réel restent ouverts. Après rebase de B,
les 104 e2e (publication, éligibilité et import complet) passent, avec typages
backend/specs, lint ciblé et 55 liens/ancres locaux vérifiés.

La [procédure d'administration](../development/publish-electrification-data.md)
précise les commandes et contrôles. C n'utilise aucun fallback sur les données
embarquées de B. La publication ne nécessite pas de suspendre les imports
génériques ou PCAET.

## Dépendances métier avant ouverture

Les constats détaillés et leurs sources figurent dans
[l'ADR](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#questions-ouvertes-et-dépendances-avant-ouverture).

| Dépendance              | État et action restante                                                                                                                                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sous-axes               | 41 numéros, titres et parents vérifiés dans Grist ; repris dans A.                                                                                                                                                                                                        |
| E07                     | Deux références confirmées, unité "Nombre de bornes" et périodicité annuelle validées dans la source TeT et le dump local ; vérifier les définitions/dépendances déployées.                                                                                               |
| Autres cibles           | Neuf périodes annuelles intégrées, sans lever les statuts `pending`. Vérifier les 11 références et leurs dépendances dans l'environnement cible.                                                                                                                          |
| E08                     | Faire valider formule, dénominateurs et périmètre autobus/autocars : la formule publiée additionne deux pourcentages de parcs différents.                                                                                                                                 |
| E09                     | Unité canonique `nb` intégrée dans A ; traduction documentaire ciblée dans B, également appliquée aux checkpoints lors d'une reprise.                                                                                                                                     |
| Actions et sous-actions | 109 actions et 58 sous-actions intégrées, avec identités internes fixes, rattachements principaux, 89 liens d'indicateurs et 354 liens vers 107 ressources partagées. Le parent exact reste conservé à l'import.                                                          |
| Indicateurs Grist       | 113 codes et métadonnées explicites intégrés, correspondances TeT `pending`. Faire préciser ces correspondances, le seuil ≥150 kW de `6-b`, les unités principales de `1-a`/`1-b`/`1-c`. Les recensements `9.1.1-a` et `11.1.1-a` sont annuels (décision du 12 novembre). |
| Aides                   | Liens valides ajoutés dans "Documents". Décision du 19 novembre : omettre les aides sans URL sans avertissement, sans bloquer l'action. Une URL renseignée mais invalide reste bloquante.                                                                                 |
| Lauréats                | A/B : 105 correspondances initiales. C : résolution des 77 identifiants publics Grist dans TeT ; 32 groupements exclus faute de porteur explicite. Aucun repli sur les porteurs provisoires ; choix Saint-Quentin à confirmer.                                            |
| Préproduction           | Vérifier les jobs présents et leurs versions, déployer les définitions et qualifier le parcours complet. Le dump local ne prouve pas l'état actuel de la préproduction.                                                                                                   |

Aucune correspondance n'est déduite d'un titre par le code ou l'IA. Aucun accès
à Notion ou Grist n'a lieu pendant l'import. B conserve ses données validées
dans Git. À partir de C, elles sont synchronisées depuis Grist et publiées
sans copie complète dans le dépôt. Les indicateurs des fiches utilisent les
références Sheets publiées, comme les cibles d'engagement. Les engagements et
leurs rattachements viennent de Grist ; aucune copie initiale ne reste dans C.

**Réponse métier du 12 novembre intégrée :**

- [x] Passer les recensements des entreprises artisanales (`9.1.1-a`) et des
      exploitations (`11.1.1-a`) en suivi annuel dans la configuration, en
      conservant le type quantitatif, l'unité `nb` et les correspondances TeT
      `pending`. Le choix de périodicité est clos ; les identifiants restent à
      confirmer (voir la décision du 12 novembre dans l'ADR). La même décision est
      portée dans C par les définitions TeT publiées et leurs références externes.
      B conserve sa configuration embarquée.
- [ ] Faire créer ou confirmer les définitions annuelles des deux recensements,
      compléter leurs références dans Sheets, publier dans la cible puis
      synchroniser Grist. Aucune exception par code ne remplace cette publication.

**Suite de la relecture du 10 novembre :**

- [x] Relire les specs et commentaires, les deux Grist, la source TeT des
      définitions et les fichiers lauréats ; distinguer réponses et lacunes.
- [x] Publier les questions restantes dans les discussions concernées, liées
      dans l'ADR ; retirer les questions déjà résolues par les sources.
- [x] Intégrer les périodes annuelles dans A et la traduction d'unité E09
      dans B, avec reprise des checkpoints documentaires existants.
- [x] Transporter les aides avec URL et les ajouter aux nouvelles fiches via
      la persistance de documents existante ; préserver les fiches liées par URL.
- [x] Intégrer les 109 actions et 58 sous-actions avec leurs identités stables,
      descriptions, parents et liens vers les indicateurs et ressources.
- [x] Conserver les 113 codes d'indicateurs connus avec leurs métadonnées
      explicites et des correspondances TeT `pending`, sans définition inventée.
- [x] Intégrer la liste lauréats du 30 septembre pour 105 correspondances, dont 28
      porteurs provisoires, avec les deux corrections sourcées ; garder les
      quatre groupements sans correspondance fiable en attente.
- [x] Autoriser l'absence d'expiration quand la source n'en prévoit pas ;
      préserver le contrôle des mappings qui ont une borne de fin.
- [x] Ajouter dans B l'admission de la collectivité de démonstration `5460`
      avec la référence synthétique `demo-5460`, distincte des 105 lauréats.
- [x] Configurer le flag PostHog pour la seule collectivité `5460` ; ciblage
      vérifié le 11 novembre sur le flag créé par Émilien.
- [x] Vérifier dans le navigateur l'accès au formulaire Électrification sur
      `5460` sans mode super-admin, la restriction DOCX et l'admission du job.
- [x] Vérifier la mise à jour du backend de test préprod, responsable du
      premier échec, vers une version compatible avec l'import dédié.
- [x] Recetter E03/E12 et `1.4.1` : plan créé, six fiches dont trois sous-actions,
      compte rendu sans anomalie et navigation entre plan et import.
- [x] Recetter un DOCX à quatre fiches : cibles E07 120/30 en 2030, indicateur
      propre avec résultat zéro, dates partielles, champs libres, sous-actions
      et préservation d'une fiche existante liée par hyperlien Word.
- [x] Vérifier le refus d'une date réduite à l'année, avec erreur localisée
      et aucun plan associé à l'import.
- [ ] Étendre la recette aux références inconnues/inaccessibles, reprises,
      droits et autres correspondances métier ; qualifier l'assistance IA.
- [ ] Compléter dans la source les porteurs des 32 groupements actuellement
      exclus de la synchronisation et qualifier leur résolution ; voir la phase C.
- [ ] Compléter les correspondances et la formule E08 après réponse ; vérifier
      les définitions et les rattachements réellement déployés.

**Décision du 11 novembre :** dans B, l'admission et la reprise contrôlent
l'intégrité du catalogue ; les résolveurs exigent des correspondances complètes
uniquement pour les références utilisées, compléments automatiques inclus. Une
entrée `pending` non utilisée ne bloque plus un import ; une référence inconnue,
incomplète ou inaccessible utilisée bloque avant toute création. Après la
[réponse de Clément][decision-aides], une aide sans URL est omise avec un
avertissement et ne bloque plus l'action ; une URL renseignée mais invalide
reste bloquante. Le flag, les droits et l'éligibilité
restent requis ; 105 collectivités ont une correspondance métier livrée.

**Décision du 11 novembre — collectivité de démonstration :** B ajoute `5460`
avec la référence synthétique `demo-5460` pour la recette. Cette entrée ne
provient pas de la liste officielle et ne constitue pas une attribution du
programme. A conserve ses 105 correspondances ; B en contient 105 métier et
une de démonstration, soumise aux mêmes contrôles d'admission.

Les scénarios E03/E12 et `1.4.1` (réseau de chauffagistes), puis E07 avec ses
deux cibles et un indicateur personnalisé, sont recettés sur cette collectivité.
Les définitions `s_26` et `s_26.a` sont vérifiées en préproduction avec l'unité
et la périodicité attendues. Les autres correspondances restent à qualifier.

La seconde recette du 11 novembre réussit après mise à jour du backend de test
préprod : le plan `59229` contient les éléments attendus du scénario sans cible
chiffrée. Le plan `59234` valide ensuite le document plus complet ; sa variante
avec une date invalide est refusée sans créer de plan. Les preuves sont consignées dans
[l'ADR](../adr/0022-initialiser-plan-electrification-depuis-annexe-3.md#recette-navigateur-du-11-novembre-2026).

## Déploiement de B et ouverture

1. Garder `is-electrification-plan-creation-enabled` fermé. Valider les checks
   et la recette des parcours existants : le flag n'isole pas les modifications
   de l'historique ni celles des services partagés.
2. Appliquer la migration additive, puis déployer les API, tous les workers et
   l'app compatibles. Aucun job d'un nouveau profil public ne doit être admis
   pendant qu'un ancien worker peut encore consommer la queue commune. Les
   backends de test utilisant le même Redis sont également des consommateurs
   à vérifier. Les anciens jobs PCAET `generic` gardent leurs contrats de reprise.
3. Vérifier les jeux et imports de préproduction. Les données d'un format
   retiré doivent être recréées au contrat courant et les imports concernés
   relancés ; aucun ancien lecteur n'est conservé.
4. Activer les flags global d'import et de création Électrification pour la collectivité de démonstration `5460`, puis les autres
   collectivités de recette retenues, et tester d'abord un DOCX synthétique
   avec des références résolubles (E03/E12 et
   `1.4.1`). Vérifier aussi le refus d'une action avec un indicateur `pending`,
   sans plan ni fiche créés. Tout appel réel à un modèle reste lancé par un humain.
5. Compléter les dépendances métier pour les scénarios restants, qualifier les
   documents et comparer parser seul et assistance sur un corpus annoté dès
   que des documents remplis sont disponibles. Mesurer aussi les valeurs
   incorrectes acceptées, pas seulement les rejets.
6. Recetter le parcours complet en préproduction, puis ouvrir un pilote de
   lauréats validés. L'ouverture du flag ne remplace ni l'éligibilité ni les
   droits et ne contourne pas les références utilisées incomplètes.

**Configuration PostHog de la recette :** dans le
[projet TeT](https://eu.posthog.com/project/12975/feature_flags), utiliser le flag
booléen `is-electrification-plan-creation-enabled` avec une évaluation par
groupe `collectivite`. Reprendre le principe du
[contournement du diagnostic PCAET](https://eu.posthog.com/project/12975/feature_flags/275614),
avec une règle `collectivite_id` contenant `5460`, puis les autres collectivités
retenues pour cette recette, et un déploiement à 100 % de ce groupe ciblé.
Ne pas reprendre automatiquement la liste du flag global d'import ni ajouter de règle
ouverte à tous. Conserver le runtime `all`, sans contexte d'environnement.
**Vérification du 11 novembre :** le
[flag créé par Émilien](https://eu.posthog.com/project/12975/feature_flags/355720)
est actif, ciblé à 100 % sur le groupe `collectivite` dont `collectivite_id`
vaut `5460`, avec le runtime `all` et aucun contexte d'environnement. Aucune
autre collectivité n'est ciblée par cette configuration.

Le ciblage s'applique aux mêmes collectivités en préproduction et en production
avec le code compatible. Le serveur évalue déjà le flag avec la collectivité
courante et l'app lit ses capacités. Après déploiement de B, l'import dédié
peut être testé sur la collectivité de démonstration `5460`, explicitement
admise dans le mapping, ou sur une collectivité lauréate. Depuis la décision
du 13 novembre, le mode super-admin actif autorise aussi l'import pour une
collectivité hors liste, sans la déclarer lauréate. Depuis la précision du
17 novembre, cette session contourne aussi les deux flags. Les validations
métier restent requises ; une session ordinaire reste soumise à la liste et aux
deux flags.
L'ajustement du 17 novembre permet aussi cette recette sans liste publiée,
avec une décision super-admin tracée et un catalogue publié valide.

Le flag couvre création manuelle, import Excel, duplication, changement vers
le type Électrification et nouveaux imports dédiés. Son activation explicite
est requise, y compris en dev/test/CI et pour le super-admin. Sa fermeture
laisse terminer et reprendre les imports déjà admis, sous réserve de contrats,
droits et éligibilité toujours valides.

Une donnée écrasée, un mauvais rattachement, un plan partiel/doublon ou une
faille de droits entraîne la fermeture de l'admission et le traitement des
jobs actifs avant reprise. La queue étant partagée, sa mise en pause peut
aussi suspendre le générique. Vérifier cette procédure en préproduction.

**Retour arrière :** conserver le schéma et les données. Une fois des jobs
`pcaet` ou Électrification admis, garder des API, workers et lecteurs compatibles
pour leur traitement, leur suivi et leur reprise. Le flag Électrification ne
protège pas les imports PCAET. Avant un retour vers A, arrêter les nouvelles
admissions et laisser terminer les jobs `pcaet` avec les workers de B, sans
les réétiqueter `generic`. Fermer le flag ne permet pas de revenir à un worker
générique ancien tant que des jobs Électrification nécessitent ce traitement.
Le revert SQL est réservé à un schéma encore inutilisé. Aucun plan, lien,
indicateur ou objectif n'est supprimé automatiquement.

## Suite facultative et hors périmètre

Les budgets et financements restent une extension facultative après le socle.
Leur absence ne bloque pas l'ouverture : signaler les champs non repris. Une
future livraison utilisera les modèles actuels, sans `budgetPrevisionnel`
déprécié, préservera les montants existants et les checkpoints antérieurs.

Restent hors périmètre : dashboard ADEME, ajout d'actions du catalogue après
import, modification des engagements, réimport avec fusion, gestion native
des groupements, export Word et migration/suppression automatique des plans
existants.

[pr-foundations]: https://github.com/incubateur-ademe/territoires-en-transitions/pull/5812
[pr-import]: https://github.com/incubateur-ademe/territoires-en-transitions/pull/5813
[pr-publication]: https://github.com/incubateur-ademe/territoires-en-transitions/pull/5815
[retours-tt67]: https://app.notion.com/p/4156523d57d780a9bf20ec12b9bae893
[decision-aides]: https://app.notion.com/p/3f16523d57d7808ab94ef5f8b79e4c90?d=4146523d57d781b891ed001cee19a898
