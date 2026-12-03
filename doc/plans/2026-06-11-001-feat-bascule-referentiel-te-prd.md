---
title: "feat: Bascule des référentiels CAE/ECI vers TE"
type: feat
status: active
date: 2026-06-11
---

# feat: Bascule des référentiels CAE/ECI vers TE

## Résumé

### Problématique

Le référentiel TE existe côté plateforme (import, scoring, feature flag `is-referentiel-te-enabled`), mais **aucune bascule collectivité** n'est implémentée. `collectivite.preferences.referentiels` ne porte qu'un booléen `display` par référentiel, sans `mode` ni possibilité de tracer la bascule (`te.populatedFromCaeEci`). Les données collectivité sont indexées par `action_id` préfixé (`cae_*`, `eci_*`, `te_*`) ; seule `action_origine` porte les correspondances TE → actions d'origine. La projection origine (`avecReferentielsOrigine`) utilisée dans le bac à sable permet un calcul TE à la volée, mais ne remplace pas une copie des données ni un état « basculé » explicite.

Sans bascule structurée, les CT existantes devraient tout ressaisir sur TE, ou resteraient dans une coexistence ambiguë (double saisie, personnalisations incohérentes, exports fragiles).

### Solution

À l'ouverture de TE, les CT engagées sur CAE/ECI conservent leurs référentiels historiques en écriture ; TE est proposé en **lecture seule**. Chaque CT peut ensuite déclencher, **une fois pour toutes et sans retour en arrière**, une bascule manuelle qui fige les anciens référentiels, copie les données vers `te_<id>` via `action_origine`, recalcule les scores et crée des snapshots `pre-switch-te` / `post-switch-te`.

