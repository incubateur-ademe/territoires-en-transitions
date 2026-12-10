import { COLLECTIVITE_SOURCE_ID } from '@tet/domain/indicateurs';
import { describe, expect, it } from 'vitest';
import {
  patchListWithUpsertedValeur,
  type PatchableValeursList,
  type UpsertedValeur,
} from './patch-list-with-upserted-valeur';

type ListedValeur = Record<string, unknown> & {
  id: number;
  dateValeur: string;
};

const toListedValeur = (
  overrides: Partial<ListedValeur> = {}
): ListedValeur => ({
  id: 1,
  collectiviteId: 3,
  dateValeur: '2022-01-01',
  periodicite: 'annuelle',
  resultat: 10,
  confidentiel: false,
  ...overrides,
});

const toList = ({
  valeurs,
  indicateurId = 7,
}: {
  valeurs: ListedValeur[];
  indicateurId?: number;
}): PatchableValeursList =>
  ({
    count: 1,
    indicateurs: [
      {
        definition: { id: indicateurId },
        totalValeursCount: valeurs.length,
        totalFilledValeursCount: valeurs.length,
        sources: {
          [COLLECTIVITE_SOURCE_ID]: {
            source: COLLECTIVITE_SOURCE_ID,
            metadonnees: [],
            libelle: '',
            ordreAffichage: null,
            valeurs,
          },
        },
      },
    ],
  } as unknown as PatchableValeursList);

const toUpserted = (overrides: Partial<UpsertedValeur> = {}): UpsertedValeur =>
  ({
    id: 1,
    collectiviteId: 3,
    indicateurId: 7,
    dateValeur: '2022-01-01',
    periodicite: 'annuelle',
    resultat: 12,
    resultatCommentaire: null,
    objectif: null,
    objectifCommentaire: null,
    metadonneeId: null,
    calculAuto: false,
    calculAutoIdentifiantsManquants: null,
    ...overrides,
  } as UpsertedValeur);

const valeursOf = (list: PatchableValeursList) =>
  list.indicateurs[0].sources[COLLECTIVITE_SOURCE_ID].valeurs;

describe('patchListWithUpsertedValeur', () => {
  it('remplace la valeur de même identifiant, sans les champs nuls, en gardant son indicateur de confidentialité', () => {
    const list = toList({ valeurs: [toListedValeur({ confidentiel: true })] });

    const patched = patchListWithUpsertedValeur({
      list,
      valeur: toUpserted({ resultat: 12 }),
    });

    expect(valeursOf(patched)).toEqual([
      toListedValeur({ resultat: 12, calculAuto: false, confidentiel: true }),
    ]);
  });

  it('insère une nouvelle date à sa place dans l’ordre chronologique', () => {
    const list = toList({
      valeurs: [
        toListedValeur({ id: 1, dateValeur: '2020-01-01' }),
        toListedValeur({ id: 2, dateValeur: '2024-01-01' }),
      ],
    });

    const patched = patchListWithUpsertedValeur({
      list,
      valeur: toUpserted({ id: 3, dateValeur: '2022-01-01' }),
    });

    expect(valeursOf(patched).map(({ dateValeur }) => dateValeur)).toEqual([
      '2020-01-01',
      '2022-01-01',
      '2024-01-01',
    ]);
  });

  it('met à jour les compteurs de valeurs et de valeurs renseignées', () => {
    const list = toList({ valeurs: [toListedValeur({ id: 1 })] });

    const [indicateur] = patchListWithUpsertedValeur({
      list,
      valeur: toUpserted({ id: 2, dateValeur: '2023-01-01', resultat: null }),
    }).indicateurs;

    expect(indicateur.totalValeursCount).toBe(2);
    expect(indicateur.totalFilledValeursCount).toBe(1);
  });

  it('crée la source de la collectivité pour un indicateur qui n’a encore aucune valeur', () => {
    const list = {
      count: 1,
      indicateurs: [
        {
          definition: { id: 7 },
          totalValeursCount: 0,
          totalFilledValeursCount: 0,
          sources: {},
        },
      ],
    } as unknown as PatchableValeursList;

    const patched = patchListWithUpsertedValeur({
      list,
      valeur: toUpserted({ id: 5 }),
    });

    expect(patched.indicateurs[0].sources[COLLECTIVITE_SOURCE_ID]).toEqual({
      source: COLLECTIVITE_SOURCE_ID,
      metadonnees: [],
      libelle: '',
      ordreAffichage: null,
      valeurs: [expect.objectContaining({ id: 5, resultat: 12 })],
    });
  });

  it('laisse la liste inchangée quand elle ne contient pas l’indicateur', () => {
    const list = toList({ valeurs: [toListedValeur()], indicateurId: 9 });

    expect(
      patchListWithUpsertedValeur({
        list,
        valeur: toUpserted({ indicateurId: 7 }),
      })
    ).toBe(list);
  });

  it('laisse la liste inchangée pour une valeur rattachée à une source de métadonnées', () => {
    const list = toList({ valeurs: [toListedValeur()] });

    expect(
      patchListWithUpsertedValeur({
        list,
        valeur: toUpserted({ metadonneeId: 42 }),
      })
    ).toBe(list);
  });
});
