import { RiInformationLine } from '@remixicon/react';
import {
  getFiltersForIndicateurClefs,
  getFiltersForMyIndicateurs,
  useListIndicateurs,
} from '@/app/indicateurs/indicateurs/use-list-indicateurs';
import { appLabels } from '@/app/labels/catalog';
import {
  FicheContextValue,
  useFicheContext,
} from '@/app/plans/fiches/show-fiche/context/fiche-context';
import ThematiquesDropdown from '@/app/shared/thematiques/thematiques.dropdown';
import { useUser } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import { ListIndicateursInputFilters } from '@tet/domain/indicateurs';
import { Checkbox, Divider, Field, Icon, Input, Tooltip } from '@tet/ui';
import { useForm } from 'react-hook-form';
import { IndicateursSelectorGrid } from './indicateurs-selector.grid';

export const LinkIndicateursView = () => {
  const { indicateurs } = useFicheContext();
  return <LinkIndicateursViewBase indicateurs={indicateurs} />;
};

export const LinkIndicateursViewBase = ({
  indicateurs,
  dataTest,
}: {
  indicateurs: Pick<FicheContextValue['indicateurs'], 'list' | 'update'>;
  dataTest?: string;
}) => {
  const selectedIndicateurs = indicateurs.list;
  const onSelect = indicateurs.update;
  const user = useUser();
  const collectiviteId = useCollectiviteId();

  const { setValue, watch } = useForm<
    ListIndicateursInputFilters & {
      searchText: string;
      searchTextDebounced: string;
    }
  >();

  const { searchText, searchTextDebounced, ...filters } = watch();

  const {
    data: { data: searchedIndicateurs } = {},
    isPending: isIndicateursLoading,
  } = useListIndicateurs({
    collectiviteId,
    filters: { ...filters, text: searchTextDebounced },
  });

  return (
    <div data-test={dataTest}>
      <div className="relative flex flex-col gap-4">
        <Field title={appLabels.rechercherNomDescription} small>
          <Input
            type="search"
            onSearch={(v) => setValue('searchTextDebounced', v)}
            onChange={(e) => setValue('searchText', e.target.value)}
            value={searchText}
            placeholder={appLabels.rechercherIndicateurPlaceholder}
            displaySize="sm"
          />
        </Field>
        <Field title={appLabels.thematique()} small>
          <ThematiquesDropdown
            values={filters.thematiqueIds}
            onChange={(thematiques) =>
              setValue(
                'thematiqueIds',
                thematiques.length > 0 ? thematiques : undefined
              )
            }
            small
            dropdownZindex={900}
          />
        </Field>
        <Checkbox
          label={appLabels.indicateurClePluriel}
          checked={filters.categorieNoms?.includes('clef') ?? false}
          onChange={(event) =>
            setValue(
              'categorieNoms',
              event.target.checked
                ? getFiltersForIndicateurClefs().categorieNoms
                : undefined
            )
          }
        />
        <Checkbox
          label={appLabels.indicateursPersonnalises}
          checked={filters.estPerso}
          onChange={(event) =>
            setValue('estPerso', event.target.checked ? true : undefined)
          }
        />
        <Tooltip label={appLabels.indicateursFavorisTooltip}>
          <div className="flex items-center w-fit">
            <Checkbox
              label={appLabels.indicateursFavoris}
              checked={filters.estFavori}
              onChange={(event) =>
                setValue('estFavori', event.target.checked ? true : undefined)
              }
            />
            <Icon icon={<RiInformationLine />} size="sm" className="ml-1" />
          </div>
        </Tooltip>
        <Tooltip label={appLabels.indicateurMonTooltip}>
          <div className="flex items-center w-fit">
            <Checkbox
              label={appLabels.indicateurMonPluriel}
              checked={!!filters.utilisateurPiloteIds?.includes(user.id)}
              onChange={(event) =>
                setValue(
                  'utilisateurPiloteIds',
                  event.target.checked
                    ? getFiltersForMyIndicateurs(user.id).utilisateurPiloteIds
                    : undefined
                )
              }
            />
            <Icon icon={<RiInformationLine />} size="sm" className="ml-1" />
          </div>
        </Tooltip>
      </div>
      <Divider color="primary" className="my-6" />
      <div className="mb-4 font-bold">
        {appLabels.indicateurSelectionneCount({
          count: selectedIndicateurs?.length ?? 0,
        })}
      </div>
      <IndicateursSelectorGrid
        indicateurs={searchedIndicateurs}
        isLoading={isIndicateursLoading}
        selectedIndicateurs={selectedIndicateurs}
        onSelect={onSelect}
      />
    </div>
  );
};
