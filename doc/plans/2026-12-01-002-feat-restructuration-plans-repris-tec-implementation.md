# Restructuration des plans repris de T&C — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ranger les fiches des plans repris de Territoires & Climat dans les axes du document « programme d'actions », remplir leurs champs vides, leurs secteurs et leur numéro, en traçant chaque plan traité.

**Architecture:** Un cas d'usage backend en deux temps. « Proposer » lit le document du dossier avec le pipeline de l'import IA, rapproche le brouillon des fiches existantes et enregistre une proposition, sans rien écrire dans le plan. « Appliquer » relit la proposition, rejoue les gardes et écrit en une transaction, sans appel au modèle. Une file BullMQ dédiée porte « proposer » ; des mutations `serviceRoleProcedure` lancent les lots.

**Tech Stack:** NestJS 11, tRPC, Drizzle, BullMQ, sqitch, Vitest. Modèle : Albert, par `LlmService`.

**Spec:** `doc/plans/2026-12-01-001-feat-restructuration-plans-repris-tec-plan.md`

## Global Constraints

- Seuls les plans `axe.source = 'reprise_tec'` sont traités. Aucune fiche n'est créée, aucune sous-action non plus.
- Un plan touché depuis l'import n'est jamais écrit ; la règle est rejouée dans la transaction d'écriture.
- Aucun champ déjà rempli n'est écrasé. Une attribution de secteurs `manuelle` n'est jamais remplacée.
- Le libellé saisi dans T&C n'est pas réécrit : le numéro est seulement ajouté devant.
- « Proposer » n'écrit rien dans le plan. « Appliquer » n'appelle jamais le modèle.
- Pas de nouvelle étape dans le pipeline de l'import IA, pas de changement de son comportement.
- Les tests automatisés gardent un faux LLM (voir `ai-plan-import.full-flow.e2e-spec.ts`). Aucun spec n'atteint Albert ni Gemini.
- Écritures au nom du compte système de la reprise : `00000000-0000-0000-0000-000000000001`.
- Seuil d'enrichissement : `CONSOLIDATION_SCORE_THRESHOLD` (90) de `pipeline/consolidate-actions/select-low-score-actions.ts`. Seuil de plan : 0,6, à recaler à la tâche 11.
- Plafond de fichier : `AI_PLAN_IMPORT_MAX_SOURCE_BYTES` (25 Mo).
- Conventions ADR 0003 : fichiers en kebab-case, métier en français, code en anglais, verbe en tête, `Result` plutôt qu'exception. Vérifier les types par `nx typecheck backend --skip-sync`, jamais par un `tsc` improvisé.
- Pas de cosignature Claude dans les commits. Messages de commit courts.

## Review Focus

1. **Plan touché entre « proposer » et « appliquer »** (un agent renomme une fiche entre-temps) : rien n'est écrit, la ligne passe à `ecartee` / `plan_touche`. Test : tâche 8.
2. **Deux fiches de même titre dans un plan** (118 cas en prod) : aucune des deux n'est déplacée ni enrichie. Test : tâche 5.
3. **Champ déjà rempli ou secteurs saisis à la main** : la valeur reste, seuls les champs vides sont écrits. Test : tâche 8.
4. **Action du document sans fiche, axe sans aucune fiche rapprochée** : pas de fiche créée, pas d'axe vide créé. Test : tâche 6.
5. **Plan relancé alors qu'il est déjà appliqué, ou job rejoué après un arrêt du processus** : pas de seconde application, pas d'axes en double. Test : tâches 1 et 8.

## Structure des fichiers

```
apps/backend/src/plans/plans/restructure-plan/
  restructure-plan.module.ts
  restructure-plan.router.ts
  restructure-plan.queue.ts
  restructure-plan.constants.ts
  restructure-plan.errors.ts
  README.md
  models/plan-restructuration.ts            statuts, motifs, schémas zod de la proposition et de « avant »
  models/plan-restructuration.table.ts
  plan-restructuration.repository.ts
  select-plan-document/                     quel fichier lire (règle pure + lecture en base)
  detect-plan-touche/                       la règle « plan touché » en SQL
  match-fiches/                             rapprochement brouillon ↔ fiches (règle pure)
  build-proposition/                        décision par fiche (règle pure)
  propose-restructuration/                  service + worker
  apply-restructuration/                    service + écriture
  revert-restructuration/                   annulation
data_layer/sqitch/{deploy,revert,verify}/plan_action/plan_restructuration.sql
```

