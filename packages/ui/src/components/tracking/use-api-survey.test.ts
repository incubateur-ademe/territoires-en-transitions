import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type ApiSurvey, useApiSurvey } from './use-api-survey';

const capture = vi.hoisted(() => vi.fn());
vi.mock('posthog-js/react', () => ({ usePostHog: () => ({ capture }) }));
vi.mock('./use-get-default-event-properties', () => ({
  useGetDefaultEventProperties: () => ({ collectiviteId: 1 }),
}));

const QUESTION_ID = '3abbccbb-b052-4f04-8679-6480867d1cad';
const COMMENT_ID = '9d1c2b3a-0a1b-4c2d-8e3f-1a2b3c4d5e6f';
const survey: ApiSurvey = {
  id: 'survey-1',
  questions: [
    { id: QUESTION_ID, question: 'Utile ?' },
    { id: COMMENT_ID, question: 'Un commentaire ?' },
  ],
};

describe('useApiSurvey', () => {
  beforeEach(() => capture.mockClear());

  it("garde intact l'identifiant de la question dans la clé de réponse", () => {
    const { result } = renderHook(() =>
      useApiSurvey(survey, { planId: 2, '$feature/mon-flag': 'test' })
    );
    result.current.sendAnswers(
      { [QUESTION_ID]: 'Oui', [COMMENT_ID]: '' },
      { isCompleted: false }
    );

    const [event, properties] = capture.mock.calls[0];
    expect(event).toBe('survey sent');
    expect(properties).toMatchObject({
      collectivite_id: 1,
      plan_id: 2,
      '$feature/mon-flag': 'test',
      $survey_id: 'survey-1',
      $survey_completed: false,
      $survey_questions: survey.questions,
      [`$survey_response_${QUESTION_ID}`]: 'Oui',
    });
    expect(properties).not.toHaveProperty(`$survey_response_${COMMENT_ID}`);
  });

  it('réunit les envois successifs sous une même soumission', () => {
    const { result, rerender } = renderHook(() => useApiSurvey(survey));
    result.current.sendAnswers(
      { [QUESTION_ID]: 'Oui' },
      { isCompleted: false }
    );
    rerender();
    result.current.sendAnswers({ [QUESTION_ID]: 'Oui' }, { isCompleted: true });

    const ids = capture.mock.calls.map(([, p]) => p.$survey_submission_id);
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBe(ids[0]);
  });

  it('envoie une note en chaîne', () => {
    const { result } = renderHook(() => useApiSurvey(survey));
    result.current.sendAnswers({ [QUESTION_ID]: 4 }, { isCompleted: true });

    expect(capture.mock.calls[0][1]).toMatchObject({
      [`$survey_response_${QUESTION_ID}`]: '4',
    });
  });

  it('reprend la soumission d’un brouillon', () => {
    const { result } = renderHook(() =>
      useApiSurvey(survey, undefined, { submissionId: 'soumission-1' })
    );
    result.current.sendAnswers({ [QUESTION_ID]: 'Oui' }, { isCompleted: true });

    expect(result.current.submissionId).toBe('soumission-1');
    expect(capture.mock.calls[0][1].$survey_submission_id).toBe('soumission-1');
  });

  it("n'envoie rien sans sondage configuré", () => {
    const { result } = renderHook(() => useApiSurvey(null));
    result.current.trackShown();
    result.current.sendAnswers({ [QUESTION_ID]: 'Oui' }, { isCompleted: true });
    result.current.trackDismissed();

    expect(capture).not.toHaveBeenCalled();
  });
});
