import { RiCloseLine, RiThumbDownLine, RiThumbUpLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import {
  type ApiSurvey,
  Button,
  ButtonGroup,
  Field,
  Textarea,
  useApiSurvey,
} from '@tet/ui';
import { useEffect, useRef, useState } from 'react';
import { useIsElementVisible } from './use-is-element-visible';

const NOTES = [1, 2, 3, 4, 5];

/** Les identifiants des trois questions, dans l'ordre du sondage PostHog. */
export type AvisQuestionIds = {
  utile: string;
  note: string;
  commentaire: string;
};

/** Réponses commencées après le pouce, à reprendre après un rechargement */
export type AvisBrouillon = {
  submissionId: string;
  utile: string;
  note: number | null;
  commentaire: string;
};

export const IndicateursObjectifsAvis = ({
  survey,
  questionIds,
  properties,
  brouillon,
  onChange,
  onSent,
  onClose,
}: {
  /** `null` : sondage pas encore créé dans PostHog, rien n'est envoyé */
  survey: ApiSurvey | null;
  questionIds: AvisQuestionIds;
  properties: Record<string, unknown>;
  brouillon: AvisBrouillon | null;
  /** Dès le pouce, puis à chaque saisie : la demande ne reviendra plus */
  onChange: (brouillon: AvisBrouillon) => void;
  onSent: () => void;
  onClose: () => void;
}) => {
  const { submissionId, trackShown, trackDismissed, sendAnswers } =
    useApiSurvey(survey, properties, {
      submissionId: brouillon?.submissionId,
    });
  const [utile, setUtile] = useState<string | null>(brouillon?.utile ?? null);
  const [note, setNote] = useState<number | null>(brouillon?.note ?? null);
  const [commentaire, setCommentaire] = useState(brouillon?.commentaire ?? '');
  const [isSent, setIsSent] = useState(false);

  const updateBrouillon = (
    changes: Partial<Omit<AvisBrouillon, 'submissionId'>>
  ) => {
    const next = { utile, note, commentaire, ...changes };
    if (next.utile !== null) {
      onChange({ ...next, utile: next.utile, submissionId });
    }
  };

  const ref = useRef<HTMLDivElement>(null);
  const isVisible = useIsElementVisible(ref);
  const isShownTracked = useRef(false);
  useEffect(() => {
    if (isVisible && !isShownTracked.current) {
      isShownTracked.current = true;
      trackShown();
    }
  });

  // envoyé dès le pouce : la suite est facultative
  const answerUtile = (answer: string) => {
    setUtile(answer);
    updateBrouillon({ utile: answer });
    sendAnswers({ [questionIds.utile]: answer }, { isCompleted: false });
  };

  const submit = () => {
    sendAnswers(
      {
        [questionIds.utile]: utile ?? undefined,
        [questionIds.note]: note ?? undefined,
        [questionIds.commentaire]: commentaire.trim(),
      },
      { isCompleted: true }
    );
    setIsSent(true);
    onSent();
  };

  const close = () => {
    if (utile === null) {
      trackDismissed();
    }
    onClose();
  };

  return (
    <div
      ref={ref}
      role="region"
      aria-label={appLabels.indicateursObjectifsAvisTitre}
      className="flex items-start justify-between gap-4 p-4 bg-primary-1 border border-primary-3 rounded-lg"
      data-test="plans.suivi.indicateurs-objectifs.avis"
      data-html2canvas-ignore
    >
      <div className="flex flex-col gap-4 grow" aria-live="polite">
        {isSent ? (
          <p className="mb-0 text-sm font-bold text-primary-9">
            {appLabels.indicateursObjectifsAvisMerci}
          </p>
        ) : utile === null ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="mb-0 text-sm font-bold text-primary-9">
              {appLabels.indicateursObjectifsAvisUtile}
            </p>
            <div className="flex gap-2">
              <Button
                size="xs"
                variant="outlined"
                icon={<RiThumbUpLine />}
                onClick={() =>
                  answerUtile(appLabels.indicateursObjectifsAvisOui)
                }
                dataTest="plans.suivi.indicateurs-objectifs.avis-oui"
              >
                {appLabels.indicateursObjectifsAvisOui}
              </Button>
              <Button
                size="xs"
                variant="outlined"
                icon={<RiThumbDownLine />}
                onClick={() =>
                  answerUtile(appLabels.indicateursObjectifsAvisNon)
                }
                dataTest="plans.suivi.indicateurs-objectifs.avis-non"
              >
                {appLabels.indicateursObjectifsAvisNon}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <p className="mb-0 text-sm font-bold text-primary-9">
                {appLabels.indicateursObjectifsAvisNote}{' '}
                <span className="font-normal text-grey-8">
                  {appLabels.indicateursObjectifsAvisObligatoire}
                </span>
              </p>
              <div className="flex items-center gap-2 text-xs text-grey-8">
                {appLabels.indicateursObjectifsAvisNoteMin}
                <ButtonGroup
                  size="xs"
                  label={`${appLabels.indicateursObjectifsAvisNote} ${appLabels.indicateursObjectifsAvisObligatoire}`}
                  activeButtonId={note === null ? null : String(note)}
                  buttons={NOTES.map((valeur) => ({
                    id: String(valeur),
                    children: String(valeur),
                    onClick: () => {
                      setNote(valeur);
                      updateBrouillon({ note: valeur });
                    },
                    dataTest: `plans.suivi.indicateurs-objectifs.avis-note-${valeur}`,
                  }))}
                />
                {appLabels.indicateursObjectifsAvisNoteMax}
              </div>
            </div>
            <Field
              title={appLabels.indicateursObjectifsAvisCommentaire}
              htmlFor="indicateurs-objectifs-avis-commentaire"
              hint={appLabels.indicateursObjectifsAvisFacultatif}
              small
            >
              <Textarea
                id="indicateurs-objectifs-avis-commentaire"
                rows={2}
                value={commentaire}
                onChange={(event) => {
                  setCommentaire(event.target.value);
                  updateBrouillon({ commentaire: event.target.value });
                }}
                dataTest="plans.suivi.indicateurs-objectifs.avis-commentaire"
              />
            </Field>
            <Button
              size="xs"
              className="self-start"
              disabled={note === null}
              onClick={submit}
              dataTest="plans.suivi.indicateurs-objectifs.avis-envoyer"
            >
              {appLabels.indicateursObjectifsAvisEnvoyer}
            </Button>
          </>
        )}
      </div>
      <Button
        size="xs"
        variant="grey"
        icon={<RiCloseLine />}
        title={appLabels.indicateursObjectifsAvisFermer}
        onClick={close}
        dataTest="plans.suivi.indicateurs-objectifs.avis-fermer"
      />
    </div>
  );
};
