'use client';

import { RiArrowRightSLine } from '@remixicon/react';
import { PersonnalisationThematique as TPersonnalisationThematique } from '@tet/domain/collectivites';
import { Badge, cn, Icon } from '@tet/ui';
import { useListOpenedThematiques } from './data/use-list-opened-thematiques';
import { PersonnalisationThematiqueQuestionsList } from './personnalisation-thematique-questions.list';

type Props = {
  thematique: TPersonnalisationThematique;
  isOpen: boolean;
};

export function PersonnalisationThematique({ thematique, isOpen }: Props) {
  const { openThematique } = useListOpenedThematiques();

  return (
    <div
      className="relative flex flex-col border rounded-md"
      data-test={`thematique-${thematique.id}`}
    >
      <div
        className={cn(
          'relative py-4 pr-4 pl-2 overflow-hidden rounded-md hover:bg-grey-2',
          { 'rounded-b-none': isOpen }
        )}
      >
        <button
          type="button"
          data-test="toggle-thematique"
          aria-expanded={isOpen}
          className="flex grow w-full items-center hover:!bg-transparent active:!bg-transparent"
          onClick={() => openThematique(thematique.id, !isOpen)}
        >
          <div className={cn('self-center mr-2', { 'rotate-90': isOpen })}>
            <Icon
              icon={<RiArrowRightSLine />}
              size="lg"
              className="text-grey-8"
            />
          </div>
          <span className="grow text-left">{thematique.nom}</span>
          {thematique.isComplete ? (
            <Badge
              size="md"
              title={`Complet ${thematique.reponsesCount}/${thematique.questionsCount}`}
              variant="success"
              className="border-none"
            />
          ) : (
            <Badge
              size="md"
              title={`Incomplet ${thematique.reponsesCount}/${thematique.questionsCount}`}
              variant="warning"
              className="border-none"
            />
          )}
        </button>
      </div>
      {isOpen && (
        <PersonnalisationThematiqueQuestionsList thematique={thematique} />
      )}
    </div>
  );
}