Modifiés : `plans.module.ts` (import du module), `adapters/normalize-plan-labels.ts` (export du numéro), `generate-import-draft/generate-generic-import.service.ts` (lecture du document extraite), `fiche-secteurs/fiche-secteurs-attribution.repository.ts` (remplacement d'une ligne `indisponible`), le routeur tRPC racine.

---

### Task 1 : Table de trace et dépôt

**Files:**
- Create: `data_layer/sqitch/deploy/plan_action/plan_restructuration.sql`, `revert/…`, `verify/…` ; ligne dans `data_layer/sqitch/sqitch.plan` (requires `plan_action/plan_indicateur_ordre`)
- Create: `apps/backend/src/plans/plans/restructure-plan/models/plan-restructuration.ts`, `models/plan-restructuration.table.ts`, `plan-restructuration.repository.ts`
- Test: `plan-restructuration.repository.e2e-spec.ts`

**Interfaces:**
- Produces:

```ts
export const planRestructurationStatusValues = ['en_file', 'proposee', 'a_relire', 'appliquee', 'ecartee', 'echec', 'annulee'] as const;
export const planRestructurationMotifValues = ['plan_touche', 'sans_demarche', 'sans_document', 'format_non_lu', 'document_trop_gros', 'lecture_impossible', 'erreur_modele', 'seuil_non_atteint'] as const;
export type PlanRestructurationStatus = (typeof planRestructurationStatusValues)[number];
export type PlanRestructurationMotif = (typeof planRestructurationMotifValues)[number];

export type PlanDocumentOrigin = 'case_programme' | 'case_global' | 'additionnel_programme' | 'additionnel_tableur' | 'additionnel_pcaet';
export type FicheMatchKind = 'numero' | 'titre_exact' | 'titre_proche' | 'ambigu' | 'aucun';

export type PropositionFiche = {
  ficheId: number;
  match: FicheMatchKind;
  actionIndex: number | null;   // index dans `actions`
  axisPath: string[];           // [] : la fiche reste à la racine
  titre: string | null;         // titre numéroté, null : inchangé
  enrich: boolean;
};
export type PlanRestructurationProposition = {
  version: 1;
  document: { origin: PlanDocumentOrigin; fichierId: number; filename: string };
  actions: ExtractedAction[];   // brouillon après normalizeExtractedActions
  fiches: PropositionFiche[];
  stats: { fiches: number; rapprochees: number; actionsSansFiche: number; coverage: number };
};
export type AvantFiche = {
  ficheId: number;
  titre: string | null;
  axeIds: number[];
  filledFields: string[];       // clés de UpdateFicheInput écrites
  secteurs: { origine: string; secteurs: string[] } | null;  // null : pas de ligne avant
  secteursEcrits: boolean;
};
export type StructureAppliquee = { axes: { id: number; path: string[] }[] };
```

- Table `public.plan_restructuration` : `plan_id integer primary key references axe(id) on delete cascade`, `demarche_id integer references demarche(id) on delete set null`, `collectivite_id integer not null references collectivite(id) on delete cascade`, `status text not null`, `motif text`, `fichier_id integer`, `proposition jsonb`, `structure_appliquee jsonb`, `avant jsonb`, `fiches_rangees integer`, `fiches_enrichies integer`, `secteurs_poses integer`, `titres_numerotes integer`, `erreur text`, `created_at`, `proposed_at`, `applied_at`, `reverted_at` (timestamptz). RLS activée, aucune policy : seul le backend (service role) lit et écrit. Index sur `(status)` et `(demarche_id)`.
- `PlanRestructurationRepository` : `enqueue(plan: { planId; demarcheId; collectiviteId }, tx?): Promise<boolean>` (faux si une ligne existe dans un autre statut que `echec`, `ecartee`, `a_relire`, `annulee`), `get(planId, tx?)`, `saveProposition(planId, { status; motif; fichierId; proposition }, tx?)`, `markEcartee(planId, motif, tx?)`, `markEchec(planId, motif, erreur, tx?)`, `markAppliquee(planId, { structureAppliquee; avant; counts }, tx)` (pose `applied_at = clock_timestamp()`), `markAnnulee(planId, tx)`, `list({ status? })`.

- [ ] **Step 1 : écrire le spec en échec.** `enqueue` crée une ligne `en_file` ; un second `enqueue` sur une ligne `proposee` ou `appliquee` rend `false` et ne change rien ; sur une ligne `echec` il la remet `en_file` et vide `proposition`.
- [ ] **Step 2 :** `nx test backend 'plan-restructuration.repository'` → échec (table absente).
- [ ] **Step 3 :** écrire la migration (deploy, revert, verify), la table Drizzle, les schémas zod et le dépôt. Jouer `make db-migrate`, puis le revert et le verify à la main (`make db-migrate` ne joue que deploy).
- [ ] **Step 4 :** `nx test backend 'plan-restructuration.repository'` → vert.
- [ ] **Step 5 :** commit `feat(plans): table de trace des restructurations de plans repris`.

### Task 2 : Choix du document

**Files:**
- Create: `select-plan-document/select-plan-document.rules.ts`, `select-plan-document/list-plan-documents.repository.ts`
- Test: `select-plan-document/select-plan-document.rules.spec.ts`

**Interfaces:**
- Produces:

```ts
export type PlanDocumentCandidate = {
  fichierId: number; filename: string; hash: string;
  slot: 'pcaet_plan_actions' | 'pcaet_document_global' | 'additionnel';
  etape: 'amont' | 'aval'; sizeBytes: number | null;
};
export type SelectedPlanDocument = PlanDocumentCandidate & { origin: PlanDocumentOrigin };
export const selectPlanDocument = (candidates: PlanDocumentCandidate[]):
  Result<SelectedPlanDocument, 'sans_document' | 'format_non_lu' | 'document_trop_gros'>;
// ListPlanDocumentsRepository.listForDemarche(demarcheId, tx?): Promise<PlanDocumentCandidate[]>
```

- Ordre : case programme (aval avant amont) ; case PCAET global (aval avant amont) ; additionnel dont le nom contient le programme et qui est un PDF ; additionnel tableur dont le nom contient « action » ; additionnel PDF nommé PCAET. À rang égal, le plus gros fichier.
- Nom de programme (sur le nom sans accents, en minuscules) : `/plan.{0,4}action|programme.{0,4}action|fiches?.{0,3}action/`. Nom de PCAET : `/pcaet|plan climat|rapport final|dossier complet/`. Écartés des additionnels : `/delib|avis|synthese|avancement|bilan|qualite.{0,4}air/`.
- Formats lus : `pdf`, `xlsx`, `csv`, `docx`. Un candidat retenu au-dessus de 25 Mo rend `document_trop_gros` ; des candidats seulement en `xls`, `ods`, `zip`, `7z` rendent `format_non_lu`.
- Le dépôt lit `demarche_document`, `demarche_document_additional`, `labellisation.bibliotheque_fichier` et la taille dans `storage.objects` (`name = hash`, seau de `collectivite_bucket`).

- [ ] **Step 1 : spec en échec**, un cas par ligne :
  - case programme aval et amont → aval, `case_programme` ;
  - case global seule → `case_global` ;
  - additionnels `GrandChatelleraultPland'actionadopté.pdf` et `Diagnostic.pdf` → le premier, `additionnel_programme` ;
  - additionnels `CCDombes_DELIB-23261_ApprobationProgrammeAction.pdf` (300 Ko) et `CCDombes_PCAET_FichesActions.pdf` (4 Mo) → le second ;
  - additionnel `20220919_PCAET CCAM_Plan d'Actions_V2.xlsx` seul → `additionnel_tableur` ;
  - additionnel `PCAET_complet.pdf` de 30 Mo → `document_trop_gros` ;
  - additionnel `Programme d'action PCAET.zip` seul → `format_non_lu` ;
  - aucun candidat → `sans_document`.
- [ ] **Step 2 :** `nx test backend 'select-plan-document.rules.spec'` → échec.
- [ ] **Step 3 :** implémenter la règle et le dépôt.
- [ ] **Step 4 :** même commande → vert.
- [ ] **Step 5 :** commit `feat(plans): choix du document à relire pour un plan repris`.

### Task 3 : Règle « plan touché »

**Files:**
- Create: `detect-plan-touche/plan-touche.repository.ts`
- Test: `detect-plan-touche/plan-touche.repository.e2e-spec.ts`

**Interfaces:**
- Produces: `PlanToucheRepository.isTouched(planId: number, since: { reference: Date; actorId: string; knownAxeIds: number[] }, tx?): Promise<boolean>`
- Avant application : `reference` = `axe.created_at` du plan + 15 minutes, `knownAxeIds = []`. Après application (annulation) : `reference` = `applied_at`, `knownAxeIds` = les axes créés.

Un plan est touché si l'une de ces conditions est vraie :
1. la ligne du plan a `modified_by` non nul et différent de `actorId`, ou `modified_at > reference` ;
2. un axe du plan (`axe.plan = planId`, hors racine) n'est pas dans `knownAxeIds`, ou a été modifié après `reference` ;
3. une fiche liée à un axe du plan a `deleted`, ou `modified_by` non nul et différent de `actorId`, ou `modified_at > reference` ;
4. une fiche du plan est aussi liée à un axe d'un autre plan.

Les `created_at` des fiches reprises sont ceux de T&C : ne jamais s'en servir.

- [ ] **Step 1 : spec e2e en échec.** Fixture : un plan `source = 'reprise_tec'` et trois fiches à la racine, `modified_by` nul. Non touché tel quel ; touché après chacune de ces actions, une par test : renommer le plan par `UpsertPlanService`, ajouter un sous-axe, modifier une fiche, supprimer une fiche, lier une fiche à un autre plan. Non touché quand le sous-axe ajouté est dans `knownAxeIds` et que les fiches ont été écrites par `actorId` avant `reference`.
- [ ] **Step 2 :** `nx test backend 'plan-touche.repository'` → échec.
- [ ] **Step 3 :** implémenter en une requête. Qualifier chaque colonne dans les `sql\`\`` (une interpolation brute perd le préfixe de table).
- [ ] **Step 4 :** même commande → vert.
- [ ] **Step 5 :** commit `feat(plans): détection d'un plan repris touché depuis l'import`.

### Task 4 : Briques communes sorties de l'import IA

**Files:**
- Modify: `apps/backend/src/plans/ai-plan-import/adapters/normalize-plan-labels.ts`
- Create: `apps/backend/src/plans/ai-plan-import/pipeline/read-document/read-import-source.ts`
- Modify: `apps/backend/src/plans/ai-plan-import/generate-import-draft/generate-generic-import.service.ts:148-158`
- Modify: `apps/backend/src/plans/fiches/fiche-secteurs/fiche-secteurs-attribution.repository.ts`
- Test: `adapters/normalize-plan-labels.spec.ts`, `fiche-secteurs/fiche-secteurs-attribution.repository.e2e-spec.ts` (à créer s'il n'existe pas)

**Interfaces:**
- Produces:

```ts
// normalize-plan-labels.ts
export const extractTitleNumber = (titre: string): string | null; // « Fiche n°12 : X » → '12', « 2.1.3. X » → '2.1.3', « 10 bornes » → null

// read-import-source.ts
export const readImportSource = (
  llm: LlmService, source: { buffer: Buffer; mimeType: string }
): Promise<Result<ReadDocument, ReadDocumentError>>; // OCR par buildLlmOcrPage, plafond AI_PLAN_IMPORT_MAX_OCR_PAGES

// fiche-secteurs-attribution.repository.ts
async setFromImportIaIfUnset(
  input: { ficheId: number; secteurs: SecteurReglementaire[]; justification: string; modifiedBy: string },
  tx?: Transaction
): Promise<boolean>; // écrit si aucune ligne, ou si la ligne est `indisponible` ; faux sinon
```

- `normalizeTitleNumber` s'appuie sur `extractTitleNumber` : un seul endroit lit le numéro.
- `generate-generic-import.service.ts` appelle `readImportSource` à la place du bloc `buildLlmOcrPage` + `readDocument`. Comportement inchangé.

- [ ] **Step 1 : specs en échec.** `extractTitleNumber` sur les cinq formes du commentaire de `TITLE_NUMBER`, plus « 2-roues en libre service » → `null`. `setFromImportIaIfUnset` : écrit sur une fiche sans ligne ; remplace une ligne `indisponible` (origine `import_ia`, méthode `IMPORT_IA_METHODE`) ; ne touche ni `manuelle` ni `automatique`.
- [ ] **Step 2 :** `nx test backend 'normalize-plan-labels'` et `nx test backend 'fiche-secteurs-attribution.repository'` → échec.
- [ ] **Step 3 :** implémenter les trois briques.
- [ ] **Step 4 :** les deux commandes, plus `nx test backend 'generate-import-draft'` et `nx test backend 'ai-plan-import.full-flow'` → vert, sans spec modifié côté import. Ne pas lancer ce dernier pendant un import manuel local : il efface les jobs de la collectivité 1.
- [ ] **Step 5 :** commit `refactor(plans): briques de l'import IA réutilisables hors import`.

### Task 5 : Rapprochement des fiches

**Files:**
- Create: `match-fiches/match-fiches.rules.ts`
- Test: `match-fiches/match-fiches.rules.spec.ts`

**Interfaces:**
- Consumes: `extractTitleNumber`, `stripTitleNumber` (`adapters/normalize-plan-labels`), `titlesMatch` (`pipeline/extract-actions/similar-titles`), `normalizeTitle` (`pipeline/extract-actions/merge-chunk-actions`).
- Produces: `matchFiches(fiches: { id: number; titre: string | null }[], actions: { titre: string }[]): { ficheId: number; match: FicheMatchKind; actionIndex: number | null }[]`

Trois passes, chacune sur ce que la précédente a laissé. Dans une passe, un couple est retenu seulement s'il est unique dans les deux sens parmi les éléments restants.
1. **Numéro** : même `extractTitleNumber`, et les titres sans numéro se ressemblent (`titlesMatch`).
2. **Titre exact** : même `normalizeTitle(stripTitleNumber(titre))`.
3. **Titre proche** : `titlesMatch` sur les titres sans numéro.

Une fiche qui a plusieurs candidats à la dernière passe, ou qui partage son seul candidat avec une autre fiche, est `ambigu`. Sans candidat : `aucun`.

- [ ] **Step 1 : spec en échec.**
  - fiche « 2.1 Rénover les écoles », actions « 2.1 Rénovation des écoles » et « 2.2 Rénover la mairie » → `numero`, action 0 ;
  - fiche « 3 Mobilités douces », action « 3 Gestion des déchets » → pas de rapprochement par numéro, `aucun` ;
  - fiche « Rénover les écoles », actions « 1.2 Rénover les écoles » et « 1.3 Rénover les écoles primaires » → `titre_exact`, action 0 ;
  - fiche « Développer les motorisations alternatives », action « 4 Développer les motorisations propres » → `titre_proche` ;
  - deux fiches « Animation du PCAET », une action « Animation du PCAET » → les deux `ambigu` ;
  - une fiche, deux actions de titres proches et aucune exacte → `ambigu` ;
  - fiche de titre `null` ou vide → `aucun` ;
  - une action n'est jamais rendue pour deux fiches (propriété vérifiée sur un jeu de 20 fiches).
- [ ] **Step 2 :** `nx test backend 'match-fiches.rules.spec'` → échec.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** même commande → vert.
- [ ] **Step 5 :** commit `feat(plans): rapprochement des fiches reprises avec les actions du document`.

### Task 6 : Construction de la proposition

**Files:**
- Create: `build-proposition/build-proposition.rules.ts`, `restructure-plan.constants.ts`
- Test: `build-proposition/build-proposition.rules.spec.ts`

**Interfaces:**
- Consumes: `matchFiches` (tâche 5), `axisPathOf`, `isPinnedAction` (`models/extracted-action`), `MAX_FICHE_TITLE_LENGTH`, `CONSOLIDATION_SCORE_THRESHOLD`.
- Produces:

```ts
export const RESTRUCTURE_PLAN_ACTOR_ID = '00000000-0000-0000-0000-000000000001';
export const RESTRUCTURATION_MIN_COVERAGE = 0.6;
export const ENRICHMENT_MIN_CONFIDENCE = CONSOLIDATION_SCORE_THRESHOLD;

export const buildProposition = (input: {
  document: PlanRestructurationProposition['document'];
  fiches: { id: number; titre: string | null }[];
  actions: ExtractedAction[];
}): { proposition: PlanRestructurationProposition; status: 'proposee' | 'a_relire'; motif: 'seuil_non_atteint' | null };
```

- `axisPath` = `axisPathOf(action)` pour une fiche rapprochée, `[]` sinon.
- `titre` : non nul seulement si la fiche n'a pas de numéro, si l'action en a un et si ce numéro n'est porté que par une action du brouillon. Valeur : `` `${numero} ${fiche.titre}` ``, coupée à `MAX_FICHE_TITLE_LENGTH`.
- `enrich` : fiche rapprochée, et action épinglée (`isPinnedAction`, lue par le code dans un tableur) ou `confidence.score >= ENRICHMENT_MIN_CONFIDENCE`. Une confiance `null` hors tableur ne suffit pas.
- `coverage` = fiches rapprochées / fiches. Sous `RESTRUCTURATION_MIN_COVERAGE`, ou sans aucune fiche : `a_relire`, `seuil_non_atteint`.

- [ ] **Step 1 : spec en échec.**
  - 10 fiches, 7 rapprochées → `proposee`, `coverage` 0,7 ; 5 rapprochées → `a_relire` ;
  - fiche « Rénover les écoles », action « 2.1 Rénover les écoles publiques » → `titre` « 2.1 Rénover les écoles » ;
  - fiche déjà numérotée → `titre` `null` ; numéro « 1 » porté par deux actions → `titre` `null` ;
  - action de confiance 89 → `enrich` faux, 90 → vrai, `null` → faux, action épinglée → vrai ;
  - action sans fiche : comptée dans `actionsSansFiche`, aucune entrée dans `fiches` ;
  - titre de 298 caractères + numéro « 12.3 » → 300 caractères au plus.
- [ ] **Step 2 :** `nx test backend 'build-proposition.rules.spec'` → échec.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** même commande → vert.
- [ ] **Step 5 :** commit `feat(plans): proposition de restructuration d'un plan repris`.

### Task 7 : « Proposer » — service, file, worker

**Files:**
- Create: `restructure-plan.queue.ts`, `restructure-plan.errors.ts`, `propose-restructuration/propose-restructuration.service.ts`, `propose-restructuration/propose-restructuration.worker.ts`, `restructure-plan.module.ts`
- Modify: `apps/backend/src/plans/plans/plans.module.ts` (import du module)
- Test: `propose-restructuration/propose-restructuration.service.e2e-spec.ts`

**Interfaces:**
- Consumes: tâches 1, 2, 3, 4, 6 ; `runImportPipeline`, `normalizeExtractedActions`, `DocumentStorageService.downloadDocument`, `CollectiviteBucketRepository.findBucketId`, `EffetAttenduService.getEffetAttendu`, `LlmService`.
- Produces:

```ts
export const PLAN_RESTRUCTURATION_QUEUE_NAME = 'plan_restructuration_proposal';
export type PlanRestructurationJobData = { planId: number; autoApply: boolean };
// restructure-plan.errors.ts
export type RestructurePlanError = 'PLAN_NOT_FOUND' | 'NOT_A_PLAN_REPRIS' | 'NOT_PROPOSED' | 'NOT_APPLIED' | 'PLAN_TOUCHED_SINCE_APPLY' | 'DATABASE_ERROR';
// ProposeRestructurationService.propose(planId: number): Promise<Result<{ status: PlanRestructurationStatus }, RestructurePlanError>>
```

Déroulé de `propose` :
1. lire le plan ; pas `reprise_tec` → erreur `NOT_A_PLAN_REPRIS` ; pas de ligne `demarche_plan_action` → `ecartee` / `sans_demarche` ;
2. `PlanToucheRepository.isTouched` → `ecartee` / `plan_touche` ;
3. `selectPlanDocument` → `ecartee` avec le motif rendu ;
4. télécharger, `readImportSource` ; échec → `ecartee` / `lecture_impossible` ;
5. `runImportPipeline(llm, { document, profile: PCAET, instructions: '', disabledFields: [], currentDate, withVerifications: true, withSousActions: false, withSecteurs: true, pauseOnQuestion: false, effetsAttendus })` ; `failed` → `echec` / `erreur_modele`, avec `describePipelineError` dans `erreur` ;
6. `normalizeExtractedActions(draft.actions)`, lire les fiches liées au plan (id, titre), `buildProposition`, `saveProposition`.

Worker : `@Processor(PLAN_RESTRUCTURATION_QUEUE_NAME, { concurrency: 1, lockDuration: AI_PLAN_IMPORT_LOCK_DURATION_MS })`, options de job `attempts: 1`. Avant de traiter, si un import IA d'utilisateur est en cours (`AiPlanImportJobRepository`, statuts en cours), le job repart dans 60 secondes (`job.moveToDelayed` puis `DelayedError`). Avec `autoApply`, une proposition `proposee` est appliquée dans la foulée (tâche 8).

- [ ] **Step 1 : spec e2e en échec**, avec un faux `LlmService` (même montage que `ai-plan-import.full-flow.e2e-spec.ts`) et un PDF de `__fixtures__` : plan repris de 4 fiches, document rangé dans la case programme. Attendu : ligne `proposee`, `proposition.fiches` de 4 entrées, aucun axe créé, `modified_at` des fiches inchangé. Deuxième cas : plan sans document → `ecartee` / `sans_document`, le faux LLM n'a reçu aucun appel. Troisième cas : fiche modifiée avant l'appel → `ecartee` / `plan_touche`.
- [ ] **Step 2 :** `nx test backend 'propose-restructuration.service'` → échec.
- [ ] **Step 3 :** implémenter service, file, worker et module (`BullModule.registerQueue`, comme `ai-plan-import.module.ts:71`).
- [ ] **Step 4 :** même commande → vert. Typecheck : `nx typecheck backend --skip-sync` (il écrase `dist/main` : relancer le conteneur backend ensuite).
- [ ] **Step 5 :** commit `feat(plans): proposition de restructuration par le pipeline d'import`.

### Task 8 : « Appliquer »

**Files:**
- Create: `apply-restructuration/apply-restructuration.service.ts`, `apply-restructuration/apply-restructuration.repository.ts`, `apply-restructuration/pick-empty-fields.rules.ts`
- Test: `apply-restructuration/pick-empty-fields.rules.spec.ts`, `apply-restructuration/apply-restructuration.service.e2e-spec.ts`

**Interfaces:**
- Consumes: tâches 1, 3, 4, 6 ; `extractedActionToImportActions` (`ai-plan-import/adapters`), `ResolveEntityService.resolveFicheEntities`, `importActionInputToUpdateFicheInput`, `ListFichesService.getFicheById({ ficheId }, { tx })`, `FicheActionRepository.applyUpdate`, `UpsertAxeRepository.create`, `buildRequesterUser`.
- Produces:

```ts
export const pickEmptyFields = (existing: FicheWithRelations, proposed: UpdateFicheInput): UpdateFicheInput;
// ApplyRestructurationService.apply(planId: number): Promise<Result<{ status: 'appliquee' | 'ecartee' }, RestructurePlanError>>
```

- `pickEmptyFields` ne garde de `proposed` que les champs vides dans `existing`. Vide : `null`, `undefined`, chaîne sans texte une fois les balises retirées, tableau vide. `titre` et `axes` n'en font pas partie : ils sont décidés par la proposition.
- `apply`, en une transaction (`TransactionManager.executeSingle`) :
  1. verrouiller la ligne `plan_restructuration` (`for update`) ; autre statut que `proposee` → erreur `NOT_PROPOSED`, rien n'est écrit ;
  2. `isTouched` → `markEcartee(planId, 'plan_touche')`, fin ;
  3. créer les axes des `axisPath` distincts, parents d'abord, sous le plan, un seul axe par chemin ;
  4. par fiche : `axes: [{ id }]` de son axe si `axisPath` n'est pas vide ; `titre` s'il est proposé ; si `enrich`, les champs de `pickEmptyFields` appliqué à la première entrée de `extractedActionToImportActions(action)` (l'action, sans ses sous-actions) passée par `importActionInputToUpdateFicheInput` ; écriture par `FicheActionRepository.applyUpdate` avec `user = buildRequesterUser(RESTRUCTURE_PLAN_ACTOR_ID)` ; si `enrich` et `action.secteurs` présent, `setFromImportIaIfUnset` ;
  5. inscrire les axes créés dans `reprise_tec.lignes_ecrites` (`table_cible = 'axe'`) quand `to_regclass('reprise_tec.lignes_ecrites')` n'est pas nul ;
  6. `markAppliquee` avec `structure_appliquee`, `avant` et les quatre comptes.
- Aucune notification aux pilotes n'est émise (on n'appelle pas `UpdateFicheService`).

- [ ] **Step 1 : specs en échec.**
  - `pickEmptyFields` : description `'<p></p>'` → remplie ; description `'<p>Texte</p>'` → gardée ; `pilotes: []` → remplis ; `pilotes` d'un élément → gardés ; `budgetPrevisionnel` `null` → rempli.
  - e2e, sur une proposition écrite à la main par `saveProposition` (pas de modèle) : 4 fiches, deux chemins d'axes dont un à deux niveaux, une fiche `aucun`. Attendu : 3 axes créés, 3 fiches déplacées et plus liées à la racine, la quatrième toujours à la racine ; titre numéroté sur la fiche prévue ; description remplie sur une fiche `enrich`, intacte sur une fiche qui en avait une ; ligne de secteurs `indisponible` passée à `import_ia`, ligne `manuelle` intacte ; `status = 'appliquee'`, `avant` de 3 entrées.
  - e2e, Review Focus 1 : modifier une fiche après `saveProposition` → `ecartee` / `plan_touche`, aucun axe créé.
  - e2e, Review Focus 5 : second `apply` sur le même plan → `NOT_PROPOSED`, toujours 3 axes.
- [ ] **Step 2 :** `nx test backend 'pick-empty-fields'` et `nx test backend 'apply-restructuration.service'` → échec.
- [ ] **Step 3 :** implémenter. Le compte `RESTRUCTURE_PLAN_ACTOR_ID` n'existe pas dans la base de test : le spec l'insère dans `auth.users` par la fixture des utilisateurs et le retire en fin de test.
- [ ] **Step 4 :** les deux commandes → vert.
- [ ] **Step 5 :** commit `feat(plans): application d'une restructuration proposée`.

### Task 9 : Annuler

**Files:**
- Create: `revert-restructuration/revert-restructuration.service.ts`
- Test: `revert-restructuration/revert-restructuration.service.e2e-spec.ts`

**Interfaces:**
- Consumes: tâches 1, 3, 8.
- Produces: `RevertRestructurationService.revert(planId: number): Promise<Result<void, RestructurePlanError>>`

En une transaction : statut `appliquee` exigé (`NOT_APPLIED` sinon) ; `isTouched` avec `reference = applied_at` et `knownAxeIds` = axes de `structure_appliquee` → erreur `PLAN_TOUCHED_SINCE_APPLY`, rien n'est défait ; sinon, par entrée de `avant` : remettre `titre`, les liens `axeIds`, vider les `filledFields`, remettre ou supprimer la ligne de secteurs si `secteursEcrits` ; supprimer les axes créés, enfants d'abord, et leurs lignes de `reprise_tec.lignes_ecrites` ; `markAnnulee`.

- [ ] **Step 1 : spec e2e en échec.** Appliquer (fixture de la tâche 8), annuler : fiches à la racine, titres d'origine, descriptions à nouveau vides, secteurs `indisponible`, zéro sous-axe, `status = 'annulee'`. Second cas : une fiche modifiée par un utilisateur après l'application → `PLAN_TOUCHED_SINCE_APPLY`, les axes sont toujours là.
- [ ] **Step 2 :** `nx test backend 'revert-restructuration.service'` → échec.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** même commande → vert.
- [ ] **Step 5 :** commit `feat(plans): annulation d'une restructuration appliquée`.

### Task 10 : Mutations de lancement et mode d'emploi

**Files:**
- Create: `restructure-plan.router.ts`, `README.md`
- Modify: le routeur des plans (`plans.router.ts`) pour brancher `restructurePlan`
- Test: `restructure-plan.router.e2e-spec.ts`

**Interfaces:**
- Consumes: tâches 1, 7, 8, 9.
- Produces, toutes en `serviceRoleProcedure` :

```ts
plans.restructurePlan.enqueue({ planIds?: number[]; limit?: number; autoApply?: boolean }) // → { enqueued: number[]; skipped: number[] }
plans.restructurePlan.apply({ planIds?: number[]; limit?: number })                        // → { appliquees: number[]; ecartees: number[] }
plans.restructurePlan.revert({ planId: number })
plans.restructurePlan.list({ status?: PlanRestructurationStatus })                        // → lignes sans `proposition` ni `avant`
```

- Sans `planIds`, `enqueue` prend les plans `reprise_tec` sans ligne, par identifiant croissant, `limit` au plus (défaut 10, maximum 100). `apply` sans `planIds` prend les lignes `proposee`, même défaut.
- README : but, les deux temps, les statuts et motifs, les quatre appels en `curl` contre `/trpc/…` avec la clé de service en variable d'environnement (jamais affichée), la requête SQL qui liste les démarches restructurées (`select demarche_id from plan_restructuration where status = 'appliquee'`), la consigne « un appel réel au modèle se lance à la main ».

- [ ] **Step 1 : spec e2e en échec.** Un utilisateur authentifié reçoit `UNAUTHORIZED` sur les quatre procédures. En service role : `enqueue({ limit: 2 })` sur trois plans repris crée deux lignes `en_file` et rend deux identifiants ; un second appel prend le troisième seulement ; un plan qui n'est pas `reprise_tec` passé dans `planIds` ressort dans `skipped`.
- [ ] **Step 2 :** `nx test backend 'restructure-plan.router'` → échec.
- [ ] **Step 3 :** implémenter le routeur, écrire le README.
- [ ] **Step 4 :** même commande → vert ; `nx typecheck backend --skip-sync` ; lint lancé depuis `apps/backend`, pas depuis la racine.
- [ ] **Step 5 :** commit `feat(plans): mutations de lancement des restructurations`.

### Task 11 : Répétition sur la copie locale de prod

Tâche d'exploitation, sans code livré sauf le recalage du seuil. La base locale de Leny porte la prod du 01/12 ; les fichiers doivent être lisibles depuis le stockage configuré en local.

- [ ] **Step 1 :** vérifier `LLM_PROVIDER=albert` dans l'environnement du backend. Tout autre fournisseur : s'arrêter et rendre la main à Leny.
- [ ] **Step 2 :** `enqueue` sur 30 plans choisis à la main : 10 de la case programme déjà numérotés, 10 de la case programme sans numéro, 5 de la case PCAET global, 3 PDF additionnels, 2 tableurs (60132, 60400). Aucun `autoApply`.
- [ ] **Step 3 :** par plan, relever `coverage`, le nombre de `ambigu`, le nombre de fiches `enrich`, la durée et les tokens. Sortir le tableau dans le scratchpad.
- [ ] **Step 4 :** Leny relit 30 propositions (axes et rapprochements) ; recaler `RESTRUCTURATION_MIN_COVERAGE` et, si besoin, `ENRICHMENT_MIN_CONFIDENCE`. Ajuster les specs de la tâche 6 aux nouvelles valeurs.
- [ ] **Step 5 :** `apply` sur les 30, relecture dans l'application locale, puis `revert` sur 5 d'entre eux pour vérifier l'annulation sur des données réelles.
- [ ] **Step 6 :** commit du recalage, s'il y en a un : `chore(plans): seuils de restructuration calés sur 30 plans`.

Le premier lot en prod (10 plans, `enqueue` puis `apply` après relecture) et les lots suivants (`autoApply`) sont lancés par Leny après la mise en prod : une écriture en prod ne part jamais d'un agent sans son accord.
