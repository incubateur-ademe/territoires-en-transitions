import { render, screen } from '@testing-library/react';
import type { IndicateurDetaille } from '@tet/domain/indicateurs';
import { describe, expect, it, vi } from 'vitest';
import type { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import {
  IndicateurActionsProvider,
  type IndicateurActionsValue,
} from '../../context/indicateur-actions.context';
import { IndicateurChartProvider } from '../../context/indicateur-chart.context';
import { IndicateurDataProvider } from '../../context/indicateur-data.context';
import { IndicateurPredefiniAvecEnfantsDonnees } from './indicateur-predefini-avec-enfants-donnees.view';

vi.mock('../../../Indicateur/detail/indicateur-detail.chart', () => ({
  default: () => <div role="img" aria-label="graphique" />,
}));
vi.mock(
  '../../content/sous-indicateurs/indicateur-sous-indicateurs-chart.view',
  () => ({
    IndicateurSousIndicateursChart: () => (
      <div role="img" aria-label="graphique des sous-indicateurs" />
    ),
  })
);
vi.mock('../../content/donnees/type-segmentation.select', () => ({
  TypeSegmentationSelect: () => <div role="group" aria-label="segmentation" />,
}));
vi.mock('../../content/donnees/indicateur-sources.select', () => ({
  IndicateurSourcesSelect: () => <div role="group" aria-label="sources" />,
}));
vi.mock('../../content/donnees/indicateur-personnalisation.view', () => ({
  IndicateurPersonnalisationSection: () => null,
}));
vi.mock('../../content/donnees/indicateur-commentaire.input', () => ({
  IndicateurCommentaireInput: () => null,
}));
vi.mock('./indicateur-predefini-avec-enfants.table', () => ({
  IndicateurPredefiniAvecEnfantsTable: ({
    segmentation,
  }: {
    segmentation: string | undefined;
  }) => (
    <div
      role="table"
      aria-label="tableau"
      data-segmentation={segmentation ?? ''}
    />
  ),
}));

const indicateur = {
  id: 10,
  collectiviteId: null,
  identifiantReferentiel: 'cae_1.a',
  titre: 'Consommation d’énergie finale',
  unite: 'GWh',
  periodicite: 'annuelle',
  commentaire: '',
  enfants: [
    { id: 11, titre: 'Résidentiel' },
    { id: 12, titre: 'Électricité' },
  ],
} as IndicateurDetaille;

const setSegmentation = vi.fn();

const renderDonnees = (
  typesSegmentation: string[],
  sourceOptions: string[] = [],
  segmentation: string | undefined = typesSegmentation[0]
) =>
  render(
    <IndicateurDataProvider
      value={{ indicateur, canMutateIndicateur: true, canMutateValeur: true }}
    >
      <IndicateurChartProvider
        value={{
          chartInfo: {
            sourceFilter: { availableOptions: sourceOptions },
            typesSegmentation,
            segmentation,
            setSegmentation,
          } as unknown as IndicateurChartInfo,
        }}
      >
        <IndicateurActionsProvider
          value={
            { updateCommentaire: vi.fn() } as unknown as IndicateurActionsValue
          }
        >
          <IndicateurPredefiniAvecEnfantsDonnees />
        </IndicateurActionsProvider>
      </IndicateurChartProvider>
    </IndicateurDataProvider>
  );

describe('IndicateurPredefiniAvecEnfantsDonnees', () => {
  it('affiche le graphique des valeurs, qui suit le type de segmentation choisi, et non le graphique empilé des sous-indicateurs', () => {
    renderDonnees(['secteur', 'vecteur']);

    expect(screen.getByRole('img', { name: 'graphique' })).toBeDefined();
    expect(
      screen.queryByRole('img', { name: 'graphique des sous-indicateurs' })
    ).toBeNull();
  });

  it('propose de basculer entre secteur et vecteur quand l’indicateur a plusieurs types de segmentation', () => {
    renderDonnees(['secteur', 'vecteur']);

    expect(screen.getByRole('group', { name: 'segmentation' })).toBeDefined();
  });

  it('ne propose aucun choix de segmentation quand il n’y en a qu’un', () => {
    renderDonnees(['secteur']);

    expect(screen.queryByRole('group', { name: 'segmentation' })).toBeNull();
  });

  it('place le choix de segmentation au-dessus du graphique', () => {
    renderDonnees(['secteur', 'vecteur']);

    const segmentation = screen.getByRole('group', { name: 'segmentation' });
    const chart = screen.getByRole('img', { name: 'graphique' });
    const table = screen.getByRole('table', { name: 'tableau' });

    expect(
      segmentation.compareDocumentPosition(chart) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      chart.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('propose le filtre de sources au-dessus du graphique quand plusieurs sources sont disponibles', () => {
    renderDonnees(['secteur', 'vecteur'], ['collectivite', 'insee']);

    const sources = screen.getByRole('group', { name: 'sources' });
    const chart = screen.getByRole('img', { name: 'graphique' });

    expect(
      sources.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('ne propose pas le filtre de sources quand une seule source est disponible', () => {
    renderDonnees(['secteur', 'vecteur'], ['collectivite']);

    expect(screen.queryByRole('group', { name: 'sources' })).toBeNull();
  });

  it('filtre le tableau sur la segmentation choisie', () => {
    renderDonnees(['secteur', 'vecteur'], [], 'vecteur');

    expect(
      screen.getByRole('table', { name: 'tableau' }).dataset.segmentation
    ).toBe('vecteur');
  });

  it('garde vecteur_filiere, type par défaut du graphique, pour un indicateur à quatre segmentations', () => {
    setSegmentation.mockClear();

    renderDonnees(
      ['autre', 'filiere', 'vecteur', 'vecteur_filiere'],
      [],
      'vecteur_filiere'
    );

    expect(
      screen.getByRole('table', { name: 'tableau' }).dataset.segmentation
    ).toBe('vecteur_filiere');
    expect(setSegmentation).not.toHaveBeenCalled();
  });

  it('propose les quatre segmentations d’un indicateur de production d’énergie renouvelable', () => {
    renderDonnees(['autre', 'filiere', 'vecteur', 'vecteur_filiere']);

    expect(screen.getByRole('group', { name: 'segmentation' })).toBeDefined();
  });

  it('aligne le graphique sur la segmentation par défaut quand la sienne n’est pas proposée par l’indicateur', () => {
    setSegmentation.mockClear();

    renderDonnees(['secteur', 'vecteur'], [], 'filiere');

    expect(
      screen.getByRole('table', { name: 'tableau' }).dataset.segmentation
    ).toBe('secteur');
    expect(setSegmentation).toHaveBeenCalledWith('secteur');
  });

  it("transmet au tableau l'unique segmentation du graphique, sans proposer de choix", () => {
    setSegmentation.mockClear();

    renderDonnees(['vecteur'], [], 'vecteur');

    expect(
      screen.getByRole('table', { name: 'tableau' }).dataset.segmentation
    ).toBe('vecteur');
    expect(screen.queryByRole('group', { name: 'segmentation' })).toBeNull();
    expect(setSegmentation).not.toHaveBeenCalled();
  });

  it('ne donne au sélecteur de segmentation que la largeur nécessaire', () => {
    renderDonnees(['secteur', 'vecteur']);

    expect(
      screen.getByRole('group', { name: 'segmentation' }).parentElement
        ?.className
    ).toContain('w-fit');
  });
});
