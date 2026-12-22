import { RiEqualizerLine } from '@remixicon/react';
import { PERSONAL_MODULE_TITRES } from '@/app/tableaux-de-bord/modules/personal-module-titres';
import { appLabels } from '@/app/labels/catalog';
import { ActionCard } from '@/app/referentiels/actions/action.card';
import { useActionFilterCategories } from '@/app/referentiels/actions/use-action-filter-categories';
import { useListActions } from '@/app/referentiels/actions/use-list-actions';
import {
  ModulePage,
  ModuleParentPage,
} from '@/app/tableaux-de-bord/modules/module.page';
import { ReadonlyFilterBadges } from '@/app/ui/lists/filter-badges/readonly-filter-badges';
import PictoDocument from '@/app/ui/pictogrammes/PictoDocument';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import { ModuleMesuresSelect } from '@tet/domain/metrics';
import { ActionTypeEnum } from '@tet/domain/referentiels';
import { Button, EmptyCard } from '@tet/ui';
import { OpenState } from '@tet/ui/utils/types';
import { useState } from 'react';
import { useMesuresModuleFiltre } from './use-mesures-module-filtre';

type Props = {
  module: ModuleMesuresSelect;
  parentPage: ModuleParentPage;
  filtersModal: (openState: OpenState) => React.ReactNode;
};

export const MesuresModulePage = ({
  module,
  parentPage,
  filtersModal,
}: Props) => {
  const { filtre } = useMesuresModuleFiltre(module.options.filtre);

  const [isOpen, setIsOpen] = useState(false);

  const { data, isPending } = useListActions({
    ...filtre,
    actionTypes: [ActionTypeEnum.ACTION],
  });

  const mesures = data || [];

  const filterCategories = useActionFilterCategories({
    filters: filtre,
    includeReferentielIds: true,
  });

  return (
    <ModulePage
      title={PERSONAL_MODULE_TITRES[module.defaultKey]}
      parentPage={parentPage}
    >
      {/** Chargement */}
      {isPending ? (
        <div className="m-auto">
          <SpinnerLoader className="w-8 h-8" />
        </div>
      ) : (
        /** Liste des mesures */
        <>
          <div className="flex gap-6 py-4 border-y border-primary-3">
            <Button
              className="ml-auto"
              variant="outlined"
              size="sm"
              icon={<RiEqualizerLine />}
              onClick={() => setIsOpen(true)}
            >
              {appLabels.filtrer}
            </Button>
            {filtersModal({ isOpen, setIsOpen })}
          </div>
          <ReadonlyFilterBadges filterCategories={filterCategories} />
          {/** État vide */}
          {mesures?.length === 0 && (
            <EmptyCard
              picto={(props) => <PictoDocument {...props} />}
              title="Aucune mesure ne correspond à votre recherche"
              actions={[
                {
                  children: 'Modifier le filtre',
                  onClick: () => setIsOpen(true),
                },
              ]}
              variant="transparent"
            />
          )}
          <div className="grid grid-cols-1 gap-4 grid-rows-1 sm:grid-cols-2 lg:grid-cols-3">
            {mesures.map((action) => (
              <ActionCard key={action.actionId} action={action} />
            ))}
          </div>
        </>
      )}
    </ModulePage>
  );
};
