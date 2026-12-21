import { LlmError } from '@tet/backend/utils/llm/llm.errors';
import {
  emptyTokenUsage,
  TokenUsage,
} from '@tet/backend/utils/llm/token-usage';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { Result, success } from '@tet/backend/utils/result.type';
import { groupBy } from 'es-toolkit';
import { ExtractedAction, isPinnedAction } from '../../models/extracted-action';
import { DocumentValues } from '../document/document-values.rules';
import { keepSucceededBatches } from '../keep-succeeded-batches';
import { buildQualitativeReviewPrompt } from './qualitative-review.prompt';
import {
  qualitativeReviewResponseSchema,
  tabularReviewResponseSchema,
} from './qualitative-review.schema';
import { renderActionsCompact } from './render-actions-compact';

export type QualitativeReviewInput = {
  actions: ExtractedAction[];
  /** Type du plan, hors PCAET : précise le cadrage du prompt. */
  planTypeLabel?: string;
  signal?: AbortSignal;
};

export type QualitativeReviewResult = {
  review: string | null;
  actions?: ExtractedAction[];
  tokens: TokenUsage;
  warnings: string[];
  details: Record<string, number>;
};

export const reviewQuality = async (
  llm: Pick<LlmService, 'generateStructured'>,
  { actions, planTypeLabel, signal }: QualitativeReviewInput
): Promise<Result<QualitativeReviewResult, LlmError>> => {
  const tabular = actions.some(isPinnedAction);
  const sample = renderActionsCompact(
    tabular ? mapPilotes(actions, (id, value) => `[${id}] ${value}`) : actions
  );
  const completion = await llm.generateStructured({
    prompt: buildQualitativeReviewPrompt({
      renderedActions: sample.text,
      tabular,
      planTypeLabel,
    }),
    schema: tabular
      ? tabularReviewResponseSchema
      : qualitativeReviewResponseSchema,
    thinkingLevel: 'low',
    signal,
  });
  // Un seul lot : la règle des étapes par lots s'applique telle quelle.
  const kept = keepSucceededBatches(
    [actions],
    [completion],
    () => 'Relecture finale non faite'
  );
  if (!kept.success) {
    return kept;
  }

  const [reviewed] = kept.data.outcomes;
  const absences = tabular
    ? tabularReviewResponseSchema.safeParse(reviewed?.data).data
        ?.absencesPilotes
    : undefined;
  let corrected: ExtractedAction[] | undefined;
  if (absences?.length) {
    const byId = groupBy(absences, (item) => item.id);
    corrected = mapPilotes(
      actions,
      (id, value) => {
        const matches = byId[id];
        return matches?.length === 1 &&
          DocumentValues.hasNameAbsenceEvidence(value, matches[0].quote)
          ? null
          : value;
      },
      sample.count
    );
  }
  return success({
    actions: corrected,
    review: reviewed?.data.avis ?? null,
    tokens: reviewed?.tokens ?? emptyTokenUsage(),
    warnings: kept.data.warnings,
    details: { failedBatches: kept.data.failedBatches },
  });
};

/** Les mêmes identifiants relient les champs du tableur à leurs citations dans l'avis. */
const mapPilotes = (
  actions: ExtractedAction[],
  transform: (id: string, value: string) => string | null,
  count = actions.length
) =>
  actions.map((action, index) => {
    if (index >= count || !isPinnedAction(action)) return action;
    const read = (key: string, value: string | null) =>
      value && !DocumentValues.isAcronym(value)
        ? transform(`${index}.${key}`, value)
        : value;
    return {
      ...action,
      structurePilote: read('structurePilote', action.structurePilote),
      directionServicePilote: read(
        'directionServicePilote',
        action.directionServicePilote
      ),
      personnePilote: read('personnePilote', action.personnePilote),
      partenaires: read('partenaires', action.partenaires),
      sousActions: action.sousActions.map((sousAction, i) => ({
        ...sousAction,
        personnePilote: read(
          `sousActions.${i}.personnePilote`,
          sousAction.personnePilote
        ),
      })),
    };
  });
