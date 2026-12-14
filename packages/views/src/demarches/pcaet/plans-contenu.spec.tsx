import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { PlansContenu, type PlanContenuAffiche } from './plans-contenu';

const plan: PlanContenuAffiche = {
  id: 1,
  nom: 'Programme 2025',
  status: 'active',
  nbFiches: 3,
  fiches: [{ id: 10, titre: 'Fiche du plan' }],
  axes: [
    { id: 2, nom: '1. Habitat', depth: 1, fiches: [] },
    {
      id: 3,
      nom: '1.1 Rénovation',
      depth: 2,
      fiches: [{ id: 11, titre: 'Rénover les logements' }],
    },
    {
      id: 4,
      nom: '2. Mobilités',
      depth: 1,
      fiches: [{ id: 12, titre: 'Doubler la part du vélo' }],
    },
  ],
};

describe('PlansContenu', () => {
  test('sans option, les axes restent des titres, sans repli', () => {
    render(
      <PlansContenu plans={[plan]} emptyTitle="Vide" dataTestPrefix="test" />
    );

    expect(screen.getByText('1.1 Rénovation')).toBeTruthy();
    expect(screen.getByText('Rénover les logements')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '1. Habitat' })).toBeNull();
  });

  test('les axes et sous-axes se replient et se déplient', () => {
    render(
      <PlansContenu
        plans={[plan]}
        emptyTitle="Vide"
        dataTestPrefix="test"
        axesRepliables
      />
    );

    const habitat = screen.getByRole('button', { name: '1. Habitat' });
    const renovation = screen.getByRole('button', { name: '1.1 Rénovation' });
    expect(habitat.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Rénover les logements')).toBeTruthy();

    fireEvent.click(renovation);
    expect(renovation.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Rénover les logements')).toBeNull();

    fireEvent.click(habitat);
    expect(screen.queryByRole('button', { name: '1.1 Rénovation' })).toBeNull();
    expect(screen.getByText('Doubler la part du vélo')).toBeTruthy();

    fireEvent.click(habitat);
    expect(
      screen
        .getByRole('button', { name: '1.1 Rénovation' })
        .getAttribute('aria-expanded')
    ).toBe('true');
    expect(screen.getByText('Rénover les logements')).toBeTruthy();
  });

  test('les fiches passent par renderFiches, avec leur plan', () => {
    render(
      <PlansContenu
        plans={[plan]}
        emptyTitle="Vide"
        dataTestPrefix="test"
        axesRepliables
        renderFiches={(fiches, planDesFiches) => (
          <ul>
            {fiches.map((fiche) => (
              <li key={fiche.id}>{`${planDesFiches.nom} / ${fiche.titre}`}</li>
            ))}
          </ul>
        )}
      />
    );

    expect(screen.getByText('Programme 2025 / Fiche du plan')).toBeTruthy();
    expect(
      screen.getByText('Programme 2025 / Rénover les logements')
    ).toBeTruthy();
    expect(
      screen.getByText('Programme 2025 / Doubler la part du vélo')
    ).toBeTruthy();
  });
});
