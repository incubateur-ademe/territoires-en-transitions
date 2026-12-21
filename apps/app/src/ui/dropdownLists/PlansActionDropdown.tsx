import { generateTitle } from '@/app/utils/generate-title';
import { useListPlans } from '@/app/plans/plans/list-all-plans/data/use-list-plans';
import { useCollectiviteId } from '@tet/api/collectivites';
import {
  Option,
  SelectFilter,
  SelectMultiple,
  SelectFilterNoneOption,
  SelectMultipleProps,
} from '@tet/ui';

type Props = Omit<SelectMultipleProps, 'values' | 'onChange' | 'options'> & {
  type?: 'multiple' | 'filter';
  values?: number[];
  onChange: ({
    plans,
    selectedPlan,
  }: {
    plans?: number[];
    selectedPlan: number;
  }) => void;
  /** Option « Sans plan » en tête de liste, pour un filtre */
  noneOption?: SelectFilterNoneOption;
};

const PlansActionDropdown = ({
  type = 'filter',
  noneOption,
  ...props
}: Props) => {
  const collectiviteId = useCollectiviteId();
  const { plans } = useListPlans(collectiviteId);

  const options: Option[] = plans.map((plan) => ({
    value: plan.id,
    label: generateTitle(plan.nom),
  }));

  const sharedProps: SelectMultipleProps = {
    ...props,
    dataTest: props.dataTest ?? 'plans-action',
    values: props.values?.map((value) =>
      typeof value === 'string' ? parseInt(value) : value
    ),
    options,
    onChange: ({ values, selectedValue }) =>
      props.onChange({
        plans: values as number[],
        selectedPlan: selectedValue as number,
      }),
  };

  if (type === 'multiple') {
    return <SelectMultiple {...sharedProps} />;
  }

  return <SelectFilter {...sharedProps} noneOption={noneOption} />;
};

export default PlansActionDropdown;
