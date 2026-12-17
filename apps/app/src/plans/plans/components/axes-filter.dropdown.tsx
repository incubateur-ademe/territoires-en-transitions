import { SelectFilter, SelectOption } from '@tet/ui';

/**
 * Filtre sur les axes (options : `toAxeOptions` ou `toAxesFilterOptions`).
 * Choisir un axe inclut ses sous-axes : c'est à l'appelant de le demander à
 * l'API (`withSousAxes`).
 */
export const AxesFilterDropdown = ({
  options,
  values,
  onChange,
  disabled,
  dataTest,
  small,
}: {
  options: SelectOption[];
  values: number[];
  onChange: (axeIds: number[]) => void;
  disabled?: boolean;
  dataTest?: string;
  /** Variante compacte */
  small?: boolean;
}) => (
  <SelectFilter
    values={values}
    options={options}
    onChange={({ values }) =>
      onChange(Array.isArray(values) ? values.map(Number) : [])
    }
    disabled={disabled || options.length === 0}
    isSearcheable
    dataTest={dataTest}
    small={small}
  />
);
