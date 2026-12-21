import { usePostHog } from 'posthog-js/react';
import { useState } from 'react';
import { objectToSnake } from 'ts-case-convert';
import { Event, type EventName } from './posthog-events';
import { useGetDefaultEventProperties } from './use-get-default-event-properties';
import type { SurveyQuestion } from './use-survey-response';

/** Sondage PostHog de type « API » : PostHog le définit, l'app l'affiche. */
export type ApiSurvey = {
  id: string;
  questions: SurveyQuestion[];
};

/** Réponses par identifiant de question ; une question sans réponse est omise. */
export type ApiSurveyAnswers = Record<string, string | number | undefined>;

/**
 * Envoie à PostHog les événements d'un sondage affiché par l'app. Sans sondage
 * (pas encore créé dans PostHog), rien n'est envoyé.
 *
 * `sendAnswers` s'appelle à chaque étape avec toutes les réponses données
 * jusque-là : PostHog garde le dernier envoi d'une même soumission. Pour
 * reprendre un brouillon, passer l'identifiant de sa soumission.
 */
export function useApiSurvey(
  survey: ApiSurvey | null,
  properties?: Record<string, unknown>,
  options?: { submissionId?: string }
) {
  const posthog = usePostHog();
  const defaultProperties = useGetDefaultEventProperties();
  const [submissionId] = useState(
    () => options?.submissionId ?? crypto.randomUUID()
  );

  const capture = (
    event: EventName,
    surveyProperties?: Record<string, unknown>
  ) => {
    if (!survey) {
      return;
    }
    posthog.capture(event, {
      ...objectToSnake({ ...defaultProperties, ...properties }),
      // hors de la conversion en snake_case, qui altère les identifiants de
      // question contenus dans les clés
      $survey_id: survey.id,
      ...surveyProperties,
    });
  };

  return {
    submissionId,
    trackShown: () => capture(Event.surveys.shown),
    trackDismissed: () => capture(Event.surveys.dismissed),
    sendAnswers: (
      answers: ApiSurveyAnswers,
      { isCompleted }: { isCompleted: boolean }
    ) =>
      capture(Event.surveys.sent, {
        $survey_submission_id: submissionId,
        $survey_completed: isCompleted,
        $survey_questions: survey?.questions,
        ...Object.fromEntries(
          Object.entries(answers)
            .filter(([, answer]) => answer !== undefined && answer !== '')
            // PostHog attend une chaîne pour une note
            .map(([id, answer]) => [`$survey_response_${id}`, String(answer)])
        ),
      }),
  };
}
