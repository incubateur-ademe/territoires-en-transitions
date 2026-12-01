import { FicheWithRelations } from '@tet/domain/plans';
import { pickEmptyFields } from './pick-empty-fields.rules';

const fiche = (overrides: Partial<FicheWithRelations>): FicheWithRelations =>
  ({
    id: 1,
    titre: 'Fiche reprise',
    description: null,
    pilotes: null,
    budgetPrevisionnel: null,
    axes: [],
    ...overrides,
  } as FicheWithRelations);

describe('pickEmptyFields', () => {
  test('remplit une description sans texte', () => {
    expect(
      pickEmptyFields(fiche({ description: '<p></p>' }), {
        description: '<p>Proposée</p>',
      })
    ).toEqual({ description: '<p>Proposée</p>' });
  });

  test('garde une description qui a du texte', () => {
    expect(
      pickEmptyFields(fiche({ description: '<p>Texte</p>' }), {
        description: '<p>Proposée</p>',
      })
    ).toEqual({});
  });

  test('remplit une description faite de balises et d’espaces insécables', () => {
    expect(
      pickEmptyFields(fiche({ description: '<p>&nbsp;</p><br>' }), {
        description: '<p>Proposée</p>',
      })
    ).toEqual({ description: '<p>Proposée</p>' });
  });

  test.each([
    ['une image seule', '<p><img src="schema.png"></p>'],
    ['une balise jamais refermée', '<p></p><script'],
    ['un « > » hors balise', '<p>></p>'],
  ])('garde une description qui contient %s', (_, description) => {
    expect(
      pickEmptyFields(fiche({ description }), {
        description: '<p>Proposée</p>',
      })
    ).toEqual({});
  });

  test('remplit des pilotes vides', () => {
    expect(
      pickEmptyFields(fiche({ pilotes: [] }), { pilotes: [{ tagId: 3 }] })
    ).toEqual({ pilotes: [{ tagId: 3 }] });
  });

  test('garde des pilotes déjà posés', () => {
    expect(
      pickEmptyFields(
        fiche({
          pilotes: [
            { tagId: 1, nom: 'Jeanne' },
          ] as FicheWithRelations['pilotes'],
        }),
        { pilotes: [{ tagId: 3 }] }
      )
    ).toEqual({});
  });

  test('remplit un budget prévisionnel nul', () => {
    expect(
      pickEmptyFields(fiche({ budgetPrevisionnel: null }), {
        budgetPrevisionnel: '12000',
      })
    ).toEqual({ budgetPrevisionnel: '12000' });
  });

  test('ne propose ni le titre, ni les axes, ni une valeur vide', () => {
    expect(
      pickEmptyFields(fiche({ titre: null, description: null }), {
        titre: 'Autre titre',
        axes: [{ id: 4 }],
        description: '<p> </p>',
        budgetPrevisionnel: null,
        pilotes: [],
      })
    ).toEqual({});
  });
});
