import { describe, expect, it } from 'vitest';
import type { DocumentValueResponse } from './document-value.schema';
import { DocumentValues } from './document-values.rules';

const value = (
  key: string,
  numberId: number,
  quote: string,
  yearId: number | null = null,
  unit: string | null = null
) => ({ key, numberId, quote, yearId, unit });

const extracted = (
  values: DocumentValueResponse['values']
): DocumentValueResponse => ({
  status: 'extracted',
  values,
  rejection: null,
});

describe('DocumentValues', () => {
  it('distingue les listes des noms composés sans déduire une absence du texte', () => {
    const names = (text: string) =>
      DocumentValues.names(DocumentValues.nameGroups(text));
    expect(
      names(
        '"Agence, antenne Nord", DDT (eau, forêt) ; -\n• /\n• ADEME / Région / Communes\n- Ademe'
      )
    ).toEqual([
      '"Agence, antenne Nord"',
      'DDT (eau, forêt)',
      'ADEME',
      'Région',
      'Communes',
    ]);
    const direction =
      "Direction régionale de l'environnement, de l'aménagement et du logement";
    expect(names(direction)).toEqual([direction]);
    expect(names('NC')).toEqual(['NC']);
    expect(
      DocumentValues.names(
        DocumentValues.nameGroups('ADEME,\nRégion / \nCommunes', 'pdf')
      )
    ).toEqual(['ADEME', 'Région', 'Communes']);
  });

  it('refuse de masquer un sigle, une valeur ou un nom composé', () => {
    for (const quote of ['NC', 'Réseau 31', 'Non', 'Agence, Région']) {
      expect(
        DocumentValues.hasNameEvidence([quote], [{ quote, status: 'absent' }])
      ).toBe(false);
    }
    expect(
      DocumentValues.hasNameEvidence(
        ['DDT (Eau, Forêt)'],
        [
          { quote: 'DDT (Eau', status: 'name' },
          { quote: 'Forêt)', status: 'name' },
        ]
      )
    ).toBe(false);
  });

  it('refuse un pilote inventé, incomplet ou confondu avec une liste', () => {
    for (const [source, quote] of [
      ['Léa Martin', 'Léa Dupont'],
      ['ADEME', 'ADEME'],
      ['Léa Martin, ADEME', 'Léa Martin, ADEME'],
    ]) {
      expect(
        DocumentValues.hasNameEvidence([source], [{ quote, status: 'person' }])
      ).toBe(false);
    }
  });

  it('conserve les occurrences distinctes et permet une année commune', () => {
    const text = 'En 2030, 2030 bâtiments et 2 écoles';
    expect(DocumentValues.numbers(text)).toEqual([
      { id: 0, text: '2030', start: 3, end: 7 },
      { id: 1, text: '2030', start: 9, end: 13 },
      { id: 2, text: '2', start: 27, end: 28 },
    ]);
    expect(
      DocumentValues.hasEvidence(
        text,
        extracted([
          value('parc', 1, text, 0, 'bâtiments'),
          value('ecoles', 2, text, 0, 'écoles'),
        ])
      )
    ).toBe(true);
  });

  it.each([
    {
      reason: 'citation partielle',
      text: 'Parc prévu : 18',
      values: [value('parc', 0, '1')],
    },
    {
      reason: 'séparateur ambigu sans troncature du nombre suivant',
      text: 'Parc prévu : 8 2030',
      values: [value('parc', 0, '8 203')],
    },
    {
      reason: 'occurrence réutilisée',
      text: 'Parc prévu : 8',
      values: [
        value('parc', 0, 'Parc prévu : 8'),
        value('ecoles', 0, 'Parc prévu : 8'),
      ],
    },
    {
      reason: 'quantité et année confondues',
      text: 'Parc prévu : 2030',
      values: [value('parc', 0, 'Parc prévu : 2030', 0)],
    },
    {
      reason: 'année sans occurrence',
      text: 'Parc prévu : 8',
      values: [value('parc', 0, 'Parc prévu : 8', 1)],
    },
    {
      reason: 'année hors de la citation',
      text: 'Parc prévu : 8 ; échéance 2030',
      values: [value('parc', 0, 'Parc prévu : 8', 1)],
    },
    {
      reason: 'quantité omise égale à une année',
      text: 'Parc prévu : 8 bâtiments en 2030 ; écoles prévues : 2030 bâtiments',
      values: [
        value('parc', 0, 'Parc prévu : 8 bâtiments en 2030', 1, 'bâtiments'),
      ],
    },
    {
      reason: 'clé répétée',
      text: 'Parc prévu : 8 ; écoles prévues : 2',
      values: [
        value('parc', 0, 'Parc prévu : 8'),
        value('parc', 1, 'écoles prévues : 2'),
      ],
    },
    {
      reason: 'unité tronquée',
      text: 'énergie prévue : 42 MWh',
      values: [value('energie', 0, 'énergie prévue : 42 MWh', null, 'Wh')],
    },
  ])('refuse des preuves incohérentes : $reason', ({ text, values }) => {
    expect(DocumentValues.hasEvidence(text, extracted(values))).toBe(false);
  });

  it('ne confond pas Non et zéro avec une absence déclarée', () => {
    for (const text of ['Non', '0', 'mesure ０', '']) {
      expect(
        DocumentValues.hasEvidence(text, {
          status: 'absent',
          values: [],
          quote: text,
          rejection: null,
        })
      ).toBe(false);
    }
    const text = 'Pas encore mesuré';
    expect(
      DocumentValues.hasEvidence(text, {
        status: 'absent',
        values: [],
        quote: text,
        rejection: null,
      })
    ).toBe(true);
    expect(
      DocumentValues.hasEvidence(text, {
        status: 'retained',
        values: [],
        quote: 'mesuré',
        rejection: null,
      })
    ).toBe(false);
    expect(
      DocumentValues.hasEvidence(text, {
        status: 'retained',
        values: [],
        quote: text,
        rejection: null,
      })
    ).toBe(true);
  });
});
