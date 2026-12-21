import { mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import type { LlmCallEvent } from '@tet/backend/utils/llm/llm-observer';
import { normalizeExtractedActions } from '../adapters/extracted-action-to-import-action';
import type { PlanSkeleton } from '../models/plan-skeleton';
import type { PlanDraft } from '../models/plan-draft';
import type { StepName } from '../pipeline/pipeline-step-states';
import { ImportGenerationErrors } from '../generate-import-draft/generate-import.errors';
import {
  describePipelineError,
  type PipelineOutcome,
} from '../pipeline/run-import-pipeline';
import type {
  ImportChoice,
  ImportDoubt,
  ReadingChoices,
} from '../models/import-question';
import type { DocumentUnit } from '../pipeline/segment-document/document-unit';
import type { ReadDocumentError } from '../pipeline/read-document/read-document';
import {
  compareWithManualReference,
  compareWithReference,
  computeEvalMetrics,
  EvalDiff,
  EvalMetrics,
  EvalRun,
  isManualReference,
  referenceAtActionLevel,
  referenceAtActionsWithoutFiche,
  referenceAtThemeGrouping,
  ManualReferenceDiff,
} from './eval-metrics';
import type { GenericEvalInput } from './read-eval-input';

/**
 * Ce que le pipeline a retenu avant d'extraire : sans cela, un axe mal rangé
 * ou une fiche manquante ne dit pas d'où il vient (découpage, tri, squelette).
 */
type TracedUnit = {
  kind: DocumentUnit['kind'];
  pages: string;
  headingPath: string[];
  title: string | null;
  tokens: number;
  /** Le début du texte : de quoi reconnaître l'extrait dans le document. */
  start: string;
};

type UnitToTrace = Pick<
  DocumentUnit,
  | 'id'
  | 'kind'
  | 'pageStart'
  | 'pageEnd'
  | 'headingPath'
  | 'title'
  | 'tokenEstimate'
  | 'text'
>;

export type EvalTrace = {
  skeleton: PlanSkeleton | null;
  /** Les extraits gardés par le tri, dans l'ordre du document. */
  keptUnits: TracedUnit[];
  /** Ceux qu'il a écartés : une action manquante s'y trouve souvent. */
  discardedUnits: TracedUnit[];
  /** Nombre d'actions après chaque étape : une perte se date. */
  actionsByStep: Partial<Record<StepName, number>>;
  /**
   * Titres relevés à l'extraction et absents du brouillon : une différence de
   * titres, pas une perte. L'action a pu être fondue dans un doublon ou
   * seulement reformulée.
   */
  titlesDroppedAfterExtraction: string[];
  /**
   * Les questions qu'aurait posées l'import, avec le choix retenu pour
   * chacune : le choix proposé, sauf réponse imposée (`--action-level`).
   */
  questions: { doubt: ImportDoubt; choice: ImportChoice | null }[];
};

const START_CHARS = 100;

const traceUnit = (unit: UnitToTrace): TracedUnit => ({
  kind: unit.kind,
  pages: `${unit.pageStart + 1}-${unit.pageEnd + 1}`,
  headingPath: unit.headingPath,
  title: unit.title ?? null,
  tokens: unit.tokenEstimate,
  start: unit.text.replace(/\s+/g, ' ').slice(0, START_CHARS),
});

export const buildEvalTrace = ({
  skeleton,
  units,
  allUnits,
  titlesByStep,
  questions,
}: {
  skeleton: PlanSkeleton | null;
  units: UnitToTrace[] | null;
  /** Les extraits d'avant le tri. */
  allUnits: UnitToTrace[] | null;
  /** Les titres des actions après chaque étape terminée. */
  titlesByStep: Partial<Record<StepName, string[]>>;
  questions: EvalTrace['questions'];
}): EvalTrace => {
  const kept = new Set((units ?? []).map((unit) => unit.id));
  const lastTitles = new Set(Object.values(titlesByStep).at(-1) ?? []);
  return {
    skeleton,
    keptUnits: (units ?? []).map(traceUnit),
    discardedUnits: (allUnits ?? [])
      .filter((unit) => !kept.has(unit.id))
      .map(traceUnit),
    actionsByStep: Object.fromEntries(
      Object.entries(titlesByStep).map(([step, titles]) => [
        step,
        titles.length,
      ])
    ),
    titlesDroppedAfterExtraction: (titlesByStep.extraction ?? []).filter(
      (title) => !lastTitles.has(title)
    ),
    questions,
  };
};

export type EvalOutput = EvalRun & {
  file: string;
  provider: string;
  model: string | undefined;
  generatedAt: string;
  options: GenericEvalInput['options'];
  status: PipelineOutcome['status'];
  error: string | null;
  warnings: string[];
  stepStates: unknown;
  trace: EvalTrace | null;
  plan: EvalRun['draft'];
  diff: EvalDiff | ManualReferenceDiff | null;
};

export const buildEvalOutput = ({
  input,
  readingChoices,
  outcome,
  trace,
  events,
  durationMs,
  provider,
  model,
}: {
  input: GenericEvalInput;
  /** Les choix appliqués, imposés ou proposés : la référence se lit à leur aune. */
  readingChoices: ReadingChoices;
  outcome: PipelineOutcome;
  trace: EvalTrace | null;
  events: LlmCallEvent[];
  durationMs: number;
  provider: string;
  model: string | undefined;
}): EvalOutput => {
  // Un échec conserve les actions des étapes précédentes pour le diagnostic.
  const draft =
    outcome.status === 'done'
      ? outcome.draft
      : outcome.status === 'failed'
      ? outcome.partialDraft
      : { actions: [], qualitativeReview: null };
  // La référence manuelle juge le plan normalisé tel qu'il sera créé ; les
  // métriques et les comparaisons entre runs portent sur le brouillon brut.
  const { actions, dateWarnings } = normalizeExtractedActions(draft.actions);
  const plan = { ...draft, actions };
  const metrics = computeEvalMetrics({ draft, events, durationMs });
  const { reference } = input;
  const diff =
    reference === null
      ? null
      : isManualReference(reference)
      ? compareWithManualReference(
          { draft: plan, metrics },
          referenceAtActionsWithoutFiche(
            referenceAtThemeGrouping(
              referenceAtActionLevel(
                reference,
                readingChoices.actionLevel ?? 'fiche'
              ),
              readingChoices.themeGrouping?.grouping
            ),
            readingChoices.actionsWithoutFiche
          )
        )
      : compareWithReference({ draft, metrics }, reference);
  return {
    file: basename(input.file),
    provider,
    model,
    generatedAt: new Date().toISOString(),
    options: input.options,
    status: outcome.status,
    error:
      outcome.status === 'failed'
        ? outcome.error.kind === 'analysis_abandoned'
          ? // L'abandon tel que l'utilisateur le lirait : de quoi le juger.
            `${outcome.failedStep}: ${describePipelineError(
              outcome.error
            )}\n${ImportGenerationErrors.abandoned(outcome.error)}`
          : `${outcome.failedStep}: ${outcome.error.kind}`
        : null,
    stepStates: outcome.stepStates,
    trace,
    warnings: [
      ...outcome.warnings,
      ...dateWarnings.map((issue) => `${issue.location} - ${issue.message}`),
    ],
    metrics,
    draft,
    plan,
    diff,
  };
};

export const buildEvalDocumentReadFailureOutput = ({
  input,
  error,
  events,
  durationMs,
  provider,
  model,
}: {
  input: GenericEvalInput;
  error: ReadDocumentError;
  events: LlmCallEvent[];
  durationMs: number;
  provider: string;
  model: string | undefined;
}): EvalOutput => {
  const draft: PlanDraft = {
    actions: [],
    qualitativeReview: null,
  };
  const plan = {
    ...draft,
    actions: normalizeExtractedActions(draft.actions).actions,
  };
  return {
    file: basename(input.file),
    provider,
    model,
    generatedAt: new Date().toISOString(),
    options: input.options,
    status: 'failed',
    error: `lecture du document: ${JSON.stringify(error)}`,
    stepStates: null,
    trace: null,
    warnings: [],
    metrics: computeEvalMetrics({ draft, events, durationMs }),
    draft,
    plan,
    diff: null,
  };
};

export const print = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

export const printEvalSummary = (output: EvalOutput): void => {
  printMetrics(output.metrics, output.status, output.error);
  for (const warning of output.warnings) {
    print(`  ⚠ ${warning}`);
  }
  if (output.diff) {
    if ('deltas' in output.diff) {
      printDiff(output.diff);
    } else {
      printManualDiff(output.diff);
    }
  }
};

export const writeOutput = async (
  output: unknown,
  { file, out, provider }: { file: string; out?: string; provider: string }
): Promise<string> => {
  const outPath =
    out ??
    join(
      'eval-out',
      `${basename(file, extname(file))}-${provider}-${Date.now()}.json`
    );
  await mkdir(join(outPath, '..'), { recursive: true });
  await writeFile(outPath, JSON.stringify(output, null, 2));
  return outPath;
};

const printMetrics = (
  metrics: EvalMetrics,
  status: string,
  error: string | null
): void => {
  print(`Statut : ${status}${error ? ` (${error})` : ''}`);
  print(
    `Actions ${metrics.actions} (sans axe ${metrics.actionsSansAxe}) · axes ${metrics.axes} · sous-axes ${metrics.sousAxes} · profondeur ${metrics.profondeurAxes} · sous-actions ${metrics.sousActions}`
  );
  print(
    `Remplissage : ${Object.entries(metrics.fillRates)
      .map(([field, rate]) => `${field} ${Math.round(rate * 100)} %`)
      .join(', ')}`
  );
  print(
    `Appels ${metrics.calls} (429 : ${metrics.rateLimited}, échecs : ${
      metrics.failedCalls
    }) · tokens ${metrics.tokens.totalTokens} (entrée ${
      metrics.tokens.promptTokens
    }) · durée ${Math.round(metrics.durationMs / 1000)} s`
  );
};

const printDiff = (diff: EvalDiff): void => {
  const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);
  print(
    `Écarts vs référence : ${Object.entries(diff.deltas)
      .filter(([key]) => key !== 'durationMs')
      .map(([key, delta]) => `${key} ${signed(delta)}`)
      .join(', ')}`
  );
  print(
    `Titres de la référence introuvables : ${diff.missingTitles.length}${
      diff.missingTitles.length > 0
        ? `\n  - ${diff.missingTitles.slice(0, 30).join('\n  - ')}`
        : ''
    }`
  );
  print(`Titres en trop : ${diff.extraTitles.length}`);
};

