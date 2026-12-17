import { AuthRole } from '@tet/backend/users/models/auth.models';
import { failure, success, type Result } from '@tet/backend/utils/result.type';
import { describe, expect, it, vi } from 'vitest';
import type {
  IndicateurTotalReader,
  SousIndicateurRattache,
} from '@tet/domain/indicateurs';
import type { IndicateurValeursReadDenial } from '../indicateur-valeurs-read-access.service';
import type { ParentForTotals } from './get-indicateur-totals.repository';
import { GetIndicateurTotalsService } from './get-indicateur-totals.service';

const user = {
  id: '00000000-0000-0000-0000-000000000001',
  role: AuthRole.AUTHENTICATED,
} as never;

const input = { collectiviteId: 1, indicateurId: 42 };

type ValeurRow = {
  indicateurValeur: {
    indicateurId: number;
    dateValeur: string;
    resultat: number;
    objectif: number;
    calculAuto: boolean | null;
  };
};

const toValeurRow = ({
  indicateurId,
  dateValeur,
  resultat,
  objectif,
  calculAuto = false,
}: Omit<ValeurRow['indicateurValeur'], 'calculAuto'> &
  Partial<Pick<ValeurRow['indicateurValeur'], 'calculAuto'>>): ValeurRow => ({
  indicateurValeur: {
    indicateurId,
    dateValeur,
    resultat,
    objectif,
    calculAuto,
  },
});

const DEFAULT_VALEUR_ROWS = [
  toValeurRow({
    indicateurId: 7,
    dateValeur: '2022-01-01',
    resultat: 1.5,
    objectif: 10,
  }),
  toValeurRow({
    indicateurId: 8,
    dateValeur: '2022-01-01',
    resultat: 2.25,
    objectif: 20,
  }),
  toValeurRow({
    indicateurId: 7,
    dateValeur: '2023-01-01',
    resultat: 3,
    objectif: 11,
  }),
  toValeurRow({
    indicateurId: 8,
    dateValeur: '2023-01-01',
    resultat: 4,
    objectif: 21,
  }),
];

const complete = (valeur: number) => ({ status: 'complete', valeur });

const createService = ({
  readerResult = success('member') as Result<
    IndicateurTotalReader,
    IndicateurValeursReadDenial
  >,
  parent = {
    totalEstCumulDesSousIndicateurs: true,
    precision: 2,
    confidentiel: false,
  } as ParentForTotals | null,
  sousIndicateurs = [
    { id: 7, parentId: 42, confidentiel: false },
    { id: 8, parentId: 42, confidentiel: true },
  ],
  categoryNamesById = {},
  valeurRows = DEFAULT_VALEUR_ROWS,
}: {
  readerResult?: Result<IndicateurTotalReader, IndicateurValeursReadDenial>;
  parent?: ParentForTotals | null;
  sousIndicateurs?: SousIndicateurRattache[];
  categoryNamesById?: Record<number, string[]>;
  valeurRows?: readonly ValeurRow[];
} = {}) => {
  const repository = {
    getParentForTotals: vi.fn().mockResolvedValue(parent),
    listSousIndicateursRattaches: vi.fn().mockResolvedValue(sousIndicateurs),
    listCategoryNamesByIndicateurId: vi
      .fn()
      .mockResolvedValue(success(categoryNamesById)),
  };
  const valeursRepository = {
    listIndicateurValeurs: vi.fn().mockResolvedValue(success(valeurRows)),
  };
  const readAccessService = {
    resolveReader: vi.fn().mockResolvedValue(readerResult),
  };
  const service = new GetIndicateurTotalsService(
    repository as never,
    valeursRepository as never,
    readAccessService as never
  );
  return { service, repository, valeursRepository };
};

