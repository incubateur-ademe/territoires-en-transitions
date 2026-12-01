import { matchFiches } from './match-fiches.rules';

const fiche = (id: number, titre: string | null) => ({ id, titre });
const action = (titre: string) => ({ titre });

describe('matchFiches', () => {
  it('rapproche par numéro quand les titres se ressemblent', () => {
    expect(
      matchFiches(
        [fiche(1, '2.1 Rénover les écoles')],
        [
          action('2.1 Rénover les écoles publiques'),
          action('2.2 Rénover la mairie'),
        ]
      )
    ).toEqual([{ ficheId: 1, match: 'numero', actionIndex: 0 }]);
  });

  it('ne rapproche pas deux titres différents au même numéro', () => {
    expect(
      matchFiches(
        [fiche(1, '3 Mobilités douces')],
        [action('3 Gestion des déchets')]
      )
    ).toEqual([{ ficheId: 1, match: 'aucun', actionIndex: null }]);
  });

  it('rapproche par titre exact sans tenir compte du numéro de l action', () => {
    expect(
      matchFiches(
        [fiche(1, 'Rénover les écoles')],
        [
          action('1.2 Rénover les écoles'),
          action('1.3 Rénover les écoles primaires'),
        ]
      )
    ).toEqual([{ ficheId: 1, match: 'titre_exact', actionIndex: 0 }]);
  });

  it('rapproche par titre proche', () => {
    expect(
      matchFiches(
        [fiche(1, 'Développer les motorisations alternatives des bus')],
        [action('4 Développer les motorisations propres des bus')]
      )
    ).toEqual([{ ficheId: 1, match: 'titre_proche', actionIndex: 0 }]);
  });

  it('rend ambiguës deux fiches au même titre pour une seule action', () => {
    expect(
      matchFiches(
        [fiche(1, 'Animation du PCAET'), fiche(2, 'Animation du PCAET')],
        [action('Animation du PCAET')]
      )
    ).toEqual([
      { ficheId: 1, match: 'ambigu', actionIndex: null },
      { ficheId: 2, match: 'ambigu', actionIndex: null },
    ]);
  });

  it('rend ambiguë une fiche aux deux actions proches sans exacte', () => {
    expect(
      matchFiches(
        [fiche(1, 'Rénover les écoles communales')],
        [
          action('Rénover les écoles communales primaires'),
          action('Rénover les écoles communales maternelles'),
        ]
      )
    ).toEqual([{ ficheId: 1, match: 'ambigu', actionIndex: null }]);
  });

  it('ne rapproche pas une fiche sans titre', () => {
    expect(
      matchFiches(
        [fiche(1, null), fiche(2, '  ')],
        [action('Animation du PCAET')]
      )
    ).toEqual([
      { ficheId: 1, match: 'aucun', actionIndex: null },
      { ficheId: 2, match: 'aucun', actionIndex: null },
    ]);
  });

  it('ne rend jamais une action pour deux fiches', () => {
    const titles = [
      'Rénover les écoles',
      'Rénover les écoles',
      'Animation du PCAET',
      'Développer le covoiturage',
      'Développer le covoiturage local',
      'Isoler les bâtiments publics',
      'Isoler les bâtiments',
      'Planter des arbres',
      'Planter des arbres en ville',
      'Réduire les déchets',
      'Réduire les déchets verts',
      'Mobilités douces',
      'Éclairage public',
      'Éclairage public économe',
      'Gestion de l eau',
      'Sensibiliser les habitants',
      'Sensibiliser les habitants au tri',
      'Achats durables',
      'Achats responsables',
      'Rénover la mairie',
    ];
    const fiches = titles.map((titre, i) => fiche(i + 1, titre));
    const actions = [
      ...titles.slice(0, 12).map((t, i) => action(`${i + 1} ${t}`)),
      action('Rénover les écoles'),
      action('Achats durables'),
    ];
    const result = matchFiches(fiches, actions);
    expect(result.map((r) => r.ficheId)).toEqual(fiches.map((f) => f.id));
    const used = result
      .filter((r) => r.actionIndex !== null)
      .map((r) => r.actionIndex);
    expect(new Set(used).size).toBe(used.length);
    result.forEach((r) =>
      expect(r.actionIndex === null).toBe(
        r.match === 'ambigu' || r.match === 'aucun'
      )
    );
  });

  it('ne rapproche jamais sur un numéro seul', () => {
    expect(matchFiches([fiche(1, 'Fiche 12')], [action('Fiche 12')])).toEqual([
      { ficheId: 1, match: 'aucun', actionIndex: null },
    ]);
    expect(
      matchFiches([fiche(1, 'Action 12')], [action('Action 12 bis')])
    ).toEqual([{ ficheId: 1, match: 'aucun', actionIndex: null }]);
  });

  it('ne laisse pas une passe plus large trancher une égalité', () => {
    expect(
      matchFiches(
        [fiche(1, 'Éco-rénover les écoles')],
        [action('Éco-rénover les écoles'), action('Éco rénover les écoles')]
      )
    ).toEqual([{ ficheId: 1, match: 'ambigu', actionIndex: null }]);
  });
});
