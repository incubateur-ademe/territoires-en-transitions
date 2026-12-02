import { normalizeExtractedActions } from '../../../ai-plan-import/adapters/extracted-action-to-import-action';
import {
  createEmptyExtractedAction,
  ExtractedAction,
} from '../../../ai-plan-import/models/extracted-action';
import {
  buildProposition,
  extractActionNumeros,
  unifyPropositionAxes,
} from './build-proposition.rules';

const document = {
  origin: 'case_programme' as const,
  fichierId: 1,
  filename: 'programme.pdf',
};

const action = (
  titre: string,
  overrides: Partial<ExtractedAction> = {}
): ExtractedAction => createEmptyExtractedAction({ titre, ...overrides });

const words = [
  'alpha',
  'bravo',
  'charlie',
  'delta',
  'echo',
  'foxtrot',
  'golf',
  'hotel',
  'india',
  'juliet',
];
const titleOf = (i: number) => `Programme ${words[i]} ${words[i]}`;

const build = (fichesCount: number, matchedCount: number) =>
  buildProposition({
    document,
    fiches: Array.from({ length: fichesCount }, (_, i) => ({
      id: i + 1,
      titre: titleOf(i),
    })),
    actions: Array.from({ length: matchedCount }, (_, i) => action(titleOf(i))),
  });

