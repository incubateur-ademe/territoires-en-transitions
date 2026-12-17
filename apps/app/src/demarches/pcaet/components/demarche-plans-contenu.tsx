'use client';

import { makeCollectivitePlanActionUrl } from '@/app/app/paths';
import PictoAction from '@/app/ui/pictogrammes/PictoAction';
import { PlansContenu } from '@tet/views';
import type { ComponentProps } from 'react';

type Props = Omit<
  ComponentProps<typeof PlansContenu>,
  'emptyPicto' | 'getPlanHref'
> & {
  collectiviteId?: number;
};

export const DemarchePlansContenu = ({ collectiviteId, ...props }: Props) => (
  <PlansContenu
    {...props}
    emptyPicto={({ className }) => <PictoAction className={className} />}
    getPlanHref={
      collectiviteId === undefined
        ? undefined
        : (plan) =>
            makeCollectivitePlanActionUrl({
              collectiviteId,
              planActionUid: plan.id.toString(),
            })
    }
  />
);
