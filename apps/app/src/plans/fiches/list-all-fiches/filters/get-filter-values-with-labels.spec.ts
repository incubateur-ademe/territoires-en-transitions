import { describe, expect, it } from 'vitest';
import { buildLookupConfig } from './build-lookup-config';
import { getFilterValuesWithLabels } from './get-filter-values-with-labels';

const PILOTE_UUID = 'ccc3bc7c-3eb9-4d17-bec9-4dad77cfcefa';

const toLookupConfig = (
  overrides: Partial<Parameters<typeof buildLookupConfig>[0]>
) =>
  buildLookupConfig({
    plans: [],
    axes: [],
    personneOptions: [],
    services: [],
    thematiques: [],
    financeurs: [],
    structures: [],
    partenaires: [],
    libreTags: [],
    instanceGouvernanceTags: [],
    ...overrides,
  });

describe('getFilterValuesWithLabels', () => {
  it('rend le nom de la personne quand elle figure dans la liste', () => {
    const config = toLookupConfig({
      personneOptions: [{ value: PILOTE_UUID, label: 'Camille Dupont' }],
    });

    expect(
      getFilterValuesWithLabels(config, 'utilisateurPiloteIds', [PILOTE_UUID])
    ).toEqual([{ value: PILOTE_UUID, label: 'Camille Dupont' }]);
  });

  it("n'affiche jamais l'identifiant brut d'un pilote absent de la liste", () => {
    const config = toLookupConfig({});

    expect(
      getFilterValuesWithLabels(config, 'utilisateurPiloteIds', [PILOTE_UUID])
    ).toEqual([{ value: PILOTE_UUID, label: 'Inconnu' }]);
  });

  it("n'affiche jamais l'identifiant brut d'un référent absent de la liste", () => {
    const config = toLookupConfig({});

    expect(
      getFilterValuesWithLabels(config, 'utilisateurReferentIds', [PILOTE_UUID])
    ).toEqual([{ value: PILOTE_UUID, label: 'Inconnu' }]);
  });

  it("rend le nom de l'axe, ou « Sans titre » pour un axe sans nom", () => {
    const config = toLookupConfig({
      axes: [
        { id: 11, nom: 'Mobilité' },
        { id: 12, nom: null },
        { id: 13, nom: '' },
      ],
    });

    expect(getFilterValuesWithLabels(config, 'axesId', [11, 12, 13])).toEqual([
      { value: '11', label: 'Mobilité' },
      { value: '12', label: 'Sans titre' },
      { value: '13', label: 'Sans titre' },
    ]);
  });

  it('rend le libellé du secteur réglementaire', () => {
    expect(
      getFilterValuesWithLabels(toLookupConfig({}), 'secteursReglementaires', [
        'dechets',
        'foret_et_sols',
      ])
    ).toEqual([
      { value: 'dechets', label: 'Déchets' },
      { value: 'foret_et_sols', label: 'Forêt et sols' },
    ]);
  });

  it('rend la valeur telle quelle pour une catégorie sans table de résolution', () => {
    expect(getFilterValuesWithLabels({}, 'anneesNotes', ['2024'])).toEqual([
      { value: '2024', label: '2024' },
    ]);
  });

  it('transmet un identifiant numérique en chaîne, avec son libellé', () => {
    const config = toLookupConfig({
      plans: [{ id: 10, nom: 'Plan Climat' }],
    });

    expect(getFilterValuesWithLabels(config, 'planActionIds', [10])).toEqual([
      { value: '10', label: 'Plan Climat' },
    ]);
  });
});
