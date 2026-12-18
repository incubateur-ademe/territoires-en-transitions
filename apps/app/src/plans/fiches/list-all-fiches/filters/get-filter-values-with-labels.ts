import { FilterValueWithLabel } from '@tet/ui';
import { FilterKeys } from './types';
import { LookupConfig } from './use-fiche-action-filters-data';

const getLabel = (config: LookupConfig | undefined, value: string): string => {
  if (!config) {
    return value;
  }
  const rawLabel = config.items?.find(
    (item: Record<string, unknown>) => `${item[config.key]}` === value
  )?.[config.valueKey];
  // un nom vide prend le libellé de repli, comme dans les menus (« Sans titre »)
  if (rawLabel != null && rawLabel !== '') {
    return String(rawLabel);
  }
  return config.fallbackLabel ?? value;
};

/** Valeurs d'un filtre, chacune avec le libellé affiché dans son badge */
export const getFilterValuesWithLabels = (
  lookupConfig: Partial<Record<FilterKeys, LookupConfig>>,
  categoryKey: FilterKeys,
  values: (string | number)[]
): FilterValueWithLabel[] =>
  values.map((value) => ({
    value: String(value),
    label: getLabel(lookupConfig[categoryKey], String(value)),
  }));
