import { RiLinkUnlink } from '@remixicon/react';
import IndicateurCard, {
  IndicateurCardProps,
} from '@/app/app/pages/collectivite/Indicateurs/lists/IndicateurCard/IndicateurCard';
import { getIndicateurGroup } from '@/app/app/pages/collectivite/Indicateurs/lists/IndicateurCard/utils';
import { makeCollectiviteIndicateursUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { usePlanAxesContext } from '../plan-axes.context';
import { useIntersectionObserver } from '@/app/utils/useIntersectionObserver';
import { Button } from '@tet/ui';
import { PlanDisplayOptionsEnum } from '../plan-options.context';
import { AxeSectionTitle } from './axe-section-title';
import { useAxeContext } from './axe.context';

export const AxeIndicateurs = () => {
  const {
    planOptions,
    isOpen,
    isReadOnly,
    selectedIndicateurs,
    toggleIndicateur,
    providerProps,
  } = useAxeContext();
  const { collectivite } = providerProps;
  const isEditable = collectivite.hasCollectivitePermission(
    'indicateurs.indicateurs.update'
  );

  if (
    !isOpen ||
    !planOptions.isOptionEnabled(PlanDisplayOptionsEnum.INDICATEURS) ||
    !selectedIndicateurs?.length
  ) {
    return null;
  }

  const hideChart = !planOptions.isOptionEnabled(
    PlanDisplayOptionsEnum.GRAPHIQUE_INDICATEURS
  );

  return (
    <section>
      <AxeSectionTitle name="indicateurs" />
      <div className="grid sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-3 pt-4">
        {selectedIndicateurs.map((indicateur) => {
          return (
            <IndicateurChartContainer
              key={`${indicateur.id}-${indicateur.titre}`}
              indicateur={indicateur}
              collectiviteId={collectivite.collectiviteId}
              isReadOnly={isReadOnly}
              isEditable={isEditable}
              hideChart={hideChart}
              selectState={{
                selected: true,
                setSelected: (indicateur) => toggleIndicateur(indicateur),
              }}
            />
          );
        })}
      </div>
    </section>
  );
};

/** Affiche le graphique uniquement lorsque son conteneur devient visible */
const IndicateurChartContainer = (
  props: IndicateurCardProps & {
    isReadOnly: boolean;
    collectiviteId: number;
  }
) => {
  const { ref, entry } = useIntersectionObserver();
  const { indicateurCardOptions } = usePlanAxesContext();

  const {
    indicateur,
    hideChart,
    isEditable,
    isReadOnly,
    collectiviteId,
    selectState,
  } = props;

  return (
    <div className="h-full" ref={ref}>
      {entry?.isIntersecting ? (
        <IndicateurCard
          key={`${indicateur.id}-${indicateur.titre}`}
          readonly={isReadOnly}
          isEditable={isEditable}
          indicateur={indicateur}
          externalCollectiviteId={collectiviteId}
          hideChart={hideChart}
          {...indicateurCardOptions}
          href={makeCollectiviteIndicateursUrl({
            collectiviteId,
            indicateurView: getIndicateurGroup(
              indicateur.identifiantReferentiel
            ),
            indicateurId: indicateur.id,
            identifiantReferentiel: indicateur.identifiantReferentiel,
          })}
          selectState={selectState}
          otherMenuActions={
            isReadOnly
              ? undefined
              : (indicateur) => [
                  <Button
                    key={indicateur.id}
                    onClick={() => selectState?.setSelected(indicateur)}
                    icon={<RiLinkUnlink />}
                    title={appLabels.dissocierIndicateur}
                    size="xs"
                    variant="grey"
                  />,
                ]
          }
        />
      ) : (
        indicateur.titre
      )}
    </div>
  );
};
