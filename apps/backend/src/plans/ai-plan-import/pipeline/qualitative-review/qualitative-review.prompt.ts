import { generatePrompt } from '@tet/backend/utils/llm/prompt-template';
import { framePlanScope } from '../../prompts/plan-framing';
import {
  QUALITATIVE_REVIEW_FORMAT,
  QUALITATIVE_REVIEW_PLAN_SCOPE,
  QUALITATIVE_REVIEW_PROMPT,
  TABULAR_REVIEW_FORMAT,
} from '../../prompts/qualitative-review.prompt';

export type QualitativeReviewPromptInput = {
  renderedActions: string;
  tabular?: boolean;
  /** Type du plan, hors PCAET : précise le cadrage du prompt. */
  planTypeLabel?: string;
};

export const buildQualitativeReviewPrompt = ({
  renderedActions,
  tabular,
  planTypeLabel,
}: QualitativeReviewPromptInput): string =>
  generatePrompt(QUALITATIVE_REVIEW_PROMPT, {
    cadrage: framePlanScope(QUALITATIVE_REVIEW_PLAN_SCOPE, planTypeLabel),
    format: tabular ? TABULAR_REVIEW_FORMAT : QUALITATIVE_REVIEW_FORMAT,
    reponseIa: renderedActions,
  });
