'use client';

import { RiArrowRightLine } from '@remixicon/react';
import { makeCollectivitePlanActionUrl } from '@/app/app/paths';
import { DemarcheSection } from '@/app/demarches/components/section';
import { PlansContenu } from '@/app/demarches/pcaet/components/plans-contenu';
import { useDemarchePcaetPlans } from '@/app/demarches/pcaet/data/use-plans';
import { appLabels, type DemarcheTypeLabels } from '@/app/labels/catalog';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import { ErrorCard } from '@/app/utils/error/error.card';
import { isPlanNavigable } from '@tet/domain/plans';
import { Button } from '@tet/ui';
import type { ReactNode } from 'react';

/**
 * Rappel du programme d'actions, pendant la finalisation.
 *
 * La collectivité y relit ce qu'elle a transmis pour répondre aux avis, dans la
 * même vue que celle remise aux instructeurs. L'écran de rattachement des plans
 * ne conviendrait pas ici : il montre le périmètre, pas le contenu, et il n'y a
 * plus rien à rattacher à ce stade.
 */
export const RappelPlanSection = ({
  collectiviteId,
  demarcheId,
  typeLabels,
  lectureSeule = false,
  action,
}: {
  collectiviteId: number;
  demarcheId: number;
  typeLabels: DemarcheTypeLabels;
  /** Lu par un EPCI couvert, qui ne l'a pas transmis : pas un « rappel ». */
  lectureSeule?: boolean;
  action?: ReactNode;
}) => {
  const { plans, isLoading, isError, refetch } = useDemarchePcaetPlans({
    collectiviteId,
    demarcheId,
  });
  // un EPCI couvert lit le plan d'une autre collectivité : il ne peut pas l'ouvrir
  const planUnique = !lectureSeule && plans.length === 1 ? plans[0] : null;
  const lienPlan =
    planUnique && isPlanNavigable(planUnique) ? (
      <Button
        variant="outlined"
        size="sm"
        icon={<RiArrowRightLine />}
        iconPosition="right"
        href={makeCollectivitePlanActionUrl({
          collectiviteId,
          planActionUid: planUnique.id.toString(),
        })}
        dataTest="demarches.pcaet.rappel.consulter-plan"
      >
        {appLabels.demarchePlanContenuPlanLien}
      </Button>
    ) : null;

  return (
    <DemarcheSection
      title={
        lectureSeule
          ? appLabels.demarcheLecturePlanLabel({ type: typeLabels })
          : appLabels.demarcheAvanceRappelPlanLabel({ type: typeLabels })
      }
      description={appLabels.demarcheAvanceRappelPlanDescription}
      action={
        // Sans bouton d'export ni lien vers le plan, pas de conteneur.
        action || lienPlan ? (
          <div className="flex flex-wrap items-start gap-3 empty:hidden">
            {action}
            {lienPlan}
          </div>
        ) : undefined
      }
    >
      {isError ? (
        <ErrorCard
          title={appLabels.demarcheRappelPlanErreur}
          retry={() => refetch()}
        />
      ) : isLoading ? (
        <div className="flex py-8">
          <SpinnerLoader className="m-auto" />
        </div>
      ) : (
        <PlansContenu
          plans={plans}
          emptyTitle={appLabels.demarcheRappelPlanAucun}
          dataTestPrefix="demarches.pcaet.rappel"
          collectiviteId={
            !lectureSeule && plans.length > 1 ? collectiviteId : undefined
          }
        />
      )}
    </DemarcheSection>
  );
};
