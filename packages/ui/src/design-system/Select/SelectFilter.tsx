import { useEffect, useMemo, useState } from 'react';

import {
  SelectMultiple,
  SelectMultipleOnChangeArgs,
  SelectMultipleProps,
} from './SelectMultiple';
import { getFlatOptions, Option, OptionValue } from './utils';

/** constante pour gérer la sélection de tous les filtres */
export const ITEM_ALL = 'tous';
export const UNSELECT_LABEL = 'Désélectionner les options';

/** option complète ITEM_ALL */
export const itemAllOption = {
  label: UNSELECT_LABEL,
  value: ITEM_ALL,
};

/**
 * Option « Sans X » d'un filtre (« Sans pilote », « Sans thématique »…),
 * affichée en tête de liste. Elle est portée par un booléen à part
 * (`noPilote`, `noThematique`…), pas par les valeurs de la liste.
 */
export type SelectFilterNoneOption = {
  label: string;
  selected: boolean;
  onChange: (selected: boolean) => void;
  disabled?: boolean;
};

const NONE_OPTION_VALUE = '__none__';

export type SelectFilterProps = SelectMultipleProps & {
  noneOption?: SelectFilterNoneOption;
};

/**
 * Sélecteur multiple pour filtrer une liste avec option "Tous", et
 * éventuellement une option « Sans X »
 */
export const SelectFilter = ({
  values: valuesProp,
  options: optionsProp,
  onChange,
  noneOption,
  ...props
}: SelectFilterProps) => {
  const { label: noneLabel, disabled: noneDisabled } = noneOption ?? {};
  const options = useMemo(
    () =>
      noneLabel === undefined
        ? optionsProp
        : [
            {
              value: NONE_OPTION_VALUE,
              label: noneLabel,
              disabled: noneDisabled,
              pinned: true,
            } satisfies Option,
            ...optionsProp,
          ],
    [optionsProp, noneLabel, noneDisabled]
  );
  const isNoneSelected = !!noneOption?.selected;
  const values = useMemo(
    (): OptionValue[] | undefined =>
      isNoneSelected ? [NONE_OPTION_VALUE, ...(valuesProp ?? [])] : valuesProp,
    [valuesProp, isNoneSelected]
  );

  const [filterOptions, setFilterOptions] = useState(options);

  /** Valeurs permanentes, associées à des options `disabled` */
  const permanentValues = valuesProp?.filter((v) =>
    getFlatOptions(options).some((o) => o.value === v && o.disabled)
  );

  useEffect(() => {
    /** Valeurs restantes lorsque l'on a retiré les valeurs permanentes */
    const otherValues = values?.filter((v) =>
      getFlatOptions(options).some((o) => o.value === v && !o.disabled)
    );

    if (values && otherValues && otherValues.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFilterOptions([
        { label: UNSELECT_LABEL, value: ITEM_ALL },
        ...options,
      ]);
    } else {
      setFilterOptions(options);
    }
  }, [values, options]);

  // gère la sélection/déselection d'item dans la liste
  const handleChange = (args: SelectMultipleOnChangeArgs) => {
    // `NONE_OPTION_VALUE` n'est une sentinelle qu'avec une option « Sans X » :
    // sans elle, une option portant cette valeur est une option ordinaire
    if (noneOption && args.selectedValue === NONE_OPTION_VALUE) {
      noneOption.onChange(!noneOption.selected);
      return;
    }
    if (args.selectedValue !== ITEM_ALL) {
      onChange(
        noneOption
          ? {
              ...args,
              values: args.values?.filter(
                (value) => value !== NONE_OPTION_VALUE
              ),
            }
          : args
      );
      return;
    }
    if (noneOption?.selected && !noneOption.disabled) {
      noneOption.onChange(false);
    }
    if (permanentValues && permanentValues.length > 0) {
      onChange({ selectedValue: ITEM_ALL, values: permanentValues });
    } else {
      onChange({ selectedValue: ITEM_ALL });
    }
  };

  return (
    <SelectMultiple
      values={values}
      options={filterOptions}
      onChange={handleChange}
      {...props}
    />
  );
};
