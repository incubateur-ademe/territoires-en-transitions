import '@testing-library/jest-dom/vitest';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { FicheNote } from '@tet/domain/plans';
import { describe, expect, it, vi } from 'vitest';
import { NoteFormProvider } from './note-form.context';
import { NoteYearCell } from './note.year.cell';

const year = new Date().getFullYear();
const note: FicheNote = {
  id: 1,
  dateNote: `${year}-01-01`,
  note: '<p>Note de suivi</p>',
  createdAt: `${year}-01-01T00:00:00.000Z`,
  modifiedAt: `${year}-01-01T00:00:00.000Z`,
  createdBy: null,
  modifiedBy: null,
};

const renderYearCell = (
  onUpsertNote = vi.fn().mockResolvedValue(undefined)
) => {
  render(
    <NoteFormProvider
      note={note}
      isReadonly={false}
      onUpsertNote={onUpsertNote}
    >
      <table>
        <tbody>
          <tr>
            <NoteYearCell />
          </tr>
        </tbody>
      </table>
    </NoteFormProvider>
  );
  return onUpsertNote;
};

describe('NoteYearCell', () => {
  it.each(['Échap', 'clic extérieur', 'chevron'])(
    "ferme le menu sans changer l'année par %s",
    async (interaction) => {
      const onUpsertNote = vi.fn().mockRejectedValue(new Error('Échec réseau'));
      renderYearCell(onUpsertNote);

      fireEvent.click(screen.getByRole('cell', { name: String(year) }));
      const option = await screen.findByRole('button', {
        name: String(year - 1),
      });

      if (interaction === 'Échap') {
        fireEvent.keyDown(option, { key: 'Escape' });
      } else if (interaction === 'clic extérieur') {
        fireEvent.pointerDown(document.body);
      } else {
        fireEvent.click(screen.getByRole('button', { name: 'ouvrir le menu' }));
      }

      await waitFor(() => expect(option).not.toBeInTheDocument());
      expect(screen.getByRole('cell')).toHaveTextContent(String(year));
      expect(onUpsertNote).not.toHaveBeenCalled();
    }
  );

  it('enregistre une seule fois la nouvelle année et ferme le menu', async () => {
    const onUpsertNote = renderYearCell();
    fireEvent.click(screen.getByRole('cell', { name: String(year) }));
    const option = await screen.findByRole('button', {
      name: String(year - 1),
    });

    fireEvent.click(option);

    await waitFor(() => expect(option).not.toBeInTheDocument());
    expect(onUpsertNote).toHaveBeenCalledExactlyOnceWith({
      id: note.id,
      note: note.note,
      dateNote: year - 1,
    });
  });

  it('conserve la nouvelle année après un échec et permet de réessayer', async () => {
    const onUpsertNote = vi
      .fn()
      .mockRejectedValueOnce(new Error('Échec réseau'))
      .mockResolvedValue(undefined);
    renderYearCell(onUpsertNote);
    fireEvent.click(screen.getByRole('cell', { name: String(year) }));
    const option = await screen.findByRole('button', {
      name: String(year - 1),
    });

    fireEvent.click(option);

    await waitFor(() => expect(onUpsertNote).toHaveBeenCalledTimes(1));
    expect(option).toBeInTheDocument();
    const trigger = screen.getByRole('button', { name: 'ouvrir le menu' });
    expect(trigger).toHaveTextContent(String(year - 1));

    fireEvent.click(trigger);

    await waitFor(() => expect(option).not.toBeInTheDocument());
    expect(onUpsertNote).toHaveBeenCalledTimes(2);
    expect(onUpsertNote).toHaveBeenLastCalledWith({
      id: note.id,
      note: note.note,
      dateNote: year - 1,
    });
  });
});
