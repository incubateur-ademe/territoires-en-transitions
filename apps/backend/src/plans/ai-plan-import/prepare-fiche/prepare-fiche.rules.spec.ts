import assert from 'node:assert';
import { describe, expect, test } from 'vitest';
import { PrepareFicheRules } from './prepare-fiche.rules';

describe('PrepareFicheRules', () => {
  test('prépare une fiche sans configuration métier, complète les absences et conserve les sous-actions libres homonymes', () => {
    const input: Parameters<typeof PrepareFicheRules.prepare>[0] = {
      source: { key: 'action-1', location: 'Document, action 1' },
      axeKey: 'axe-1',
      code: 'action-reference',
      champs: {
        titre: 'Titre documentaire',
        description: null,
        objectifs: 'Objectifs documentaires',
        structures: [],
      },
      defaults: {
        titre: 'Titre de référence',
        description: 'Description de référence',
        objectifs: 'Objectifs de référence',
        structures: ['Structure de référence'],
      },
      sousActions: [
        {
          source: { key: 'enfant-1', location: 'Document, sous-action 1' },
          code: 'sous-action-reference',
          champs: { titre: 'Titre choisi' },
          defaults: { description: 'Description complémentaire' },
        },
        ...['enfant-2', 'enfant-3'].map((key) => ({
          source: { key, location: `Document, ${key}` },
          code: null,
          champs: { titre: 'Même titre' },
          defaults: {},
        })),
      ],
      complements: [
        {
          code: 'sous-action-reference',
          champs: { titre: 'Titre de référence' },
        },
        { code: 'sous-action-complementaire', champs: { titre: 'Complément' } },
      ],
    };
    const original = structuredClone(input);

    const result = PrepareFicheRules.prepare(input);

    assert(result.success, JSON.stringify(result));
    expect(result.data).toMatchObject({
      mode: 'create',
      axeKey: 'axe-1',
      code: 'action-reference',
      champs: {
        titre: 'Titre documentaire',
        description: 'Description de référence',
        objectifs: 'Objectifs documentaires',
        structures: ['Structure de référence'],
      },
    });
    expect(result.data.sousActions).toHaveLength(4);
    expect(result.data.sousActions[0]).toMatchObject({
      code: 'sous-action-reference',
      champs: {
        titre: 'Titre choisi',
        description: 'Description complémentaire',
      },
    });
    expect(
      result.data.sousActions.filter((item) => item.code === null)
    ).toHaveLength(2);
    expect(new Set(result.data.sousActions.map((item) => item.key)).size).toBe(
      4
    );
    expect(input).toEqual(original);
  });

  test('valide le titre et les dates fusionnées sans configuration métier', () => {
    const result = PrepareFicheRules.prepare({
      source: { key: 'action-1', location: 'Document, action 1' },
      axeKey: 'axe-1',
      code: null,
      champs: { titre: '   ', dateFin: '2025-12-31' },
      defaults: { dateDebut: '2026-01-01' },
      sousActions: [],
      complements: [],
    });

    assert(!result.success);
    expect(result.error).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'MISSING_FICHE_TITLE',
          kind: 'document-error',
          location: 'Document, action 1',
        }),
        expect.objectContaining({
          code: 'INVALID_FICHE_DATES',
          kind: 'document-error',
          location: 'Document, action 1',
        }),
      ])
    );
  });

  test.each(['titre absent', 'dates inversées', 'code dupliqué'])(
    'refuse un complément invalide : %s',
    (problem) => {
      const complement: Parameters<
        typeof PrepareFicheRules.prepare
      >[0]['complements'][number] = {
        code: 'complement',
        champs: { titre: 'Sous-action complémentaire' },
      };
      if (problem === 'titre absent') complement.champs.titre = null;
      if (problem === 'dates inversées') {
        complement.champs.dateDebut = '2026-12-31';
        complement.champs.dateFin = '2026-01-01';
      }
      const result = PrepareFicheRules.prepare({
        source: { key: 'action-1', location: 'Document, action 1' },
        axeKey: 'axe-1',
        code: null,
        champs: { titre: 'Action documentaire' },
        defaults: {},
        sousActions: [],
        complements:
          problem === 'code dupliqué'
            ? [complement, structuredClone(complement)]
            : [complement],
      });

      assert(!result.success);
      expect(result.error).toContainEqual(
        expect.objectContaining({
          code: 'INVALID_FICHE_DEFAULTS',
          kind: 'configuration-error',
          location: 'Document, action 1',
        })
      );
    }
  );

  test('refuse deux sous-actions documentaires portant le même code sans configuration métier', () => {
    const result = PrepareFicheRules.prepare({
      source: { key: 'action-1', location: 'Document, action 1' },
      axeKey: 'axe-1',
      code: null,
      champs: { titre: 'Action documentaire' },
      defaults: {},
      sousActions: ['enfant-1', 'enfant-2'].map((key) => ({
        source: { key, location: `Document, ${key}` },
        code: 'sous-action-reference',
        champs: { titre: 'Sous-action documentaire' },
        defaults: {},
      })),
      complements: [],
    });

    assert(!result.success);
    expect(result.error).toContainEqual(
      expect.objectContaining({
        code: 'DUPLICATE_FICHE_REFERENCE',
        kind: 'document-error',
        location: 'Document, enfant-2',
      })
    );
  });
});