describe('GetIndicateurTotalsService', () => {
  it('rend à un membre les totaux de résultats et d’objectifs de chaque date, y compris la plus récente', async () => {
    const { service } = createService();

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      success([
        {
          dateValeur: '2022-01-01',
          resultat: complete(3.75),
          objectif: complete(30),
        },
        {
          dateValeur: '2023-01-01',
          resultat: complete(7),
          objectif: complete(32),
        },
      ])
    );
  });

  it('masque à un visiteur le résultat de la date du dernier résultat d’un sous-indicateur confidentiel mais pas l’objectif', async () => {
    const { service } = createService({ readerResult: success('visitor') });

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      success([
        {
          dateValeur: '2022-01-01',
          resultat: complete(3.75),
          objectif: complete(30),
        },
        {
          dateValeur: '2023-01-01',
          resultat: { status: 'hidden' },
          objectif: complete(32),
        },
      ])
    );
  });

  it('ne calcule aucun total quand le total du parent n’est pas le cumul de ses sous-indicateurs', async () => {
    const { service } = createService({
      parent: {
        totalEstCumulDesSousIndicateurs: false,
        precision: 2,
        confidentiel: false,
      },
    });

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      success([
        {
          dateValeur: '2022-01-01',
          resultat: { status: 'not-additive' },
          objectif: { status: 'not-additive' },
        },
        {
          dateValeur: '2023-01-01',
          resultat: { status: 'not-additive' },
          objectif: { status: 'not-additive' },
        },
      ])
    );
  });

  it('ne révèle à un visiteur que le statut non additif quand le total du parent n’est pas le cumul et qu’un sous-indicateur est confidentiel', async () => {
    const { service } = createService({
      readerResult: success('visitor'),
      parent: {
        totalEstCumulDesSousIndicateurs: false,
        precision: 2,
        confidentiel: false,
      },
    });

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      success([
        {
          dateValeur: '2022-01-01',
          resultat: { status: 'not-additive' },
          objectif: { status: 'not-additive' },
        },
        {
          dateValeur: '2023-01-01',
          resultat: { status: 'not-additive' },
          objectif: { status: 'not-additive' },
        },
      ])
    );
  });

  it('masque à un visiteur le résultat le plus récent d’un parent confidentiel', async () => {
    const { service } = createService({
      readerResult: success('visitor'),
      parent: {
        totalEstCumulDesSousIndicateurs: true,
        precision: 2,
        confidentiel: true,
      },
      sousIndicateurs: [
        { id: 7, parentId: 42, confidentiel: false },
        { id: 8, parentId: 42, confidentiel: false },
      ],
    });

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      success([
        {
          dateValeur: '2022-01-01',
          resultat: complete(3.75),
          objectif: complete(30),
        },
        {
          dateValeur: '2023-01-01',
          resultat: { status: 'hidden' },
          objectif: complete(32),
        },
      ])
    );
  });

  it('lit les valeurs de tous les descendants et rend incomplet un parent dont un sous-indicateur de bas niveau est vide', async () => {
    const { service, valeursRepository } = createService({
      sousIndicateurs: [
        { id: 7, parentId: 42, confidentiel: false },
        { id: 8, parentId: 7, confidentiel: false },
        { id: 9, parentId: 7, confidentiel: false },
      ],
      valeurRows: DEFAULT_VALEUR_ROWS.filter(
        ({ indicateurValeur }) => indicateurValeur.indicateurId === 8
      ),
    });

    const incomplete = {
      status: 'incomplete',
      filledCount: 0,
      expectedCount: 1,
    };

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      success([
        {
          dateValeur: '2022-01-01',
          resultat: incomplete,
          objectif: incomplete,
        },
        {
          dateValeur: '2023-01-01',
          resultat: incomplete,
          objectif: incomplete,
        },
      ])
    );
    expect(valeursRepository.listIndicateurValeurs).toHaveBeenCalledWith(
      {
        collectiviteId: 1,
        indicateurIds: [7, 8, 9],
        sources: ['collectivite'],
      },
      undefined
    );
  });

  describe('valeur propre d’un sous-indicateur intermédiaire', () => {
    const toServiceWithIntermediateValeur = (calculAuto: boolean | null) =>
      createService({
        sousIndicateurs: [
          { id: 7, parentId: 42, confidentiel: false },
          { id: 8, parentId: 7, confidentiel: false },
          { id: 9, parentId: 7, confidentiel: false },
        ],
        valeurRows: [
          toValeurRow({
            indicateurId: 7,
            dateValeur: '2022-01-01',
            resultat: 999,
            objectif: 999,
            calculAuto,
          }),
          toValeurRow({
            indicateurId: 8,
            dateValeur: '2022-01-01',
            resultat: 1,
            objectif: 10,
          }),
          toValeurRow({
            indicateurId: 9,
            dateValeur: '2022-01-01',
            resultat: 2,
            objectif: 20,
          }),
        ],
      });

    it('somme les sous-indicateurs quand la valeur de l’intermédiaire est calculée automatiquement', async () => {
      const { service } = toServiceWithIntermediateValeur(true);

      await expect(
        service.getIndicateurTotals(input, { user })
      ).resolves.toEqual(
        success([
          {
            dateValeur: '2022-01-01',
            resultat: complete(3),
            objectif: complete(30),
          },
        ])
      );
    });

    it('retient la valeur de l’intermédiaire quand son calcul automatique n’est pas renseigné', async () => {
      const { service } = toServiceWithIntermediateValeur(null);

      await expect(
        service.getIndicateurTotals(input, { user })
      ).resolves.toEqual(
        success([
          {
            dateValeur: '2022-01-01',
            resultat: complete(999),
            objectif: complete(999),
          },
        ])
      );
    });
  });

  it('ne lit que la source collectivité des sous-indicateurs du parent', async () => {
    const { service, valeursRepository } = createService();

    await service.getIndicateurTotals(input, { user });

    expect(valeursRepository.listIndicateurValeurs).toHaveBeenCalledWith(
      { collectiviteId: 1, indicateurIds: [7, 8], sources: ['collectivite'] },
      undefined
    );
  });

  it('rend une liste vide pour un parent sans sous-indicateur sans lire de valeur', async () => {
    const { service, valeursRepository } = createService({
      sousIndicateurs: [],
    });

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      success([])
    );
    expect(valeursRepository.listIndicateurValeurs).not.toHaveBeenCalled();
  });

  it('refuse sans le droit de lire les valeurs', async () => {
    const { service, repository } = createService({
      readerResult: failure('READ_DENIED'),
    });

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      failure('UNAUTHORIZED')
    );
    expect(repository.getParentForTotals).not.toHaveBeenCalled();
  });

  it('signale un parent introuvable dans la collectivité', async () => {
    const { service } = createService({ parent: null });

    await expect(service.getIndicateurTotals(input, { user })).resolves.toEqual(
      failure('NOT_FOUND')
    );
  });
  describe('segmentation', () => {
    const secteurEtVecteur = {
      sousIndicateurs: [
        { id: 7, parentId: 42, confidentiel: false },
        { id: 8, parentId: 42, confidentiel: false },
        { id: 9, parentId: 7, confidentiel: false },
      ],
      categoryNamesById: { 7: ['secteur'], 8: ['vecteur'] },
    };

    it('ne somme que les sous-indicateurs de la segmentation par défaut quand aucune n’est demandée', async () => {
      const { service, valeursRepository } = createService(secteurEtVecteur);

      await service.getIndicateurTotals(input, { user });

      expect(valeursRepository.listIndicateurValeurs).toHaveBeenCalledWith(
        { collectiviteId: 1, indicateurIds: [7, 9], sources: ['collectivite'] },
        undefined
      );
    });

    it('ne somme que les sous-indicateurs de la segmentation demandée', async () => {
      const { service, valeursRepository } = createService(secteurEtVecteur);

      await service.getIndicateurTotals(
        { ...input, segmentation: 'vecteur' },
        { user }
      );

      expect(valeursRepository.listIndicateurValeurs).toHaveBeenCalledWith(
        { collectiviteId: 1, indicateurIds: [8], sources: ['collectivite'] },
        undefined
      );
    });

    it('signale une segmentation que le parent n’a pas', async () => {
      const { service } = createService(secteurEtVecteur);

      await expect(
        service.getIndicateurTotals(
          { ...input, segmentation: 'filiere' },
          { user }
        )
      ).resolves.toEqual(failure('SEGMENTATION_UNAVAILABLE'));
    });

    it('rend une liste vide pour un parent sans sous-indicateur même quand une segmentation est demandée', async () => {
      const { service } = createService({ sousIndicateurs: [] });

      await expect(
        service.getIndicateurTotals(
          { ...input, segmentation: 'secteur' },
          { user }
        )
      ).resolves.toEqual(success([]));
    });

    it('lit les catégories de tous les sous-indicateurs du parent pour appliquer la segmentation par défaut à chaque niveau', async () => {
      const { service, repository } = createService(secteurEtVecteur);

      await service.getIndicateurTotals(input, { user });

      expect(repository.listCategoryNamesByIndicateurId).toHaveBeenCalledWith(
        { indicateurIds: [7, 8, 9], collectiviteId: 1 },
        undefined
      );
    });

    it('propage l’erreur de base de données de la lecture des catégories', async () => {
      const { service, repository } = createService(secteurEtVecteur);
      repository.listCategoryNamesByIndicateurId.mockResolvedValue(
        failure('DATABASE_ERROR')
      );

      await expect(
        service.getIndicateurTotals(input, { user })
      ).resolves.toEqual(failure('DATABASE_ERROR'));
    });
  });
});
