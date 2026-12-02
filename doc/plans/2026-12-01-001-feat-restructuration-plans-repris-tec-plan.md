# Restructuration des plans repris de Territoires & Climat

État : validé par Leny le 01/12/2026 (tous les champs vides sont remplis ; les
lots partent dès la mise en prod, sans attendre la nuit).

## Pourquoi

La reprise de Territoires & Climat (T&C) du 09/11/2026 a créé un plan par
dossier PCAET qui portait des actions. Ces plans sont plats : toutes les
fiches sont à la racine, sans axe ni sous-axe, et 88 % des fiches n'ont qu'un
titre. La structure et le contenu existent pourtant dans le document
« programme d'actions » déposé avec le dossier.

Le chantier relit ce document pour chaque plan repris et, sans recréer le
plan :

1. range les fiches existantes dans les axes et sous-axes du document ;
2. remplit les fiches dont la description est vide, quand la lecture est sûre ;
3. propose les secteurs réglementaires des fiches qui n'en ont pas ;
4. ajoute au titre le numéro de l'action quand le document en donne un net.

## Ce qui a été mesuré

Mesures du 01/12/2026 sur une copie locale de la prod du matin (rangement
réel des pièces, `demarche_document` et `demarche_document_additional`).

628 plans repris (`axe.source = 'reprise_tec'`) pour 590 collectivités, dont
626 encore liés à leur démarche ; 25 ont été touchés depuis l'import.

| Document disponible pour le plan | Plans | Non touchés |
| --- | --- | --- |
| Case « Programme d'actions » remplie (PDF) | 373 | 360 |
| Case « PCAET global » seule (PDF) | 43 | 41 |
| PDF de programme rangé en document additionnel | 33 | 32 |
| Tableur d'actions en document additionnel | 4 | 4 |
| PDF « PCAET » en document additionnel | 75 | 71 |
| Archive seulement (zip, 7z) | 52 | 50 |
| Rien d'exploitable | 46 | 43 |
| Plan sans démarche | 2 | 2 |

Périmètre : les cinq premières lignes, soit **508 plans et 15 915 fiches**.
481 de ces démarches sont publiées.

État des fiches du périmètre :

| Champ | Fiches où il est vide |
| --- | --- |
| Description | 14 229 (89 %) |
| Objectifs, moyens, financements, budget, date de fin, statut, priorité, partenaires, services | toutes |
| Date de début | 14 842 |
| Pilote | 15 880 |
| Effets attendus | 13 584 |
| Secteurs réglementaires | 9 512 (60 %), ligne d'attribution `indisponible` |
| Structure pilote | 5 |

Titres : 3 671 fiches portent déjà un numéro, dans 110 plans.

Fichiers retenus : médiane 2,1 Mo pour la case programme (2 au-dessus de
25 Mo), 14,5 Mo pour la case PCAET global (8 au-dessus de 25 Mo). 71 plans de
la case programme ont au moins un autre PDF de programme dans leurs documents
additionnels (programme en plusieurs fichiers ou plusieurs versions).

## Périmètre

Dans le périmètre :

