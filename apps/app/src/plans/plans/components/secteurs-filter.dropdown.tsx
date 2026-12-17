import { SecteurReglementaire } from '@tet/domain/plans';
import { SelectFilter } from '@tet/ui';
import { SECTEUR_OPTIONS, toSecteursOrdonnes } from './filter-options';

/** Une action remonte si elle relève d'au moins un des secteurs choisis */
export const SecteursFilterDropdown = ({
  values,
  onChange,
  disabled,
  dataTest,
  small,
}: {
  values: SecteurReglementaire[];
  onChange: (secteurs: SecteurReglementaire[]) => void;
  disabled?: boolean;
  dataTest?: string;
  /** Variante compacte */
  small?: boolean;
}) => (
  <SelectFilter
    values={values}
    options={SECTEUR_OPTIONS}
    onChange={({ values }) =>
      onChange(toSecteursOrdonnes(Array.isArray(values) ? values : []))
    }
    disabled={disabled}
    isSearcheable
    dataTest={dataTest}
    small={small}
  />
);
