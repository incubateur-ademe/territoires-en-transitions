import { getYearsOptions } from '@/app/utils/get-years-options';
import { Badge, Select, TableCell } from '@tet/ui';
import { useRef } from 'react';
import { Controller } from 'react-hook-form';
import { useNoteForm } from './note-form.context';

export const NoteYearCell = () => {
  const { form, submitNote, isReadonly, note } = useNoteForm();
  const { yearsOptions } = getYearsOptions(20);
  const pendingSaveRef = useRef<Promise<void> | null>(null);
  const value = form.watch('year');

  const handleClose = () => {
    // The optimistic update can change note.dateNote before the save settles.
    if (pendingSaveRef.current) return pendingSaveRef.current;
    if (form.getValues('year') === new Date(note.dateNote).getFullYear()) {
      return;
    }

    pendingSaveRef.current = submitNote().finally(() => {
      pendingSaveRef.current = null;
    });
    return pendingSaveRef.current;
  };

  return (
    <TableCell
      className="font-bold text-primary-9 text-sm align-top"
      canEdit={!isReadonly}
      edit={{
        onClose: handleClose,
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
                  if (selectedYear && !pendingSaveRef.current) {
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