Les CT **sans engagement significatif** sur CAE/ECI démarrent directement sur TE en écriture, sans bouton de bascule (cf. [Profils CT](#profils-ct)). Les référentiels CAE et/ou ECI dont le remplissage est insuffisant sont archivés (`mode: archived`) à l'ouverture publique : ils restent visibles dans la navigation s'ils contiennent des données et n'en disparaissent (`display: false`) que s'ils sont vides ; les données saisies restent en base mais ne sont pas reprises automatiquement vers TE.

### Découpage

24 PRs — ~400–600 LOC par PR, **~200–300 LOC pour les merge rules pures**, **~650 LOC toléré pour `mergeStatuts` et la bascule transactionnelle** (PR12, PR18). **Bascule utilisateur impossible avant merge de PR18** — détail dans [Plan de livraison](#plan-de-livraison).

---

## Modèle métier

### Terminologie

- **TE** (identifiant interne `te`) — nommage historique du nouveau référentiel (aussi parfois appelé « référentiel commun » ou « référentiel unique »). L'identifiant interne `te` ne changera pas. Au niveau app/UI, TE est actuellement nommé « Référentiel Transition Ecologique » mais devra être renommé « Climat Ressources ».

- Dans ce document, le terme historique **action** désigne une entrée du référentiel, quel que soit son niveau hiérarchique (mesure, sous-mesure, tâche). Les précisions de granularité sont indiquées explicitement lorsque le niveau importe.

  NB : le type `ActionTypeEnum.ACTION` (colonne `action_type = 'action'` en BDD) désigne spécifiquement une **mesure** — ne pas confondre avec le sens générique ci-dessus.

- **Explication** : `action_commentaire`, libellé UI `explication` — **migrée** via `mergeCommentaires`.
- **Discussions** : `discussion` + `discussion_message`, « commentaires » dans l'UI — **non migrées** vers TE (pour éviter de polluer l'interface). L'historique reste consultable sur les référentiels CAE/ECI archivés jusqu'au débranchement complet des anciens référentiels (horizon : plusieurs années).
- **Justification** : texte optionnel sur une réponse de personnalisation — **non migrée**.

- **Projection origine** — calcul TE à la volée depuis CAE/ECI (`avecReferentielsOrigine`), sans écriture. Usage bac à sable / lecture seule pré-bascule. **N'est pas** le mécanisme de bascule production.
- **Correspondance d'origine** — relation dans `action_origine` entre action TE (`action_id`) et action d'origine CAE/ECI (`origine_action_id`), avec **pondération d'origine** (`ponderation`, défaut `1`).
- **Action d'origine** — action source CAE ou ECI référencée par `origine_action_id`. Ne pas confondre avec la correspondance ni avec une action TE.
- **Points référentiel** — poids structurel (`point_referentiel`), indépendant de la réduction de potentiel personnalisée. Ne pas confondre avec la pondération d'origine.

### Préférences référentiels

Extension de `collectivite.preferences.referentiels` :

```typescript
type ReferentielPreference = {
  display: boolean;
  mode: 'write' | 'readonly' | 'archived';
};

type ReferentielPreferenceTE = ReferentielPreference & {
  populatedFromCaeEci?: { populatedAt: string; populatedBy: string }; // absent avant bascule depuis CAE/ECI
};

referentiels: {
  cae: ReferentielPreference;
  eci: ReferentielPreference;
  te: ReferentielPreferenceTE;
}
```

`mode` (capacité) et `display` (présence dans la navigation) sont indépendants : un référentiel `archived` reste `display: true` s'il contient des données, et n'est `display: false` que s'il est vide (cf. [niveau de remplissage](#masquage-caeeci-à-louverture-publique-de-te)).

| Mode | Saisie | Navigation | Usage typique |
|---|---|---|---|
| `write` | autorisée | `display: true` | CAE/ECI pré-bascule (engagé) ; TE post-bascule |
| `readonly` | interdite | `display: true` | TE pré-bascule (CT engagée sur CAE/ECI) |
| `archived` | interdite | `display: true` s'il contient des données (libellé « (archivé) ») ; `display: false` s'il est vide | CAE/ECI post-bascule ou non engagés ; consultable via lien TdB EDL ou URL directe |

Les modes non-`write` passent par `ReferentielModeGuard` (backend) — statuts, explications, pilotes, preuves complémentaires, etc. Les **fils de discussion** sont hors périmètre du guard (historique conservé sur CAE/ECI archivés). Seul `archived` déclenche la logique snapshots spécifique (cf. [Snapshots](#snapshots)).

**Nouvelles CT** : même règle que l'initialisation — sans engagement CAE/ECI → `te: { mode: write, display: true }` (sans `populatedFromCaeEci`), `cae/eci: { mode: archived, display: false }`.

### Profils CT

Règle existante (`shouldDisplayReferentielByCriteria`) : un référentiel CAE ou ECI est **engagé** si **≥ 2 critères sur 5** remplis :

| # | Critère |
|---|---|
| 1 | ≥ 50 statuts d'actions |
| 2 | ≥ 150 statuts d'actions |
| 3 | ≥ 50 explications (`action_commentaire`) |
| 4 | ≥ 150 explications |
| 5 | dernière activité (statut ou explication) < 2 ans |

Les seuils **50** et **150** sur une même métrique sont **deux critères indépendants** (150 compte pour 2).

| Profil collectivité | Critères remplis | Engagé ? |
|---|---|---|
| 50 statuts seuls | 1 | Non |
| 50 explications seules | 1 | Non |
| activité < 2 ans seule | 1 | Non |
| 50 statuts + activité < 2 ans | 2 | Oui |
| 50 explications + activité < 2 ans | 2 | Oui |
| 50 statuts + 50 explications | 2 | Oui |
| 150 statuts seuls | 2 (≥ 50 + ≥ 150) | Oui |
| 150 explications seules | 2 (≥ 50 + ≥ 150) | Oui |
| 75 statuts + 50 explications | 2 | Oui |

**Profil CT** = au moins un référentiel CAE **ou** ECI engagé.

#### Masquage CAE/ECI à l'ouverture publique de TE

À l'ouverture publique de TE, le batch `resetAllCollectivitesDisplayPreferences` (cf. [Déploiement](#déploiement-initialisation-en-deux-temps)) évalue **chaque** référentiel CAE et ECI **indépendamment** et lui attribue un **niveau de remplissage** :

| Niveau | Définition | Préférence |
|---|---|---|
| `engage` | ≥ 2 critères sur 5 (`shouldDisplayReferentielByCriteria`) | `mode: write`, `display: true` |
| `actif` | < 2 critères sur 5, mais un statut renseigné ou une explication non vide saisi depuis moins de 2 ans | `mode: write`, `display: true` |
| `superficiel` | au moins un statut ou une explication non vide, mais < 2 critères sur 5 et aucune saisie depuis 2 ans | `mode: archived`, `display: true` |
| `vide` | aucun statut ni explication | `mode: archived`, `display: false` |

Un référentiel `actif` reste en écriture pour ne pas couper une saisie en cours, mais il n'engage pas la collectivité : sans autre référentiel `engage`, TE reste en `write` et la bascule n'est pas proposée.

Un référentiel au remplissage `superficiel` reste donc dans la navigation EDL, en lecture seule avec le libellé « (archivé) » ; seul un référentiel `vide` en disparaît. Dans les deux cas :

- les données déjà saisies **restent en base** ;
- elles ne sont **pas reprises sur TE via la bascule** pour ce référentiel, faute d'engagement suffisant pour justifier un parcours de bascule sur ce ref.

La bascule applique la même règle de visibilité aux référentiels qu'elle archive (visibles sauf s'ils sont `vide`). L'éligibilité à la bascule reste, elle, conditionnée à l'engagement (au moins un référentiel CAE/ECI en `write`).

Exemples : une CT avec CAE engagé et ECI peu rempli (`superficiel`) → CAE visible en `write`, ECI archivé mais visible « (archivé) » ; une CT avec CAE engagé et ECI `vide` → ECI archivé et masqué ; une CT avec CAE et ECI tous deux sous le seuil → les deux archivés, chacun visible sauf s'il est `vide`.

| Profil CT | `te` | `cae` / `eci` (par réf.) | Bouton bascule |
|---|---|---|---|
| Au moins un ref. engagé | `mode: readonly`, `display: true` | engagé → `write` + `display: true` ; `superficiel` → `archived` + `display: true` ; `vide` → `archived` + `display: false` | Visible (si éligible) |
| Aucun ref. engagé | `mode: write`, `display: true`, sans `populatedFromCaeEci` | `superficiel` → `archived` + `display: true` ; `vide` → `archived` + `display: false` | Masqué |
| Bascule bloquée par un COT actif, un audit en cours ou une demande d'audit envoyée | `mode: readonly`, `display: true` | `cae` et `eci` → `write` + `display: true` | Bloqué (`COT_ACTIVE`, `AUDIT_IN_PROGRESS`, `AUDIT_REQUEST_IN_PROGRESS`) |
| Syndicat (non éligible à TE) | `mode: readonly`, `display: true` | `cae` → selon son niveau de remplissage (`write` s'il est engagé, sinon `archived`, masqué s'il est vide) ; `eci` → `write` + `display: true` | Bloqué (`COLLECTIVITE_IS_SYNDICAT`) |
| DROM (pas encore éligible à TE) | `mode: readonly`, `display: true` | `cae` et `eci` → `write` + `display: true` | Bloqué (`COLLECTIVITE_IS_DROM`) |

Ces trois profils ne peuvent pas basculer et doivent continuer à travailler sur leurs référentiels historiques : TE reste en `readonly`, et les valeurs de `cae` / `eci` ci-dessus priment sur la règle de remplissage générale. La première règle applicable l'emporte, dans l'ordre : blocage COT / audit, puis syndicat, puis DROM.

Un référentiel `archived` est en lecture seule : archivé pendant un COT ou un audit, il ne pourrait plus être complété ni audité avant la levée du blocage. Le batch regarde donc l'audit et la demande d'audit sur CAE **et** ECI, quel que soit leur mode (la bascule, elle, ne les regarde que sur les référentiels en `write`).

Le batch ignore les collectivités de type `test`, dont les préférences sont réglées à la main pour les démos et la recette ; le reset manuel d'une collectivité donnée reste possible sur une collectivité de test.

> **Conséquence produit assumée** : une CT avec un seul critère rempli (ex. 50 statuts CAE seuls) est « non engagée » → démarrage TE direct en `write`, CAE/ECI `archived` (visibles « (archivé) » s'ils sont `superficiel`, masqués s'ils sont `vide`), **sans bouton de bascule** ni reprise automatique des données legacy vers TE. Seuil conservé tel quel (règle initialement conçue pour masquer ECI vide dans la nav).

> **Nuance bascule partielle** : si la CT a au moins un ref. engagé, la bascule reste disponible et migre les données des référentiels en `mode: write`. Un ref. CAE/ECI archivé (non engagé) n'est pas source principale de la bascule, mais peut encore contribuer passivement à une fusion `action_origine` lors de la migration depuis l'autre ref. engagé (cf. [Snapshots](#snapshots) — création `pre-switch-te`).

TE est toujours affiché (`display: true`, modulo feature flag). La règle ne se recalcule pas en continu : uniquement sur le batch `resetAllCollectivitesDisplayPreferences` (ou la procédure unitaire `resetCollectiviteDisplayPreferences`, qui n'est plus exposée dans l'UI). **Guard** : ne pas recalculer si `te.populatedFromCaeEci` est renseigné.

> **Écran super-admin « Affichage des référentiels »** : le support peut y choisir librement, pour CAE, ECI et TE, le `mode` (`write` / `readonly` / `archived`) et le flag `display`, sans vérification de niveau de remplissage, d'engagement ni de date de dernière modification, et sans recalcul de l'état d'affichage d'un référentiel à partir de celui d'un autre. L'écran reste modifiable après bascule. `te.populatedFromCaeEci` n'est pas modifiable par cette voie : la mutation `collectivites.preferences.update` l'ignore, seule la bascule le pose.

**Après bascule** (`te.populatedFromCaeEci` renseigné) :

| Référentiel | `mode` | `display` | `populatedFromCaeEci` |
|---|---|---|---|
| `te` | `write` | `true` | renseigné (`populatedAt`, `populatedBy`) |
| `cae` / `eci` basculés | `archived` | `true`, sauf s'il est `vide` (`false`) | — |

### Déploiement (initialisation en deux temps)

1. **Migration Sqitch** (PR1) : restructuration JSONB uniquement — mapping **conservateur** depuis l'ancien `referentiels.display` plat ; ne calcule pas la règle de remplissage. `te.mode: readonly` par défaut jusqu'au batch reset.
2. **Batch service-role** (au lancement TE) : `resetAllCollectivitesDisplayPreferences` applique la règle de remplissage et écrit `{ display, mode }` selon le profil CT, avant ou lors de la levée progressive du feature flag.

**Checklist ops (liée PR3)** — ordre strict :

1. Merge PR3 en prod (service `resetAllCollectivitesDisplayPreferences` disponible).
2. Exécuter le batch sur **100 %** des collectivités ; vérifier critères de succès (échantillon CT engagée → `te: readonly`, CT non engagée → `te: write`).
3. **Seulement ensuite** lever le feature flag `is-referentiel-te-enabled` (progressivement ou 100 %).
4. En cas d'échec batch : ne pas lever le flag ; rollback = réexécution batch (idempotent grâce au garde `populatedFromCaeEci`).

Mapping Sqitch conservateur :
- `cae` / `eci` : conserver `display` ; `mode: write` si `display: true`, sinon `archived`.
- `te` : conserver `display` (défaut `true`) ; `mode: readonly` — le batch dérivera `write` ou `readonly`.

`ResetDisplayPreferencesService` est temporaire (retiré en PR25). La migration Sqitch ne duplique pas la logique métier.

### Flux de bascule

```mermaid
sequenceDiagram
  participant UI
  participant SwitchService
  participant Snapshots
  participant Migrate
  participant Scores
  participant Prefs

  UI->>SwitchService: referentiels.switchToTe(collectiviteId)
  SwitchService->>SwitchService: guards (cf. Guards)
  rect rgb(230, 240, 255)
  note over SwitchService,Prefs: Transaction unique — données sources
  SwitchService->>Snapshots: pre-switch-te (refs CAE/ECI concernés)
  SwitchService->>Migrate: copie données (cf. Règles migration)
  SwitchService->>Prefs: referentiels + te.populatedFromCaeEci
  end
  note over SwitchService,Scores: Après commit — projections reconstructibles
  SwitchService->>Scores: recalcul score-courant TE
  SwitchService->>Snapshots: post-switch-te sur te
```

**Ordre — transaction sur les données sources, puis recompute des projections hors transaction** :

*Transaction unique (rollback total sur échec)* :

1. Snapshots `pre-switch-te` (chaque ref. CAE/ECI concerné).
2. Migration données collectivité.
3. **En dernier de la transaction** : `preferences.referentiels` + `te.populatedFromCaeEci`.

*Après commit (projections reconstructibles, hors transaction)* :

4. Recalcul `score-courant` TE.
5. Snapshot `post-switch-te` sur TE.

Guards **avant** la transaction. Échec des étapes 1–3 → **rollback total** ; `te.populatedFromCaeEci` ne doit **jamais** être écrit partiellement (seul garde-fou d'idempotence).

> **Recompute hors transaction (décision PR18)** — `score-courant` TE et `post-switch-te` sont des **projections reconstructibles** (dérivées de `te_<id>` + personnalisation), pas des données sources. Elles sont recomputées **après le commit**, à l'identique du flux nominal `UpdateActionStatutService.upsertActionStatuts` (écriture des statuts en transaction, puis `SnapshotsService.computeAndUpsert` hors transaction). Motifs : `computeScoreForCollectivite` lit `action_statut` hors transaction (chemin de scoring partagé, non modifié) ; transaction plus courte (moindre risque de `statement_timeout`) ; cohérence avec l'existant. Échec du recompute post-commit → bascule considérée réussie (flag committé), projections régénérées à la 1re saisie TE ou via `forceRecompute` (ops). Détail : `doc/plans/2026-06-11-013-feat-bascule-referentiel-te-pr18-plan.md`.

**Modèle de migration** : copie des données vers les actions `te_<id>` à la bascule (pas de projection origine en production).

### Guards

| Garde | Règle |
|---|---|
| Permissions | `referentiels.mutate` requis (éditeur ou admin référentiel) |
| Idempotence | `te.populatedFromCaeEci` absent |
| Mode | `ReferentielModeGuard` : mutation refusée si `mode !== 'write'` (statuts, explications, pilotes, preuves… ; y compris URL directe). **Hors guard** : fils de discussion (historique sur CAE/ECI archivés) |
| COT/demande/audit | Pour chaque ref. CAE/ECI en `mode: write` au moment de la bascule : bloquer si la collectivité a un COT actif ou si une demande d'audit ou un audit est en cours |

`SwitchToTeService` et guards exposent des `Result<…, erreur typée>` (ADR 0012), conversion tRPC au routeur.

### Règles de migration

| Entité | Règle | Détail |
|---|---|---|
| `action_statut` | Pipeline `ScoresService` + dérivation triplet + arrondi 5 % TE | [Annexe A — mergeStatuts](#a--algorithmes-de-fusion) |
| `action_commentaire` | Blocs source concaténés, sources `non concerne` exclues | [Annexe A — mergeCommentaires](#a--algorithmes-de-fusion) |
| `action_pilote` / `action_service` | Union dédupliquée des mesures ancêtres sources, cible = mesure TE | [Annexe A — pilotes/services](#a--algorithmes-de-fusion) |
| `fiche_action_action` | Mesure→mesure, sous-mesure→sous-mesure si direct, sinon remontée mesure parente | [Annexe A — liens FA](#a--algorithmes-de-fusion) |
| `reponse_*`, `justification` | **Non migrées** ; capturées dans snapshot `pre-switch-te` (`personnalisation_reponses`) ; consultables via archive lecture seule ou export | — |
| `preuve_reglementaire`, `preuve_complementaire` | Liens conservés sur CAE/ECI ; fichiers en bibliothèque | — |
| `discussion*` | **Non migrées** — historique conservé sur CAE/ECI archivés jusqu'au débranchement complet des anciens référentiels | — |

Règle transversale : sources `concerne = false` (non concerné explicite ou désactivées par personnalisation) ignorées avant toute fusion. Exception pour `mergeStatuts` : si aucune source n'est concernée et que l'action TE est elle-même désactivée à la bascule, le statut écrit est « non renseigné » et non « non concerné » (cf. [Annexe A — mergeStatuts](#a--algorithmes-de-fusion)).

### Snapshots

| Snapshot | `ref` | `jalon` | `nom` | Comportement |
|---|---|---|---|---|
| Pré-bascule | `pre-switch-te` | `pre_switch_te` | État pré-bascule Climat Ressources | Figé à la bascule ; jalon système non éditable (comme `pre_audit`) |
| Post-bascule TE | `post-switch-te` | `post_switch_te` | État initial Climat Ressources | Figé à la bascule ; jalon système non éditable |
| Score courant | `score-courant` | `score_courant` | Score courant | Vivant sur TE post-bascule ; **masqué** sur CAE/ECI archivés (ligne conservée en BDD) |

> **Convention `ref` / `jalon`** — `ref` (kebab-case) pour API/UI/exports ; `jalon` (snake_case) pour enum BDD `SnapshotJalonEnum`. Ne pas unifier.

**Création `pre-switch-te`** :

- **PR10** : un snapshot par ref. CAE/ECI en `mode: write` au moment de la bascule (refs engagés, source principale de migration).
- **PR17/PR18** : compléter si besoin pour un ref. `archived` dont des actions d'origine participent quand même à la fusion TE (ex. CAE engagé + ECI archived mais sources ECI fusionnées via `action_origine`) — détection au moment de la migration, pas en PR10.

**Consommation sur référentiel archivé** :

- `list` / `listWithScores` : exclure `score-courant` si `mode === 'archived'`.
- `getCurrent` : retourner `pre-switch-te`, **sans recalcul** même si versions obsolètes ; en l'absence de snapshot `pre-switch-te`, retourner `404` (défensif, sans fallback sur `score-courant`).
- Export score-comparaison : exclure `score-courant` ; proposer `pre-switch-te`.

**TE post-bascule** : coexistence `post-switch-te` (figé à la bascule) + `score-courant` (vivant, recalculé à chaque saisie ou changement de personnalisation TE). Graphiques d'évolution : afficher les deux jalons.

Recalcul service-role de `pre-switch-te` : capacité ops optionnelle, **hors scope produit**.

---

## Parcours utilisateur

### P1 — Exploration TE (CT engagée)

En tant que membre d'une CT avec au moins un référentiel CAE/ECI engagé, je veux explorer la structure TE en lecture seule (CTA personnalisation autorisés, pas de score projeté post-bascule), tout en continuant à modifier mes référentiels historiques engagés jusqu'à la bascule.

→ Règles : [Profils CT](#profils-ct), modes `readonly` / `write`.

### P2 — Démarrage direct TE (CT non engagée)

En tant que membre d'une CT sans engagement significatif sur CAE/ECI, je veux démarrer directement sur TE en écriture comme seul référentiel éditable (un CAE/ECI contenant des données reste consultable en « (archivé) »), sans étape de bascule inutile.

→ Règles : [Profils CT](#profils-ct) (conséquence produit assumée).

### P3 — Navigation et archives

En tant qu'utilisateur, je veux comprendre pourquoi un référentiel n'est pas éditable (bandeau), et après bascule retrouver mes anciens CAE/ECI en « (archivé) » après les référentiels actifs dans le menu EDL (sauf s'ils sont vides) ou via un lien TdB EDL.

→ Règles : [Préférences référentiels](#préférences-référentiels), accès archives.

### P4 — Déclenchement de la bascule

En tant qu'éditeur/admin (`referentiels.mutate`), je veux déclencher la bascule via un bouton explicite avec modale d'avertissement (migré / non migré), action irréversible et impossible une seconde fois. Le bouton est désactivé avec message explicite si COT actif ou demande/audit en cours.

**États UI de la requête `switchToTe`** :

- **Soumission** : spinner, bouton et modale désactivés, durée estimée affichée si possible.
- **Succès** : message de confirmation, refetch prefs, bandeaux/nav mis à jour.
- **Erreur réseau** : message + possibilité de réessayer (idempotence côté serveur).
- **Erreur métier** (COT actif, demande ou audit en cours, permissions) : message typé depuis le `Result` tRPC.
- **Timeout** : message explicite (« la bascule peut prendre plusieurs minutes ») + consigne de ne pas relancer sans vérifier l'état côté support.

→ Règles : [Guards](#guards), [Flux de bascule](#flux-de-bascule). Emplacement CTA : **à trancher** (TdB EDL vs page TE).

### P5 — Continuité des données migrées

En tant que CT ayant basculé, je veux retrouver sur TE mes statuts, explications (avec traçabilité source), pilotes, services et liens fiches plan d'action, avec des scores TE recalculés immédiatement cohérents.

→ Règles : [Règles de migration](#règles-de-migration), [Annexe A](#a--algorithmes-de-fusion).

### P6 — Post-bascule, snapshots et export

En tant que CT ayant basculé, je veux un parcours TE simplifié (personnalisations TE seules, questions legacy masquées), consulter des états figés sur les archives (`pre-switch-te`) et suivre ma progression TE (`post-switch-te` + score courant), et exporter l'historique de personnalisation via score-comparaison.

→ Règles : [Snapshots](#snapshots), [Règles de migration](#règles-de-migration) (données non migrées).

---

## Architecture

```
collectivite.preferences.referentiels ({cae, eci}: ReferentielPreference ; te: ReferentielPreferenceTE)
        │
        ▼
CollectiviteReferentielModeService — lecture / mise à jour atomique des modes
        │
        ▼
ReferentielModeGuard — refuse toute mutation si mode ≠ write (backend)
        │
        ▼
SwitchToTeService — orchestration transactionnelle (Result ADR 0012)
        ├── guards COT/demande/audit + permissions + idempotence
        ├── SnapshotsService (pre/post bascule)
        ├── MigrateCollectiviteDataService (copie via action_origine)
        └── ScoresService (recalcul TE)
        │
        ▼
merge-rules (fonctions pures) — pipeline ScoresService pour statuts, concat explications, dédup pilotes/services/fiches
```

---

## Plan de livraison

Objectif de découpage : **PRs reviewables en une session**. Règle générale ~400–600 LOC (tests inclus) ; **~200–300 LOC** pour chaque merge rule pure ; **~650 LOC toléré** pour `mergeStatuts` (PR12) et la bascule transactionnelle (PR18).

### Vue d'ensemble

| PR | Livrable | Dépend de | ~ LOC | Prod |
|---|---|---|---|---|
| PR1 | Schéma Zod preferences + migration Sqitch | — | ~450 | Oui |
| PR2 | Jalons snapshot `pre_switch_te` / `post_switch_te` | PR1 | ~150 | Oui |
| PR3 | `deriveReferentielPreferences` + extension ResetDisplayPreferencesService | PR1 | ~400 | Oui |
| PR4 | CollectiviteReferentielModeService + ReferentielModeGuard | PR1, PR3 | ~500 | Oui |
| PR5 | UI bandeaux readonly / archived | PR4 | ~300 | Oui |
| PR6 | Nav EDL + archived visibles sauf vides + lien archives TdB | PR4 | ~350 | Oui |
| PR7 | Désactivation contrôles d'édition côté app | PR4 | ~350 | Oui |
| PR8 | SwitchToTeService squelette + guards permissions / idempotence | PR4 | ~500 | Non (endpoint) |
| PR9 | Guards COT/demande/audit | PR8 | ~350 | Non (endpoint) |
| PR10 | Snapshots `pre-switch-te` (refs en `write` uniquement ; service isolé, non câblé dans `switchToTe`) | PR2, PR8 | ~400 | Non (endpoint) |
| PR11 | `list` / `getCurrent` sur refs archivées | PR2, PR4 | ~300 | Oui |
| PR12 | `mergeStatuts` + tests | PR8 | ~650 | Non (endpoint) |
| PR13 | `mergeCommentaires` + tests | PR12 | ~250 | Non (endpoint) |
| PR14 | `mergePilotes` + tests | PR12 | ~200 | Non (endpoint) |
| PR15 | `mergeServices` + correctif Drizzle PK + tests | PR12 | ~250 | Non (endpoint) |
| PR16 | `mergeFicheActionLinks` + tests | PR12 | ~250 | Non (endpoint) |
| PR17 | MigrateCollectiviteDataService (+ détection sources fusionnées pour snapshots archived si besoin) | PR13–PR16 | ~300 | Non (endpoint) |
| PR18 | Transaction sources (snapshots pre + migration + prefs) + recompute projections hors tx + **exposition prod** | PR9, PR10, PR17 | ~500 | **Oui (endpoint)** |
| PR19 | UI bascule — CTA + états disabled (COT/demande/audit) | PR18 | ~350 | Oui |
| PR20 | UI bascule — modale irréversible (migré / non migré) | PR19 | ~350 | Oui |
| PR21 | Masquage questions / personnalisations legacy | PR18 | ~400 | Oui |
| PR22 | UI snapshots post-bascule + masquage CTA « Figer l'état des lieux » | PR11, PR18 | ~350 | Oui |
| PR23 | Export score-comparaison : feuille personnalisations | PR18 | ~500 | Oui |
| PR25 | Nettoyage post-lancement | prod stable | ~250 | Oui |

> **Colonne Prod** : `Oui` = déployable en prod sans risque utilisateur sur la bascule. `Non (endpoint)` = déployable en prod, mais l'endpoint `referentiels.switchToTe` reste **non exposé** — la bascule utilisateur est impossible avant PR18 (`Oui (endpoint)`).

> **Estimation ~ LOC** : lignes ajoutées + modifiées + supprimées par PR (code prod, migrations Sqitch et tests inclus). Ordre de grandeur pour le découpage et la revue, pas un engagement de charge.

Ordre de merge : `PR1 → PR2 → PR3 → PR4 → PR5–PR7 (parallélisables) → PR8 → PR9 → PR10 → PR11 → PR12 → PR13–PR16 (parallélisables) → PR17 → PR18 → PR19 → PR20 → PR21–PR23 (parallélisables) → PR25`.

Feedback rapide possible après PR5–PR7 (lecture seule visible).

> **État transitoire PR5–PR7 (pré-batch)** : entre merge PR5–PR7 et exécution du batch reset, toutes les CT ont `te.mode: readonly` (migration Sqitch conservatrice). P1 (exploration TE readonly + saisie CAE/ECI) s'applique aux CT engagées ; P2 (démarrage TE en write) **ne s'applique qu'après le batch** pour les CT non engagées. Ne pas lever le feature flag avant le batch (cf. [checklist ops](#déploiement-initialisation-en-deux-temps)).

### PR1 — Schéma preferences + migration

- Schéma Zod `ReferentielPreference` / `ReferentielPreferenceTE` (`collectivite-preferences.schema.ts`).
- Migration Sqitch (mapping conservateur, cf. [Déploiement](#déploiement-initialisation-en-deux-temps)).

### PR2 — Jalons snapshot

- Jalons `pre_switch_te` / `post_switch_te` dans `SnapshotJalonEnum` + `LIST_DEFAULT_JALONS`.

### PR3 — Dérivation des préférences

- `deriveReferentielPreferences(criteria)` pure + extension `ResetDisplayPreferencesService`.
- Tests unitaires dérivation.

### PR4 — Mode référentiel + guard backend

- `CollectiviteReferentielModeService` + `ReferentielModeGuard`.
- Tests e2e guard minimal.

### PR5 — UI bandeaux

- Bandeau si `mode !== 'write'`.
- Feature flag `is-referentiel-te-enabled`.

### PR6 — Nav EDL + archives

- Nav EDL selon `display` ; référentiels `archived` affichés avec le libellé « (archivé) », masqués seulement s'ils sont vides (`display: false`).
- Lien « Consulter mes anciens référentiels » sur TdB EDL.

### PR7 — UI lecture seule (édition)

- Désactiver contrôles d'édition côté app (référentiel et plans) lorsque `mode !== 'write'`.
- Filtrer les listes de sélection de mesures référentielles (`MesuresReferentielsDropdown`, modale « mesures liées » d'une fiche) pour n'afficher que les mesures dont le référentiel est en `write` (`canMutateReferentielData`) ; désactiver le CTA de liaison côté fiche et côté action si aucune mesure n'est sélectionnable.

### PR8 — Service de bascule (squelette)

- `SwitchToTeService` (Result ADR 0012) ; endpoint `referentiels.switchToTe` implémenté, **non exposé prod**.
- Guards permissions + idempotence : cf. [Guards](#guards).

### PR9 — Guards COT/demande/audit

- Guards COT actif et demande/audit en cours : cf. [Guards](#guards).

### PR10 — Snapshots pré-bascule

- `CreatePreSwitchSnapshotsService` : un snapshot `pre-switch-te` par ref. CAE/ECI en `mode: write` (score courant + `personnalisation_reponses` figés) ; écritures séquentielles, `tx?` propagé, `Result<ScoreSnapshot[], SwitchToTeError>`.
- Extension `SnapshotsService` (jalon `PRE_SWITCH_TE`, ref `pre-switch-te`, nom « État pré-bascule Climat Ressources »).
- Erreur typée `PRE_SWITCH_SNAPSHOT_FAILED` (`INTERNAL_SERVER_ERROR`) dans `switch-to-te.errors.ts`.
- Service isolé, testé en e2e (cae seul, cae + eci, eci ignoré, idempotence) ; **non branché** dans `switchToTe()` avant PR18.
- Cas ref. `archived` participant à la fusion : cf. [Snapshots](#snapshots) (PR17/PR18).

### PR11 — Snapshots sur refs archivées

- Logique `list` / `listWithScores` / `getCurrent` archivés : cf. [Snapshots](#snapshots).
- `SnapshotsService.get` reste inchangé (méthode partagée) ; ajouter `SnapshotsService.getCurrent` pour la politique `archived` (`pre-switch-te`).
- Filtrage `COURANT` factorisé dans `ListSnapshotsService` via méthode privée commune (sans duplication `list`/`listWithScores`).
- Détail d'implémentation : `doc/plans/2026-06-11-006-feat-bascule-referentiel-te-pr11-plan.md`.

### PR12 — Fusion statuts

- `mergeStatuts` + tests (cf. [Annexe A — mergeStatuts](#a--algorithmes-de-fusion)). PR la plus volumineuse du lot migration — ne pas fragmenter.

### PR13 — Fusion explications

- `mergeCommentaires` + tests (cf. [Annexe A — mergeCommentaires](#a--algorithmes-de-fusion)).

### PR14 — Fusion pilotes

- `mergePilotes` + tests (cf. [Annexe A — pilotes/services](#a--algorithmes-de-fusion)).

### PR15 — Fusion services

- Correctif Drizzle `action-service.table.ts` : PK `(collectivite_id, action_id, service_tag_id)` (aujourd'hui PK 2 colonnes en Drizzle vs 3 en SQL) — prérequis aux inserts multi-services.
- `mergeServices` + tests (cf. [Annexe A — pilotes/services](#a--algorithmes-de-fusion)).

### PR16 — Fusion liens fiches plan d'action

- `mergeFicheActionLinks` + tests (cf. [Annexe A — liens FA](#a--algorithmes-de-fusion)).

### PR17 — Orchestration migration données

- `MigrateCollectiviteDataService` — branche les merge rules PR13–PR16.

### PR18 — Bascule bout-en-bout

- Transaction unique sur les **données sources** : snapshots `pre-switch-te` → migration `te_<id>` → prefs + `te.populatedFromCaeEci` (en dernier). Rollback total sur échec.
- **Après commit, hors transaction** : recalcul `score-courant` TE + snapshot `post-switch-te` via `SnapshotsService.computeAndUpsert` (pattern `upsertActionStatuts`) — pas d'écriture directe `client_scores` depuis `ScoresService` ; aucune modification du scoring. Cf. [Flux de bascule](#flux-de-bascule).
- **Exposition prod** de `referentiels.switchToTe`.
- Détail : `doc/plans/2026-06-11-013-feat-bascule-referentiel-te-pr18-plan.md`.

### PR19 — UI bascule (CTA)

- CTA si `te.mode === 'readonly'` et CT éligible ; masqué si non engagée.
- CTA disabled + message explicite si COT actif ou demande d'audit en cours ou audit en cours :
  - **COT actif** : « Un COT est actif pour votre collectivité. Vous devez clôturez l'audit final avant de réaliser la bascule. ».
  - **Demande d'audit en cours** : « Une demande d'audit est en cours sur {ref}. Attendez la fin de l'audit avant de basculer. » + lien vers la page labellisation concernée
  - **Audit en cours** : « Un audit est ouvert sur {ref}. Terminez-le avant de basculer. » + lien vers la page labellisation concernée.
- Format : message inline sous le CTA (ou bandeau si CTA masqué) ; `aria-describedby` pour accessibilité.

### PR20 — UI bascule (modale)

- Modale irréversible structurée en deux sections :
  - **Seront migrés vers TE** : statuts, explications (avec traçabilité source), pilotes, services, liens fiches plan d'action.
  - **Ne seront pas migrés** : fils de discussion (historique consultable sur les archives CAE/ECI jusqu'au débranchement complet des anciens référentiels), preuves (fichiers conservés en bibliothèque — réaffectation manuelle aux mesures TE).
- Liens contextuels : export snapshot `pre-switch-te` (personnalisations), bibliothèque de preuves.

### PR21 — Post-bascule personnalisations

- Exclure réf. `archived` de `list-personnalisation-questions` ; retirer boutons questions archivés ; page Personnalisation TE seule.

### PR22 — Post-bascule snapshots UI

- UI snapshots archivés et évolution TE : cf. [Snapshots](#snapshots).
- Masquer le CTA « Figer l'état des lieux » sur refs archivées.

### PR23 — Export personnalisations

- Feuille `personnalisation_reponses` du snapshot ; mode comparaison 2 colonnes par jalon.

### PR25 — Nettoyage

- Supprimer `ResetDisplayPreferencesService` ; retirer `affichage-referentiels.page.tsx` si obsolète.

**Critères de done PR25** (tous requis) :

- Batch `resetAllCollectivitesDisplayPreferences` exécuté sur 100 % des CT.
- Feature flag `is-referentiel-te-enabled` à 100 %.
- ≥ 14 jours sans incident bloquant sur la bascule en prod.
- Logique `deriveReferentielPreferences` conservée pour l'initialisation des nouvelles CT (hors service batch supprimé).

**Dépendances externes** : feature flag `is-referentiel-te-enabled` ; table `action_origine` à jour (import référentiel TE).

---

## Annexes

### A — Algorithmes de fusion

#### `mergeStatuts`

La bascule produit des statuts TE **cohérents avec le pipeline de scoring**, en tenant compte de la personnalisation CAE/ECI au moment T.

**Principe** : déléguer à `ScoresService` (`getRatioFromOrigineActions`, `getScoreFromOrigineActionsAndRatio`) ; le filtrage `non concerne` reste dans `mergeStatuts` (pas de logique migration dans `ScoresService`).

**Orchestration amont (PR12)** — avant d'appeler `getRatioFromOrigineActions` / `getScoreFromOrigineActionsAndRatio`, construire pour chaque action TE la **liste de ses actions sources CAE/ECI avec score** (`CorrelatedActionWithScore[]`) :

Chaque entrée = une ligne `action_origine` (identifiant source, référentiel, pondération, nom) + le **score figé** sur cette action dans le snapshot `pre-switch-te` de son référentiel d'origine (`pointReferentiel`, avancement fait/programme/pas fait, etc.).

1. Lire les snapshots `pre-switch-te` créés par `CreatePreSwitchSnapshotsService` (un par ref. CAE/ECI en `mode: write`) — **injectés en mémoire** par l'orchestrateur (`createPreSwitchSnapshots` → `mergeStatuts`), sans re-read DB (cohérence transactionnelle PR18).
2. Recalculer uniquement le score TE (`computeScoreForCollectivite('te')`) pour les potentiels personnalisés.
3. Pour chaque action TE, attacher le score source depuis le snapshot figé injecté, puis passer la liste à `getRatioFromOrigineActions` puis `getScoreFromOrigineActionsAndRatio`.

> Ne pas réutiliser directement `computeScoreFromReferentielsOrigine` (privée, pipeline projection lecture seule) — la bascule persiste des statuts, pas une projection à la volée.

Pour chaque action TE avec correspondance d'origine :

1. Lire les scores sources depuis les snapshots `pre-switch-te` ; filtrer sources `concerne = false` ; appliquer arbre TE avec **personnalisation courante** ; projeter via pondération d'origine.
2. Dériver triplet `[fait, programme, pas_fait]` depuis points projetés.
3. **Post-traitement TE** : arrondi à l'inférieur au pas de 5 % pour triplets mixtes (`fait` et `programme` → multiple de 5 % immédiatement inférieur ; ex. 74 % → 70 %) ; `pas_fait = 1 - fait - programme` ; triplet pur → statut discret.
4. Persister : triplet pur → `fait`/`programme`/`pas_fait` ; mixte → `detaille` ; aucune source concernée → `non_renseigne` + `concerne = false` (action TE active) ou `non_renseigne` + `concerne = true` (action TE désactivée) ; sources concernées sans avancement → `non_renseigne` + `concerne = true`.

> Statut UI « non concerné » = `avancement = non_renseigne` + `concerne = false` (cf. `actionStatutCreateToActionStatutInDatabase`).

**Action TE désactivée le jour de la bascule** (personnalisation, ex. question sans réponse) : elle est reprise comme une action active. Tant qu'elle reste désactivée, le statut repris ne pèse pas dans le score ; si elle s'active plus tard (la collectivité répond à la question), le statut repris apparaît. Son potentiel personnalisé valant 0, la projection s'appuie sur ses points référentiel (le triplet est un rapport, il n'en dépend pas).

**Jamais de statut repris**, que l'action TE soit active ou désactivée : tâche, sous-mesure porteuse de tâches, sous-mesure à score calculé (`exprScore`).

| Cas | Résultat |
|---|---|
| 1→1 discret, `ponderation = 1` | Copie directe si triplet pur |
| 1→1 `detaille` | Projection + arrondi inférieur pas 5 % |
| N→1 pondérations hétérogènes | Pipeline + arrondi si mixte |
| Source(s) `non concerne` | Ignorées ; projection sur `concerne = true` uniquement |
| 1 source `fait` + 1 `non concerne` | Équivalent 1→1 sur la source concernée |
| Fusion CAE + ECI → même TE | Toutes sources concernées via `action_origine` |
| Toutes sources `non concerne` (ou absentes), action TE active | `non_renseigne` + `concerne = false` |
| Toutes sources `non concerne` (ou absentes), action TE désactivée à la bascule | `non_renseigne` + `concerne = true` : une action désactivée par la personnalisation est déjà non concernée pour le score ; écrire « non concerné » la laisserait bloquée en « non concerné » une fois activée |
| Action TE native | Pas de statut migré |
| Action TE désactivée à la bascule | Même projection qu'une action active, sur les points référentiel |
| Tâche, sous-mesure porteuse de tâches ou à `exprScore` | Pas de statut migré, même si aucune source n'est concernée |
| `detaille_a_la_tache` source | Conversion proportion tâches → arrondi ou discret |

#### `mergeCommentaires`

Format par bloc : `{origine_action_id} - {titre} - {score} {explication}`

- Un bloc par source concernée, ordre CAE puis ECI ; sources `non concerne` ignorées.
- 1→1 sans texte source : pas de ligne TE.
- Préfixe explicatif + blocs concaténés.
- Action TE passée en « non concerné » par `mergeStatuts` sans commentaire fusionné : préfixe explicatif, puis une phrase indiquant que le statut vient de la bascule (sous-mesures ou tâches correspondantes non concernées, désactivées par la personnalisation ou non reprises), puis la liste des anciennes sous-mesures ou tâches (`{origine_action_id} - {titre}`, CAE puis ECI). Ne s'applique qu'aux bascules faites après son introduction ; le rattrapage `repairSwitchToTeStatuts` n'ajoute pas de mention.

Exemple :

```
Les textes ci-après et les statuts associés sont issus de la bascule depuis les anciens référentiels CAE et/ou ECi. Ils sont à actualiser pour répondre à l'actuelle sous-mesure.

cae_1.2.3 - Définir et mettre en oeuvre la stratégie de prévention et de gestion des déchets - 42 % FAIT
<texte associé à cae_1.2.3>

eci_4.1 -  Connaître les coûts de la gestion des déchets pour maîtriser les dépenses publiques - FAIT
<texte associé à eci_4.1>
```

#### Pilotes et services

Saisie uniquement au niveau mesure (`ActionTypeEnum.ACTION`). Correspondances d'origine à granularité variable → consolidation sur la **mesure TE** parente.

Pour chaque mesure TE `te_m` : lister correspondances sur `te_m` et descendants ; exclure `non concerne` ; remonter à mesure ancêtre source ; collecter pilotes/services ; fusionner CAE+ECI ; dédupliquer (`user_id`/`tag_id`, `service_tag_id`) ; insérer sur `te_m` uniquement.

Les mesures TE désactivées le jour de la bascule reçoivent aussi leurs pilotes et services (une mesure et sa mesure alternative reçoivent donc les mêmes).

Fonctions pures : `mergePilotes`, `mergeServices`.

#### Liens fiches plan d'action

| Granularité source | Cible TE |
|---|---|
| Mesure | Mesure TE (correspondance mesure → mesure) |
| Sous-mesure + correspondance directe | Sous-mesure TE |
| Sous-mesure sans correspondance directe | Remontée mesure TE parente |

Les cibles TE désactivées le jour de la bascule reçoivent aussi le lien. La résolution est l'union de deux passes du tableau ci-dessus : l'une limitée aux cibles actives, l'autre sans filtre d'activation. Une fiche se retrouve ainsi liée à la mesure et à sa mesure alternative ; et quand seule la sous-mesure TE directe est désactivée, le lien vers la mesure parente active est conservé en plus du lien vers la sous-mesure.

Dédupliquer sur `(fiche_id, te_action_id)`. Fonction pure : `mergeFicheActionLinks`.

### B — Stratégie de tests

Un bon test vérifie le **comportement externe** (entrée → sortie) sans se coupler aux détails d'implémentation.

| Module | Type | Cas clés |
|---|---|---|
| `deriveReferentielPreferences` | Unitaire | CT avec/sans ref. engagé ; post-bascule figée ; archived visible si `superficiel`, masqué si `vide` |
| `mergeStatuts` / `mergeCommentaires` | Unitaire | Cf. [Annexe A](#a--algorithmes-de-fusion) ; cohérence statut ↔ score PR18 |
| `mergePilotes` / `mergeServices` | Unitaire pur | Mapping hétérogène (`cae_6.1.3.4.3 + eci_3.3.1.3 → te_6.1.4.4`) ; dédup |
| `mergeFicheActionLinks` | Unitaire pur | Mesure→mesure ; sous-mesure direct ; fallback parente ; dédup |
| `ReferentielModeGuard` | e2e backend | Mutation refusée si `readonly` / `archived` |
| `SwitchToTeService` guards | e2e backend | COT, audit en cours, double bascule, permissions |
| Bascule complète | e2e backend | Snapshots pre/post, scores cohérents, prefs mises à jour ; **jeu de données** : CT max charge connue (1377 statuts CAE) — durée transaction < `statement_timeout` (30 s)
| `list` / `getCurrent` archivés | e2e backend | Cf. [Snapshots](#snapshots) |
| UI post-bascule | e2e Playwright | Archives sans score courant ; TE avec état initial + courant |
| Bandeaux + nav + modale | e2e Playwright | Modes, lien archives |
| Export personnalisations | e2e backend | Feuille snapshot, comparaison 2 colonnes |

**Références existantes** : `action-access-rights.spec.ts`, `snapshots.router.e2e-spec.ts`, `export-score-comparison.controller.e2e-spec.ts`, `request-labellisation-audit-cot.spec.ts`, `scores.service.spec.ts` (`computeScoreFromReferentielsOrigine`), `action-origine.table.ts`.

### C — Hors périmètre

- Affectation des preuves aux mesures TE — récupération manuelle via bibliothèque.
- Migration des réponses de personnalisation vers TE.
- Migration des fils de discussion vers TE.
- Bascule automatique ; retour arrière après bascule.
- Version de référentiel par collectivité.
- Suppression définitive des données CAE/ECI.

### D — Risques

| Risque | Impact | Mitigation |
|---|---|---|
| Transaction volumineuse (timeout DB) | Bascule partielle | **Risque accepté** (juin 2026) : benchmark snapshots — CT la plus chargée connue (1377 statuts CAE) → ~1,5 s sur instance test ≥ 2× plus petite que prod ; bascule ponctuelle (1 CT, pas de pic simultané). Mitigation : rollback total ; `populatedFromCaeEci` écrit en dernier. **Validation PR18** : e2e bascule complète sur cette CT + mesure durée merge/écritures statuts TE.
| Fusion N→1 ambiguë | Statut ≠ score | Pipeline `ScoresService` + arrondi 5 % ; tests exhaustifs |
| Dédup liens fiches | Doublons / pertes | Tests fusion CAE+ECI, fallback sous-mesure |
| Correspondances hétérogènes (pilotes) | Manquants / doublons | Tests remontée mesure ancêtre |
| URL directe sur archivé | Édition malgré archivage | `ReferentielModeGuard` backend |
| Discussions non migrées | Fils ouverts restent sur CAE/ECI archivés | Décision produit : pas de migration TE ; historique consultable jusqu'au débranchement complet ; message modale |

### E — Questions ouvertes

1. **Emplacement CTA bascule** : TdB EDL vs page TE.
2. **COT** : en attente de confirmation de la manière de considérer les CT avec COT actif vs CT avec audit COT final validé.
3. **Conditions d'évaluation du remplissage** : faire éventuellement évoluer `shouldDisplayReferentielByCriteria` afin de pouvoir gérer des règles/paliers différents entre CAE et ECI afin d'alléger la navigation pour les collectivités qui ne sont engagées que dans l'un des référentiels.

### F — Références

**Origine** : ticket interne + cadrage session (juin 2026).

| Domaine | Fichiers |
|---|---|
| Préférences collectivité | `packages/domain/src/collectivites/collectivite-preferences.schema.ts` |
| Correspondances d'origine | `action_origine`, `import-referentiel.service.ts` (`parseActionsOrigine`) |
| Scoring projection origine | `scores.service.ts` (`computeScoreFromReferentielsOrigine`) |
| Snapshots | `snapshots.service.ts`, `snapshot-jalon.enum.ts` |
| COT / audit | `request-labellisation.rules.ts`, `start-new-audit-cycle.rules.ts` |
| Export comparaison | `export-score-comparison.service.ts`, `load-score-comparison.service.ts` |
| Feature flag TE | `packages/domain/src/utils/feature-flags.ts` |
| Règle remplissage | `compute-referentiel-display.rules.ts`, `reset-display-preferences.service.ts` |

**ADR** : `doc/adr/0012-pattern-result.md`