describe('buildProposition', () => {
  it('propose quand la couverture atteint le seuil', () => {
    const result = build(10, 7);
    expect(result.status).toBe('proposee');
    expect(result.motif).toBeNull();
    expect(result.proposition.stats).toEqual({
      fiches: 10,
      rapprochees: 7,
      actionsSansFiche: 0,
      coverage: 0.7,
    });
  });

  it('demande une relecture sous le seuil', () => {
    const result = build(10, 5);
    expect(result.status).toBe('a_relire');
    expect(result.motif).toBe('seuil_non_atteint');
  });

  it('demande une relecture sans aucune fiche', () => {
    const result = buildProposition({
      document,
      fiches: [],
      actions: [action('Rénover les écoles')],
    });
    expect(result.status).toBe('a_relire');
    expect(result.motif).toBe('seuil_non_atteint');
    expect(result.proposition.stats.coverage).toBe(0);
    expect(result.proposition.stats.actionsSansFiche).toBe(1);
  });

  it('range la fiche rapprochée dans le chemin d’axes de l’action', () => {
    const { proposition } = buildProposition({
      document,
      fiches: [{ id: 1, titre: 'Rénover les écoles' }],
      actions: [action('Rénover les écoles', { axe: 'A', sousAxe: 'B' })],
    });
    expect(proposition.fiches[0].axisPath).toEqual(['A', 'B']);
  });

  it('laisse à la racine une fiche non rapprochée', () => {
    const { proposition } = buildProposition({
      document,
      fiches: [{ id: 1, titre: 'Sans rapport' }],
      actions: [action('Rénover les écoles', { axe: 'A' })],
    });
    expect(proposition.fiches[0]).toMatchObject({
      match: 'aucun',
      axisPath: [],
      titre: null,
      enrich: false,
    });
  });

  describe('titre numéroté', () => {
    it('ajoute le numéro de l’action devant le titre de la fiche', () => {
      const { proposition } = buildProposition({
        document,
        fiches: [{ id: 1, titre: 'Rénover les écoles' }],
        actions: [action('2.1 Rénover les écoles publiques')],
      });
      expect(proposition.fiches[0].titre).toBe('2.1 Rénover les écoles');
    });

    it('laisse une fiche déjà numérotée', () => {
      const { proposition } = buildProposition({
        document,
        fiches: [{ id: 1, titre: '2.1 Rénover les écoles' }],
        actions: [action('2.1 Rénover les écoles publiques')],
      });
      expect(proposition.fiches[0].titre).toBeNull();
    });

    it('ne numérote pas quand deux actions portent le même numéro', () => {
      const { proposition } = buildProposition({
        document,
        fiches: [{ id: 1, titre: 'Rénover les écoles' }],
        actions: [
          action('1 Rénover les écoles publiques'),
          action('1 Isoler les gymnases'),
        ],
      });
      expect(proposition.fiches[0].match).not.toBe('aucun');
      expect(proposition.fiches[0].titre).toBeNull();
    });

    it('lit le numéro sur le titre brut, avant normalizeExtractedActions', () => {
      const raw = [
        action('Fiche n°12 : Rénover les écoles'),
        action('Action 3 - Développer le vélo'),
      ];
      const { actions } = normalizeExtractedActions(raw);
      expect(actions.map(({ titre }) => titre)).toEqual([
        '12 Rénover les écoles',
        '3 Développer le vélo',
      ]);

      const { proposition } = buildProposition({
        document,
        fiches: [
          { id: 1, titre: 'Rénover les écoles' },
          { id: 2, titre: 'Développer le vélo' },
        ],
        actions,
        numeros: extractActionNumeros(raw, actions),
      });

      expect(proposition.numeros).toEqual(['12', '3']);
      expect(proposition.fiches.map(({ titre }) => titre)).toEqual([
        '12 Rénover les écoles',
        '3 Développer le vélo',
      ]);
      expect(proposition.fiches.map(({ match }) => match)).toEqual([
        'titre_exact',
        'titre_exact',
      ]);
    });

    it('ne lit jamais un nombre en tête de titre comme un numéro', () => {
      const raw = [action('10 bornes de recharge')];
      const { actions } = normalizeExtractedActions(raw);
      const numeros = extractActionNumeros(raw, actions);
      expect(numeros).toEqual([null]);

      const { proposition } = buildProposition({
        document,
        fiches: [{ id: 1, titre: 'Bornes de recharge' }],
        actions,
        numeros,
      });

      expect(proposition.numeros).toEqual([null]);
      expect(proposition.fiches[0].titre).toBeNull();
    });

    it('ne numérote pas une fiche dont le titre commence par un chiffre', () => {
      const raw = [
        action('Fiche n°12 : Rénover les écoles'),
        action('Fiche n°7 : Créer 5 nouvelles plateformes logistiques'),
      ];
      const { actions } = normalizeExtractedActions(raw);

      const { proposition } = buildProposition({
        document,
        fiches: [
          { id: 1, titre: '12 Rénover les écoles' },
          { id: 2, titre: '5 nouvelles plateformes logistiques' },
        ],
        actions,
        numeros: extractActionNumeros(raw, actions),
      });

      expect(proposition.numeros).toEqual(['12', '7']);
      expect(proposition.fiches.map(({ actionIndex }) => actionIndex)).toEqual([
        0, 1,
      ]);
      expect(proposition.fiches.map(({ titre }) => titre)).toEqual([
        null,
        null,
      ]);
    });

    it('coupe le titre de la fiche, jamais le numéro', () => {
      const long = `Rénover ${'x'.repeat(290)}`;
      expect(long.length).toBe(298);
      const { proposition } = buildProposition({
        document,
        fiches: [{ id: 1, titre: long }],
        actions: [action(`12.3 ${long}`)],
      });
      const titre = proposition.fiches[0].titre ?? '';
      expect(titre.length).toBeGreaterThan(0);
      expect(titre.length).toBeLessThanOrEqual(300);
      expect(titre.startsWith('12.3 Rénover')).toBe(true);
    });
  });

  describe('enrich', () => {
    const enrichOf = (overrides: Partial<ExtractedAction>) =>
      buildProposition({
        document,
        fiches: [{ id: 1, titre: 'Rénover les écoles' }],
        actions: [action('Rénover les écoles', overrides)],
      }).proposition.fiches[0].enrich;
    const confidence = (score: number) => ({
      score,
      explication: '',
      amelioree: false,
    });

    it('refuse une confiance de 89', () => {
      expect(enrichOf({ confidence: confidence(89) })).toBe(false);
    });
    it('accepte une confiance de 90', () => {
      expect(enrichOf({ confidence: confidence(90) })).toBe(true);
    });
    it('refuse une confiance nulle hors tableur', () => {
      expect(enrichOf({ confidence: null })).toBe(false);
    });
    it('accepte une action épinglée', () => {
      expect(
        enrichOf({
          confidence: null,
          sourceTableur: { onglet: 'T', premiereLigne: 2, derniereLigne: 2 },
        })
      ).toBe(true);
    });
  });

  it('compte une action sans fiche sans créer d’entrée', () => {
    const { proposition } = buildProposition({
      document,
      fiches: [{ id: 1, titre: 'Rénover les écoles' }],
      actions: [
        action('Rénover les écoles'),
        action('Planter des arbres en ville'),
      ],
    });
    expect(proposition.fiches).toHaveLength(1);
    expect(proposition.stats.actionsSansFiche).toBe(1);
  });
});

describe('unifyPropositionAxes', () => {
  it('fond les axes d’une proposition enregistrée sans toucher aux fiches à la racine', () => {
    const { proposition } = buildProposition({
      document,
      fiches: [
        { id: 1, titre: titleOf(0) },
        { id: 2, titre: titleOf(1) },
        { id: 3, titre: 'Sans action' },
      ],
      actions: [
        action(titleOf(0), { axe: 'Axe 1 : Réduire les émissions' }),
        action(titleOf(1), { axe: 'Axe : Réduire les émissions' }),
      ],
    });

    const unified = unifyPropositionAxes(proposition);

    expect(unified.fiches.map(({ axisPath }) => axisPath)).toEqual([
      ['Axe 1 : Réduire les émissions'],
      ['Axe 1 : Réduire les émissions'],
      [],
    ]);
    expect(unifyPropositionAxes(unified)).toEqual(unified);
  });
});
