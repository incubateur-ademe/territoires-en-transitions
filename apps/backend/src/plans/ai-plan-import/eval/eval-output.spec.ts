import type { LlmCallEvent } from '@tet/backend/utils/llm/llm-observer';
import { emptyTokenUsage } from '@tet/backend/utils/llm/token-usage';
import { describe, expect, it } from 'vitest';
import { AiPlanImportProfileEnum } from '../models/import-profile';
import { buildEvalDocumentReadFailureOutput } from './eval-output';
import type { GenericEvalInput } from './read-eval-input';

describe('buildEvalDocumentReadFailureOutput', () => {
  it('conserve la lecture en échec dans un résultat JSON', () => {
    const input: GenericEvalInput = {
      file: 'source.pdf',
      out: 'result.json',
      buffer: Buffer.from('%PDF'),
      mimeType: 'application/pdf',
      mode: 'generic',
      reference: null,
      options: {
        profile: AiPlanImportProfileEnum.GENERIC,
        withSecteurs: false,
        planTypeLabel: undefined,
        instructions: '',
        withVerifications: true,
        withSousActions: true,
        choices: [],
      },
    };
    const event: LlmCallEvent = {
      tier: 'strong',
      model: 'test-model',
      attempt: 1,
      durationMs: 25,
      promptChars: 100,
      usage: emptyTokenUsage(),
      error: null,
    };

    const output = buildEvalDocumentReadFailureOutput({
      input,
      error: { kind: 'parse_failed' },
      events: [event],
      durationMs: 50,
      provider: 'test',
      model: 'test-model',
    });

    expect(output).toMatchObject({
      file: 'source.pdf',
      provider: 'test',
      model: 'test-model',
      status: 'failed',
      error: 'lecture du document: {"kind":"parse_failed"}',
      metrics: { calls: 1, failedCalls: 0 },
      stepStates: null,
      trace: null,
      warnings: [],
      draft: { actions: [], qualitativeReview: null },
      plan: { actions: [], qualitativeReview: null },
      diff: null,
    });
  });
});