- les plans repris dont le dossier porte des actions et un document qui
  contient le programme d'actions : case programme, case PCAET global, ou
  document additionnel (PDF de programme, tableur d'actions, PDF « PCAET ») ;
- seulement les plans que personne n'a touchés depuis l'import.

Hors périmètre :

- les 79 dossiers repris sans action, donc sans plan ;
- le plan supprimé depuis l'import (60100) et les 2 plans dont la démarche
  n'est plus liée (60428, 60618) ;
- les dossiers dont le programme n'existe qu'en archive, tant que la décision
  n'est pas prise ;
- la création de fiches pour les actions du document qui n'ont pas de fiche ;
- les sous-actions ;
- tout plan qui n'est pas de source `reprise_tec`.

## Règles

**Plan touché.** Un plan est écarté si, depuis l'import : sa ligne a été
modifiée ou renommée, il a un sous-axe, une de ses fiches a été modifiée,
ajoutée, supprimée ou rangée ailleurs. La règle est rejouée dans la
transaction d'écriture : un plan touché entre la proposition et l'application
est écarté aussi.

**Choix du document.** Dans l'ordre : la case « programme d'actions », étape
aval avant étape amont ; la case PCAET global ; un document additionnel dont
le nom désigne le programme (PDF, puis tableur) ; un PDF additionnel nommé
« PCAET ». Un seul document par plan : quand le programme tient en plusieurs
fichiers, les fiches des autres fichiers restent à la racine et le seuil de
plan décide.

**Rapprochement fiche ↔ action du document.** Par numéro quand la fiche en
porte un, sinon par titre avec la comparaison de l'import
(`extract-actions/similar-titles`). Un rapprochement est sûr quand il est
unique dans les deux sens. Deux fiches de même titre ne sont jamais départagées
au hasard : elles restent où elles sont.

**Rangement.** Les axes et sous-axes sont créés sous le plan existant, au nom
du compte système. Une fiche sans rapprochement sûr reste à la racine. Un
axe qui ne recevrait aucune fiche n'est pas créé.

**Enrichissement.** Seulement pour une fiche dont le rapprochement est sûr et
dont l'action lue passe le seuil de confiance de l'étape de vérification de
l'import. Tous les champs vides que l'import sait lire sont remplis :
description, objectifs, moyens, financements, budget, dates, statut, priorité,
pilotes, structures, partenaires, services, effets attendus. Aucun champ déjà
rempli n'est écrasé.

**Secteurs réglementaires.** Seulement pour une fiche sans secteur (ligne
d'attribution absente ou `indisponible`), avec l'origine `import_ia`, comme
l'import. Une attribution `manuelle` n'est jamais remplacée.

**Numéro.** Quand le document donne un numéro net à l'action et que le titre
de la fiche n'en porte pas, le numéro est ajouté devant le titre, sous la
forme de l'import (« 2.1.3 Titre »). Le libellé saisi dans T&C n'est pas
réécrit.

**Seuil de plan.** Si moins d'une part donnée des fiches d'un plan trouve un
rapprochement sûr, rien n'est appliqué à ce plan : il part en relecture. Le
seuil se cale sur un échantillon de 30 plans relus à la main.

## Architecture

```mermaid
flowchart TD
    I[Inventaire des plans repris] --> G{Plan touché ?<br/>Document lisible ?}
    G -- non --> E[Écarté, avec son motif]
    G -- oui --> P[Pipeline d'import IA<br/>lecture, squelette, extraction,<br/>hiérarchie, vérification, secteurs]
    P --> R[Rapprochement avec les fiches du plan]
    R --> PR[Proposition enregistrée]
    PR --> S{Seuil atteint ?}
    S -- non --> RL[À relire]
    S -- oui --> A[Application en une transaction]
    A --> T[Trace par plan et par fiche]
```

Deux temps séparés, parce qu'Albert ne rend pas deux fois le même résultat
sur un même document :

1. **Proposer** : lit le document, appelle le modèle, enregistre la
   proposition. N'écrit rien dans le plan.
2. **Appliquer** : relit la proposition enregistrée, rejoue les gardes,
   écrit. N'appelle jamais le modèle.

**Briques communes avec l'import IA.**

- `runImportPipeline` est appelé tel quel, profil PCAET, vérifications et
  secteurs actifs, sous-actions et avis d'ensemble coupés, sans pause sur les
  questions (les choix proposés s'appliquent).
- À sortir de `generate-import-draft/` pour servir aux deux chemins : la
  préparation des champs d'une fiche à partir d'une action lue
  (`prepare-fiche/`), l'écriture des secteurs, la mise en forme du numéro et
  du titre.
- Nouveau, en règles pures et testées sans modèle : le rapprochement d'un
  brouillon avec les fiches d'un plan existant, et la décision par fiche.

**Exécution.** Une file BullMQ dédiée dans le backend, un job à la fois,
lancée par une mutation `serviceRoleProcedure` qui prend un lot de plans. Elle
ne passe pas par la file de l'import : les imports des utilisateurs ne sont
pas retardés, et le limiteur de débit d'Albert est partagé dans le même
processus. Les lots partent dès la mise en prod, en journée.

## Trace en base

Table `public.plan_restructuration`, une ligne par plan traité :

| Colonne | Rôle |
| --- | --- |
| `plan_id`, `demarche_id`, `collectivite_id` | la cible |
| `status` | `en_file`, `proposee`, `a_relire`, `appliquee`, `ecartee`, `echec`, `annulee` |
| `motif` | pourquoi le plan est écarté, à relire ou en échec (`plan_touche`, `sans_document`, `format_non_lu`, `seuil_non_atteint`, `erreur_modele`, `erreur_application`…) |
| `fichier_id` | le document lu |
| `proposition` (jsonb) | squelette, rapprochements, scores |
| `structure_appliquee`, `fiches_enrichies`, `secteurs_poses`, `titres_numerotes` | ce qui a été fait, en comptes |
| `avant` (jsonb) | par fiche touchée : ses valeurs d'avant, pour l'annulation |
| `proposed_at`, `applied_at` | les deux temps |

Un job ultérieur cible ou exclut les démarches par une jointure sur
`demarche_id` et `status`. Après application, une fiche est « touchée par la
collectivité » si elle a changé après `applied_at` ou par un autre compte que
le compte système.

Les axes créés sont aussi inscrits dans `reprise_tec.lignes_ecrites` :
l'annulation de la reprise refuse sinon de tourner sur un plan qui porte un
axe qu'elle ne connaît pas.

## Étapes

1. **Inventaire** : fait le 01/12 sur la copie locale de la prod (voir « Ce qui
   a été mesuré »). Le job le rejoue plan par plan au moment de proposer.
2. **Factorisation** de l'import IA (préparation de fiche, secteurs, numéro),
   sans changement de comportement, couverte par les tests existants.
3. **Règles de rapprochement** et leurs tests, sur des brouillons figés.
4. **Table de trace, file, mutations** proposer / appliquer / annuler.
5. **Répétition en local** sur la copie de prod, 30 plans relus à la main,
   calage des deux seuils.
6. **Premier lot en prod** dès la mise en prod : 10 plans, relus dans
   l'application.
7. **Lots suivants**, à la suite : plans déjà numérotés, puis case programme,
   puis case PCAET global, puis documents additionnels et tableurs.

## Risques

- **Granularité différente** entre les actions de T&C et les fiches du
  document (une action T&C peut être un axe ou une sous-action) : traité par
  le seuil de plan.
- **Document d'une autre version** que celle saisie dans T&C : fiches sans
  rapprochement, laissées à la racine.
- **PCAET global** : plafonds de l'import à vérifier sur ces fichiers (25 Mo,
  60 pages de reconnaissance de texte, 300 unités).
- **Démarches publiées** : la structure et les descriptions deviennent
  visibles en consultation publique dès l'application.
- **Historique et dates de modification** des fiches : l'écriture passe par le
  compte système ; l'effet sur l'historique est à vérifier à l'étape 4.
- **Quota d'Albert** partagé avec les imports des utilisateurs, en journée :
  un job à la fois, et la file s'efface devant un import d'utilisateur en
  cours.
- **Programme en plusieurs fichiers** (71 plans de la case programme ont
  d'autres PDF de programme) : un seul est lu, le seuil de plan écarte les
  plans trop peu couverts.
- **Fiches presque vides** : toutes les fiches du périmètre ont objectifs,
  budget, statut et calendrier vides. L'enrichissement écrit donc beaucoup ;
  le seuil de confiance par action est le seul garde-fou.

## Questions ouvertes

- Sort des dossiers dont le programme n'existe qu'en archive (50 plans).
- Information des collectivités dont le plan change.
