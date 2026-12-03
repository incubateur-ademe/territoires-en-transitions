import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SousIndicateursOutcomes } from '../sous-indicateurs-table-state.rules';
import { useSousIndicateursQueries } from './use-sous-indicateurs-queries';
import { useSousIndicateursTable } from './use-sous-indicateurs-table';

vi.mock('./use-sous-indicateurs-queries', () => ({
  useSousIndicateursQueries: vi.fn(),
}));

const PARENT_ID = 1;

const outcomesWithSecteurAndVecteurEnfants = (
  rootSegmentation: SousIndicateursOutcomes['rootSegmentation']
): SousIndicateursOutcomes => ({
  collectiviteId: 4999,
  rootSegmentation,
  nodes: {
    status: 'success',
    data: [
      { id: PARENT_ID, label: 'Parent', enfantIds: [2, 3] },
      {
        id: 2,
        label: 'Résidentiel',
        enfantIds: [],
        categoryNames: ['secteur'],
      },
      { id: 3, label: 'Gaz', enfantIds: [], categoryNames: ['vecteur'] },
    ],
  },
  valeurs: { status: 'success', data: [] },
  totals: { status: 'success', data: [] },
});

const segmentationOfTable = (
  rootSegmentation: SousIndicateursOutcomes['rootSegmentation']
) => {
  vi.mocked(useSousIndicateursQueries).mockReturnValue(
    outcomesWithSecteurAndVecteurEnfants(rootSegmentation)
  );
  const { result } = renderHook(() =>
    useSousIndicateursTable(PARENT_ID, {
      withTotals: true,
      segmentation: rootSegmentation,
    })
  );
  return result.current.status === 'ready'
    ? result.current.data.segmentation
    : undefined;
};

describe('useSousIndicateursTable', () => {
  it('construit le tableau sur la segmentation vecteur quand elle est choisie', () => {
    expect(segmentationOfTable('vecteur')).toBe('vecteur');
  });

  it('construit le tableau sur la segmentation secteur quand elle est choisie', () => {
    expect(segmentationOfTable('secteur')).toBe('secteur');
  });
});
