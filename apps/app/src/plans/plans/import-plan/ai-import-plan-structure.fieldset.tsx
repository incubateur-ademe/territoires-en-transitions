import { appLabels } from '@/app/labels/catalog';
import { useId } from 'react';
import {
  QuestionConsequence,
  QuestionHeader,
  QuestionOption,
} from './ai-import-question-option';
import type { ChoiceOf, DoubtOf } from './ai-import-questions.model';
import { PlanLevel, PlanLevelTag } from './plan-level.tag';

type PlanStructureDoubt = DoubtOf<'plan-structure'>;
type PlanStructure = PlanStructureDoubt['proposed'];
type DocumentLevel = PlanStructureDoubt['actions'];

const LevelRow = ({
  level,
  example,
}: {
  level: PlanLevel;
  example: DocumentLevel;
}) => (
  <span className="flex items-start gap-3 min-w-0">
    <PlanLevelTag level={level} />
    <span className="flex flex-col gap-0.5 min-w-0">
      <span className="text-grey-9">{example.exampleTitle}</span>
      <span className="text-xs text-grey-7">
        {appLabels.importPlanIaQuestionNiveauDocument({
          page: example.examplePage,
          count: example.count,
        })}
      </span>
    </span>
  </span>
);

/**
 * Ce qui fait les axes et les sous-axes, demandé quand les numéros des actions
 * contredisent les titres. Chaque réponse montre un exemple de chaque niveau.
 */
export const PlanStructureFieldset = ({
  doubt,
  value,
  onChange,
  disabled,
}: {
  doubt: PlanStructureDoubt;
  value: ChoiceOf<'plan-structure'>;
  onChange: (choice: ChoiceOf<'plan-structure'>) => void;
  disabled: boolean;
}) => {
  const titleId = useId();
  const name = useId();
  const chosen = doubt.readings[value.structure];

  const option = (option: PlanStructure, label: string) => {
    const { axes, sousAxes } = doubt.readings[option];
    return (
      <QuestionOption
        name={name}
        value={option}
        checked={value.structure === option}
        onSelect={() => onChange({ kind: 'plan-structure', structure: option })}
        disabled={disabled}
        dataTest={`plans.import-ia.question.plan-structure.${option}`}
        proposedReason={
          doubt.proposed === option && option === 'numbering'
            ? appLabels.importPlanIaQuestionStructureRaisonNumeros
            : undefined
        }
      >
        <span className="font-bold text-grey-9">{label}</span>
        <span className="flex flex-col gap-2 py-2">
          {axes && <LevelRow level="axe" example={axes} />}
          {sousAxes && <LevelRow level="sousAxe" example={sousAxes} />}
          <LevelRow level="action" example={doubt.actions} />
        </span>
      </QuestionOption>
    );
  };

  return (
    <>
      <QuestionHeader
        titleId={titleId}
        title={appLabels.importPlanIaQuestionStructureTitre}
        intro={appLabels.importPlanIaQuestionStructureIntro}
      />
      <div
        role="radiogroup"
        aria-labelledby={titleId}
        className="flex flex-col gap-3"
      >
        {option('numbering', appLabels.importPlanIaQuestionStructureNumeros)}
        {option('headings', appLabels.importPlanIaQuestionStructureTitres)}
      </div>
      <QuestionConsequence>
        {appLabels.importPlanIaQuestionStructureConsequence({
          axes: chosen.axes?.count ?? 0,
          sousAxes: chosen.sousAxes?.count ?? 0,
          actions: doubt.actions.count,
        })}
      </QuestionConsequence>
    </>
  );
};
