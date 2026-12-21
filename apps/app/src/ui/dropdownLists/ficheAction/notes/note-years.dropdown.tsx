import { getYearsOptions } from '@/app/utils/get-years-options';
import { SelectFilter, SelectProps } from '@tet/ui';

type Props = Omit<SelectProps, 'values' | 'onChange' | 'options'> & {
  values?: string[];
  onChange: (value: string[]) => void;
};

export const NoteYearsDropdown = ({ onChange, values, ...props }: Props) => {
  return (
    <SelectFilter
      {...props}
      values={values ?? undefined}
      dataTest={'anneesNote'}
      options={getYearsOptions(1).yearsOptions}
      onChange={({ values }) => {
        onChange(values as string[]);
      }}
    />
  );
};
