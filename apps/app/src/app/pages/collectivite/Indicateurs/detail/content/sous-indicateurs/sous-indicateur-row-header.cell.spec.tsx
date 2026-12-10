import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SousIndicateurRowHeaderCell } from './sous-indicateur-row-header.cell';

const renderCell = () =>
  render(
    <table>
      <tbody>
        <tr>
          <SousIndicateurRowHeaderCell
            color="#000000"
            actions={<button type="button">{'Action'}</button>}
          >
            {'Papier'}
          </SousIndicateurRowHeaderCell>
        </tr>
      </tbody>
    </table>
  );

describe('SousIndicateurRowHeaderCell', () => {
  it('ne montre le menu d’actions que quand la cellule est survolée ou porte le focus clavier, pas après un clic qui laisse le focus sur un bouton', () => {
    renderCell();

    const menu = screen.getByRole('button', { name: 'Action' }).parentElement
      ?.parentElement;
    const cell = screen.getByRole('rowheader');

    expect({
      cell: cell.classList.contains('group/row-header'),
      menu: menu?.className.split(' '),
    }).toEqual({
      cell: true,
      menu: expect.arrayContaining([
        'hidden',
        'group-hover/row-header:flex',
        'group-has-[:focus-visible]/row-header:flex',
      ]),
    });
  });

  it('masque la pastille tant qu’un champ de saisie est présent dans la cellule', () => {
    renderCell();

    const pill = screen.getByRole('button', { name: 'Action' }).parentElement;

    expect(pill?.className.split(' ')).toContain(
      'group-has-[input]/row-header:hidden'
    );
  });

  it('range les actions dans une pastille avec bordure et ombre', () => {
    renderCell();

    const pill = screen.getByRole('button', { name: 'Action' }).parentElement;

    expect(pill?.className.split(' ')).toEqual(
      expect.arrayContaining([
        'rounded-lg',
        'border',
        'bg-white',
        'shadow-card',
      ])
    );
  });
});
