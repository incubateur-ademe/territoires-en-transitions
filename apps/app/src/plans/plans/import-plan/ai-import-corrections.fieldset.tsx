import { appLabels } from '@/app/labels/catalog';
import { Checkbox, Field, Input } from '@tet/ui';
import { useId } from 'react';
import { QuestionOption } from './ai-import-question-option';
import type { ChoiceOf, DoubtOf } from './ai-import-questions.model';

type Corrections = ChoiceOf<'document-corrections'>;
type Answer = Corrections['answers'][number];

export const CorrectionsFieldset = ({
  doubt,
  value,
  onChange,
  disabled,
}: {
  doubt: DoubtOf<'document-corrections'>;
  value: Corrections;
  onChange: (value: Corrections) => void;
  disabled: boolean;
}) => {
  const prefix = useId();
  const update = (next: Answer) =>
    onChange({
      ...value,
      answers: [...value.answers.filter(({ id }) => id !== next.id), next],
    });
  return (
    <>
      {doubt.items.map((item) => {
        const { id, label } = item;
        const answer = value.answers.find((a) => a.id === id);
        const fieldId = prefix + id;
        const initial =
          item.kind === 'dates' ? { start: item.start, end: item.end } : null;
        const dates = answer?.kind === 'dates' ? answer.dates : initial;
        const text = answer && answer.kind !== 'dates' ? answer.value : '';
        return (
          <fieldset
            key={id}
            disabled={disabled}
            className="flex flex-col gap-3 min-w-0"
          >
            <legend className="mb-2 font-bold text-grey-9 break-words">
              {label}
            </legend>
            {item.kind === 'dates' && (
              <>
                <p className="text-sm mb-0">
                  {appLabels.importPlanIaDatesInversees}
                </p>
                {dates && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      htmlFor={fieldId + 'start'}
                      title={appLabels.importPlanIaDateDebut}
                    >
                      <Input
                        id={fieldId + 'start'}
                        type="date"
                        value={dates.start}
                        onChange={(event) =>
                          update({
                            id,
                            kind: 'dates',
                            dates: { ...dates, start: event.target.value },
                          })
                        }
                      />
                    </Field>
                    <Field
                      htmlFor={fieldId + 'end'}
                      title={appLabels.importPlanIaDateFin}
                    >
                      <Input
                        id={fieldId + 'end'}
                        type="date"
                        value={dates.end}
                        min={dates.start}
                        onChange={(event) =>
                          update({
                            id,
                            kind: 'dates',
                            dates: { ...dates, end: event.target.value },
                          })
                        }
                      />
                    </Field>
                  </div>
                )}
                <Checkbox
                  label={appLabels.importPlanIaReporterDates}
                  checked={dates === null}
                  onChange={(event) =>
                    update({
                      id,
                      kind: 'dates',
                      dates: event.target.checked ? null : initial,
                    })
                  }
                />
              </>
            )}
            {item.kind === 'unit' && (
              <Field title={appLabels.importPlanIaUnite} htmlFor={fieldId}>
                <Input
                  id={fieldId}
                  type="text"
                  maxLength={100}
                  value={text}
                  onChange={(event) =>
                    update({ kind: 'unit', id, value: event.target.value })
                  }
                />
              </Field>
            )}
            {item.kind === 'selection' && (
              <>
                <p className="text-sm mb-0">
                  {appLabels.importPlanIaConfirmerCorrespondance}
                </p>
                {item.options.map((option) => (
                  <QuestionOption
                    key={option.value}
                    name={fieldId}
                    value={option.value}
                    disabled={
                      disabled ||
                      value.answers.some(
                        (chosen) =>
                          chosen.kind === 'selection' &&
                          chosen.id !== id &&
                          chosen.value === option.value
                      )
                    }
                    dataTest="plans.import-ia.question.correspondance"
                    checked={text === option.value}
                    onSelect={() =>
                      update({ id, kind: 'selection', value: option.value })
                    }
                  >
                    {option.label}
                  </QuestionOption>
                ))}
              </>
            )}
          </fieldset>
        );
      })}
    </>
  );
};
