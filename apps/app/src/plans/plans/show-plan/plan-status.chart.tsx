import { Statuts } from '@/app/plans/plans/components/card/statuts';
import type { RouterOutput } from '@tet/api';
import { Statut, statutEnumValues } from '@tet/domain/plans';

type Props = {
  counts: RouterOutput['plans']['fiches']['countBy'] | undefined;
  isLoading: boolean;
};

export const PlanStatus = ({ counts, isLoading }: Props) => {
  const statuts = statutEnumValues.reduce((acc, status) => {
    const { value, count } = counts?.countByResult[status] ?? {};
    if (value) {
      acc[status] = { count: count ?? 0, value: value as Statut };
    }
    return acc;
  }, {} as Record<Statut, { count: number; value: Statut }>);

  return (
    <Statuts
      statuts={statuts}
      fichesCount={counts?.total ?? 0}
      display="row"
      isLoading={isLoading}
      barClassName="h-2.5 mb-2"
    />
  );
};
