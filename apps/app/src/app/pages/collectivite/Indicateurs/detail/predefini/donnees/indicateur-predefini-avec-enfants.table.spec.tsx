import type { SousIndicateurOpenData } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-open-data.rules';
import {
  buildSousIndicateursTableData,
  type SousIndicateurNode,
  type SousIndicateursTableData,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { appLabels } from '@/app/labels/catalog';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing';
import {
  IndicateurPeriodes,
  IndicateurPeriodiciteEnum,
  type IndicateurDetaille,
  type Segmentation,
} from '@tet/domain/indicateurs';
import { describe, expect, it, vi } from 'vitest';
import type { PreparedData } from '../../../data/prepare-data';
import { NO_COMMENTAIRES } from '../../../table/indicateur-periode-commentaires.rules';
import { toIndicateurActions } from '../../../table/to-indicateur-actions.fixture';
import { IndicateurActionsProvider } from '../../context/indicateur-actions.context';
import {
  IndicateurChartProvider,
  type IndicateurChartValue,
} from '../../context/indicateur-chart.context';
import { IndicateurDataProvider } from '../../context/indicateur-data.context';
import { IndicateurSousIndicateursTableProvider } from '../../context/indicateur-sous-indicateurs-table.context';
import { IndicateurPredefiniAvecEnfantsTable } from './indicateur-predefini-avec-enfants.table';

const DATE = '2022-01-01';
const PERIODE = IndicateurPeriodes.fromYear(2022);
const PERIODE_LABEL = IndicateurPeriodes.format(PERIODE);

const toPreparedSource = ({
  source,
  libelle,
  valeur,
}: {
  source: string;
  libelle: string;
  valeur: number;
}) => ({
  source,
  libelle,
  metadonnees: [],
  calculAuto: false,
  type: 'resultat',
  valeurs: [
    {
      id: source === 'collectivite' ? 7 : undefined,
      calculAuto: false,
      periode: PERIODE,
      periodeLabel: PERIODE_LABEL,
      dateValeurISO: `${DATE}T00:00:00.000Z`,
      valeur,
      commentaire: null,
    },
  ],
});

const collectiviteSource = toPreparedSource({
  source: 'collectivite',
  libelle: 'Collectivité',
  valeur: 100,
});
const atmoSource = toPreparedSource({
  source: 'atmo',
  libelle: 'Atmo',
  valeur: 90,
});

const toPreparedData = (sources: unknown[]): PreparedData =>
  ({
    indicateurId: 1,
    dernierePeriodeModePrive: undefined,
    periodes: sources.length ? [PERIODE] : [],
    sources,
    donneesCollectivite: sources[0],
    valeursExistantes: sources.length
      ? [{ id: 7, periode: PERIODE, resultat: 100, objectif: undefined }]
      : [],
  } as unknown as PreparedData);

const toChart = (avecDonneesCollectivite: boolean): IndicateurChartValue =>
  ({
    chartInfo: {
      data: {
        valeurs: {
          resultats: toPreparedData([collectiviteSource, atmoSource]),
          objectifs: toPreparedData([]),
        },
      },
      sourceFilter: { avecDonneesCollectivite },
      getColorBySourceId: () => 'grey',
      getSourceLabel: (_source: string, label: string) => label,
    },
  } as unknown as IndicateurChartValue);

type ChildCategories = readonly [readonly string[], readonly string[]];

const SECTEUR_ET_VECTEUR: ChildCategories = [['secteur'], ['vecteur']];
const SANS_SEGMENTATION: ChildCategories = [[], []];

const toValeurs = (valeur: number) => [
  { dateValeur: DATE, resultat: valeur, objectif: null },
];

const toData = ({
  segmentation,
  childCategories,
}: {
  segmentation: Segmentation | undefined;
  childCategories: ChildCategories;
}): SousIndicateursTableData => {
  const nodes: SousIndicateurNode[] = [
    { id: 1, label: 'Parent', enfantIds: [11, 12] },
    {
      id: 11,
      label: 'Résidentiel',
      enfantIds: [],
      categoryNames: childCategories[0],
    },
    {
      id: 12,
      label: 'Électricité',
      enfantIds: [],
      categoryNames: childCategories[1],
    },
  ];
  return buildSousIndicateursTableData({
    rootId: 1,
    rootSegmentation: segmentation,
    nodesById: new Map(nodes.map((node) => [node.id, node])),
    valeursByIndicateurId: new Map([
      [1, toValeurs(100)],
      [11, toValeurs(40)],
      [12, toValeurs(60)],
    ]),
    totalsByIndicateurId: new Map(),
  });
};

const openData = new Map<number, SousIndicateurOpenData>([
  [
    11,
    {
      sources: [
        {
          id: 'atmo',
          label: 'Atmo',
          valeurs: [{ dateValeur: DATE, resultat: 35, objectif: null }],
        },
      ],
      moyenne: null,
    },
  ],
]);

const renderTable = ({
  segmentation,
  childCategories = SECTEUR_ET_VECTEUR,
  isReadonly = false,
  avecDonneesCollectivite = true,
  openDataOfChildren = openData,
}: {
  segmentation: Segmentation | undefined;
  childCategories?: ChildCategories;
  isReadonly?: boolean;
  avecDonneesCollectivite?: boolean;
  openDataOfChildren?: ReadonlyMap<number, SousIndicateurOpenData>;
}) => {
  const data = toData({ segmentation, childCategories });
  const saveValeur = vi.fn().mockResolvedValue(true);
  const deletePeriode = vi.fn().mockResolvedValue(undefined);
  const actions = toIndicateurActions();
  render(
    <IndicateurDataProvider
      value={{
        indicateur: {
          id: 1,
          titre: 'Émissions',
          unite: 'kt',
          periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
          sansValeurUtilisateur: false,
        } as IndicateurDetaille,
        canMutateIndicateur: true,
        canMutateValeur: true,
      }}
    >
      <IndicateurChartProvider value={toChart(avecDonneesCollectivite)}>
        <IndicateurActionsProvider value={actions}>
          <IndicateurSousIndicateursTableProvider
            value={{
              useSousIndicateursTable: () => ({
                status: 'ready',
                collectiviteId: 1,
                data,
              }),
              useSaveSousIndicateurValeur: () => saveValeur,
              useDeclareSousIndicateursPeriodes: () => vi.fn(),
              useDeleteSousIndicateursPeriode: () => deletePeriode,
              useDetachSousIndicateur: () => vi.fn(),
              useDeleteSousIndicateur: () => vi.fn(),
              useCreateSousIndicateur: () => vi.fn(),
              useRenameSousIndicateur: () => vi.fn(),
              useSousIndicateursOpenData: () => openDataOfChildren,
              useIndicateurPeriodeCommentaires: () => ({
                commentairesOf: () => NO_COMMENTAIRES,
                isReady: true,
                save: vi.fn(),
              }),
            }}
          >
            <IndicateurPredefiniAvecEnfantsTable
              isReadonly={isReadonly}
              segmentation={segmentation}
            />
          </IndicateurSousIndicateursTableProvider>
        </IndicateurActionsProvider>
      </IndicateurChartProvider>
    </IndicateurDataProvider>,
    { wrapper: withNuqsTestingAdapter() }
  );
  return { saveValeur, actions, deletePeriode };
};

const SOUS_NIVEAU = appLabels.indicateurSousIndicateurNiveau({ niveau: 2 });

const toRowHeaders = (): (string | null)[] =>
  screen
    .getAllByRole('rowheader')
    .map((header) => header.textContent?.trim() ?? null)
    .filter(
      (title) =>
        title?.toLowerCase() !==
        appLabels.commentaires({ plural: true }).toLowerCase()
    );

const expandSource = (label: string) =>
  fireEvent.click(
    screen.getByRole('button', {
      name: appLabels.indicateurSousIndicateurDeplier({ label }),
    })
  );

const getRowOf = (name: RegExp | string): HTMLElement => {
  const row = screen.getByRole('rowheader', { name }).closest('tr');
  if (row === null) {
    throw new Error(`Ligne introuvable pour ${name}`);
  }
  return row;
};

describe('IndicateurPredefiniAvecEnfantsTable', () => {
  it('affiche une ligne par source, la collectivité en premier, sans sous-indicateur tant que rien n’est déplié', () => {
    renderTable({ segmentation: undefined });

    expect(toRowHeaders()).toEqual([
      appLabels.indicateurSousIndicateursTotalDonneesCollectivite,
      'Atmo',
    ]);
  });

  it('déplie sous une source les seuls sous-indicateurs du type de segmentation choisi', () => {
    renderTable({ segmentation: 'secteur' });

    expandSource(appLabels.indicateurSousIndicateursTotalDonneesCollectivite);

    expect(toRowHeaders()).toEqual([
      appLabels.indicateurSousIndicateursTotalDonneesCollectivite,
      `Résidentiel ${SOUS_NIVEAU}`,
      'Atmo',
    ]);
  });

  it('déplie les sous-indicateurs de la segmentation par défaut quand aucune n’est choisie', () => {
    renderTable({ segmentation: undefined });

    expandSource(appLabels.indicateurSousIndicateursTotalDonneesCollectivite);

    expect(toRowHeaders()).toEqual([
      appLabels.indicateurSousIndicateursTotalDonneesCollectivite,
      `Résidentiel ${SOUS_NIVEAU}`,
      'Atmo',
    ]);
  });

  it('déplie les sous-indicateurs de la segmentation vecteur quand elle est choisie', () => {
    renderTable({ segmentation: 'vecteur' });

    expandSource(appLabels.indicateurSousIndicateursTotalDonneesCollectivite);

    expect(toRowHeaders()).toEqual([
      appLabels.indicateurSousIndicateursTotalDonneesCollectivite,
      `Électricité ${SOUS_NIVEAU}`,
      'Atmo',
    ]);
  });

  it('déplie tous les sous-indicateurs quand ils n’ont aucune segmentation', () => {
    renderTable({
      segmentation: undefined,
      childCategories: SANS_SEGMENTATION,
    });

    expandSource(appLabels.indicateurSousIndicateursTotalDonneesCollectivite);

    expect(toRowHeaders()).toEqual([
      appLabels.indicateurSousIndicateursTotalDonneesCollectivite,
      `Résidentiel ${SOUS_NIVEAU}`,
      `Électricité ${SOUS_NIVEAU}`,
      'Atmo',
    ]);
  });

  it("montre sous une autre source la valeur de chaque sous-indicateur, ou un tiret quand elle n'en a pas", () => {
    renderTable({
      segmentation: undefined,
      childCategories: SANS_SEGMENTATION,
    });

    expandSource('Atmo');

    expect(within(getRowOf(/^Résidentiel/)).getByText('35')).toBeDefined();
    expect(
      within(getRowOf(/^Électricité/)).getByText(
        appLabels.indicateurValeurSourceAbsente
      )
    ).toBeDefined();
  });

  it('laisse saisir la valeur d’un sous-indicateur sous la collectivité, pas sous une autre source', () => {
    renderTable({ segmentation: 'secteur' });

    expandSource(appLabels.indicateurSousIndicateursTotalDonneesCollectivite);
    const collectiviteCell = within(getRowOf(/^Résidentiel/));
    expect(
      collectiviteCell.getByRole('button', {
        name: `Résultat — ${PERIODE_LABEL}`,
      })
    ).toBeDefined();
  });

  it('ne laisse rien saisir sous une autre source', () => {
    renderTable({ segmentation: undefined });

    expandSource('Atmo');

    expect(
      within(getRowOf(/^Résidentiel/)).queryByRole('button', {
        name: `Résultat — ${PERIODE_LABEL}`,
      })
    ).toBeNull();
  });

  it('affiche sur la ligne de la collectivité la valeur propre du parent', () => {
    renderTable({
      segmentation: undefined,
      childCategories: SANS_SEGMENTATION,
    });

    expect(
      within(
        getRowOf(appLabels.indicateurSousIndicateursTotalDonneesCollectivite)
      ).getByText('100')
    ).toBeDefined();
  });

  it('affiche sur la ligne d’une autre source la valeur du parent pour cette source', () => {
    renderTable({ segmentation: undefined });

    expect(within(getRowOf('Atmo')).getByText('90')).toBeDefined();
  });

  it('ne supprime pas le résultat propre du parent quand le filtre masque les données de la collectivité', () => {
    const { deletePeriode } = renderTable({
      segmentation: undefined,
      avecDonneesCollectivite: false,
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: appLabels.indicateurSupprimerPeriode(PERIODE_LABEL),
      })
    );
    fireEvent.click(screen.getByRole('button', { name: appLabels.confirmer }));

    expect(deletePeriode.mock.calls[0][0].indicateurIds).toEqual([11, 12]);
  });

  it('montre dans la confirmation de suppression le résultat propre du parent pour la période, comme le tableau d’un indicateur sans sous-indicateur', () => {
    renderTable({ segmentation: undefined });

    fireEvent.click(
      screen.getByRole('button', {
        name: appLabels.indicateurSupprimerPeriode(PERIODE_LABEL),
      })
    );

    const resultatRow = within(screen.getByRole('dialog'))
      .getByRole('cell', { name: /^Résultat \(kt\)$/ })
      .closest('tr');
    expect(resultatRow?.textContent).toContain('100');
  });

  it('supprime aussi le résultat propre du parent quand les données de la collectivité sont affichées', () => {
    const { deletePeriode } = renderTable({ segmentation: undefined });

    fireEvent.click(
      screen.getByRole('button', {
        name: appLabels.indicateurSupprimerPeriode(PERIODE_LABEL),
      })
    );
    fireEvent.click(screen.getByRole('button', { name: appLabels.confirmer }));

    expect(deletePeriode.mock.calls[0][0].indicateurIds).toEqual([1, 11, 12]);
  });

  it('ne propose pas de commenter une période dont le résultat du parent est masqué par le filtre', () => {
    renderTable({ segmentation: undefined, avecDonneesCollectivite: false });

    expect(
      screen.queryByRole('button', {
        name: appLabels.indicateurCommentairesPeriode(PERIODE_LABEL),
      })
    ).toBeNull();
  });

  it('propose de commenter une période quand les données de la collectivité sont affichées', () => {
    renderTable({ segmentation: undefined });

    expect(
      screen.getByRole('button', {
        name: appLabels.indicateurCommentairesPeriode(PERIODE_LABEL),
      })
    ).toBeDefined();
  });

  it('laisse activer le mode privé du résultat du parent, et enregistre le choix', () => {
    const { actions } = renderTable({ segmentation: undefined });

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: appLabels.indicateurResultatRecentModePrive,
      })
    );

    expect(actions.updateIndicateur).toHaveBeenCalledWith({
      estConfidentiel: true,
    });
  });

  it('ne propose pas le mode privé en lecture seule', () => {
    renderTable({ segmentation: undefined, isReadonly: true });

    expect(
      screen.queryByRole('checkbox', {
        name: appLabels.indicateurResultatRecentModePrive,
      })
    ).toBeNull();
  });

  it('ajoute une colonne pour la période où seule une source open data a une valeur', () => {
    renderTable({
      segmentation: undefined,
      openDataOfChildren: new Map([
        [
          11,
          {
            sources: [
              {
                id: 'atmo',
                label: 'Atmo',
                valeurs: [
                  { dateValeur: '2020-01-01', resultat: 5, objectif: null },
                ],
              },
            ],
            moyenne: null,
          },
        ],
      ]),
    });

    expect(
      screen.getByRole('columnheader', {
        name: new RegExp(
          IndicateurPeriodes.format(IndicateurPeriodes.fromYear(2020))
        ),
      })
    ).toBeDefined();
  });

  it("signale sur la ligne de la collectivité l'écart avec la somme des sous-indicateurs affichés", () => {
    renderTable({ segmentation: 'secteur' });

    expect(
      within(
        getRowOf(appLabels.indicateurSousIndicateursTotalDonneesCollectivite)
      ).getByText('La somme des sous-indicateurs contredit ce total')
    ).toBeDefined();
  });

  it('ne signale rien quand les sous-indicateurs affichés totalisent la valeur du parent', () => {
    renderTable({
      segmentation: undefined,
      childCategories: SANS_SEGMENTATION,
    });

    expect(
      screen.queryByText('La somme des sous-indicateurs contredit ce total')
    ).toBeNull();
    expect(
      within(
        getRowOf(appLabels.indicateurSousIndicateursTotalDonneesCollectivite)
      ).queryByText(/contredit ce total/)
    ).toBeNull();
  });

  it("ne signale pas d'écart quand les sous-indicateurs d'une source sont incomplets et inférieurs au parent", () => {
    renderTable({
      segmentation: undefined,
      childCategories: SANS_SEGMENTATION,
    });

    expect(
      within(getRowOf('Atmo')).queryByText(/contredit ce total/)
    ).toBeNull();
  });
});
