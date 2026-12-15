import { getYearsOptions } from '@/app/utils/get-years-options';
import { Badge, Select, TableCell } from '@tet/ui';
import { Controller } from 'react-hook-form';
import { useNoteForm } from './note-form.context';

export const NoteYearCell = () => {
  const { form, submitNote, isReadonly, note } = useNoteForm();
  const { yearsOptions } = getYearsOptions(20);

  const value = form.watch('year');

  return (
    <TableCell
      className="font-bold text-primary-9 text-sm align-top"
      canEdit={!isReadonly}
      edit={{
        onClose: () => {
          if (
            form.getValues('year') !== new Date(note.dateNote).getFullYear()
          ) {
            return submitNote();
          }
        },
        renderOnEdit: ({ openState }) => (
          <Controller
            control={form.control}
            name="year"
            render={({ field: { onChange, value: fieldValue } }) => (
              <Select
                options={yearsOptions}
                values={fieldValue}
                custom={{
                  renderValueItem: ({ label }) => (
                    <Badge title={label} type="outlined" />
                  ),
                }}
                onChange={(selectedYear) => {
                  if (selectedYear) {
                    onChange(selectedYear as number);
                  }
                }}
                openState={openState}
                inlineEdit
              />
            )}
          />
        ),
      }}
    >
      {value}
    </TableCell>
  );
};