const printManualDiff = (diff: ManualReferenceDiff): void => {
  const list = (titles: string[]) =>
    titles.length > 0 ? `\n  - ${titles.slice(0, 30).join('\n  - ')}` : '';
  print(
    `Structure attendue : axes ${diff.axes.actual}/${diff.axes.expected}, actions retrouvées ${diff.actions.found}/${diff.actions.expected} (${diff.actions.actual} extraites)`
  );
  if (diff.axisLevels) {
    print(
      `Niveaux d'axes distincts par profondeur : ${diff.axisLevels.actual.join(
        ' / '
      )} (attendus : ${diff.axisLevels.expected.join(' / ')})`
    );
  }
  if (diff.axes.missing.length > 0) {
    print(
      `Axes introuvables : ${diff.axes.missing.length}${list(
        diff.axes.missing
      )}`
    );
  }
  print(
    `Actions introuvables : ${diff.missingTitles.length}${list(
      diff.missingTitles
    )}`
  );
  if (diff.titlesFoundAsSousAxe.length > 0) {
    print(
      `… dont retrouvées en sous-axe (niveau inventé) : ${
        diff.titlesFoundAsSousAxe.length
      }${list(diff.titlesFoundAsSousAxe)}`
    );
  }
  print(
    `Actions sous un autre axe : ${diff.misplacedTitles.length}${list(
      diff.misplacedTitles.map(
        (m) =>
          `${m.titre} (attendu : ${m.expectedAxe} ; obtenu : ${m.actualAxe})`
      )
    )}`
  );
  if (diff.misplacedPaths.length > 0) {
    print(
      `Actions sous le bon axe mais à un autre chemin : ${
        diff.misplacedPaths.length
      }${list(
        diff.misplacedPaths.map(
          (m) =>
            `${m.titre} (attendu : ${m.expectedPath} ; obtenu : ${m.actualPath})`
        )
      )}`
    );
  }
  print(`Titres en trop : ${diff.extraTitles.length}${list(diff.extraTitles)}`);
};
