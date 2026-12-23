import { fireEvent, render, screen } from '@testing-library/react';
import { RattachementsList } from './rattachements.list';

test('une fiche compte une fois et ses deux rôles se sélectionnent séparément', () => {
  const fiche = {
    id: '42',
    titre: 'Rénovation',
    deleted: false,
    sousAction: false,
    referentielId: null,
    status: null,
  };
  const onChange = vi.fn();
  render(
    <RattachementsList
      items={[
        { ...fiche, type: 'fichePilote', key: 'fichePilote:42' },
        { ...fiche, type: 'ficheReferent', key: 'ficheReferent:42' },
        {
          ...fiche,
          id: '43',
          titre: null,
          deleted: true,
          type: 'fichePilote',
          key: 'fichePilote:43',
        },
      ]}
      selection={{ keys: [], onChange }}
    />
  );
  expect(screen.getByText('1 fiche action, 1 fiche supprimée')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox', { name: /Personne élue/ }));
  expect(onChange).toHaveBeenCalledWith(['ficheReferent:42']);
});
