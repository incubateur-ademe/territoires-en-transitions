import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { FicheCarte, type FicheCarteData } from './fiche.carte';

const fiche: FicheCarteData = {
  id: 1,
  titre: 'Rénover 3 000 logements par an',
  priorite: 'Élevé',
  statut: 'En cours',
  dateDebut: '2025-01-15T00:00:00Z',
  dateFin: '2028-12-15T00:00:00Z',
  pilotes: [{ nom: 'Élise Martin' }, { nom: 'Direction de l’habitat' }],
  modifieLe: '2026-10-02T09:00:00Z',
  jauge: 40,
  jaugeModifieeLe: '2026-09-01T09:00:00Z',
};

describe('FicheCarte', () => {
  test('affiche titre, priorité, statut, plan, dates, pilotes, modification et jauge', () => {
    render(<FicheCarte fiche={fiche} planNom="Programme 2025" />);

    expect(screen.getByText('Rénover 3 000 logements par an')).toBeTruthy();
    expect(screen.getByText('Élevé')).toBeTruthy();
    expect(screen.getByText('En cours')).toBeTruthy();
    expect(screen.getByText('Programme 2025')).toBeTruthy();
    expect(screen.getByText(/janv\. 2025 → déc\. 2028/)).toBeTruthy();
    expect(
      screen.getByText(/Élise Martin, Direction de l’habitat/)
    ).toBeTruthy();
    expect(screen.getByText('Modifié le 02/10/2026')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '40'
    );
  });

  test('une action abandonnée n’a pas de jauge', () => {
    render(<FicheCarte fiche={{ ...fiche, statut: 'Abandonné' }} />);

    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
