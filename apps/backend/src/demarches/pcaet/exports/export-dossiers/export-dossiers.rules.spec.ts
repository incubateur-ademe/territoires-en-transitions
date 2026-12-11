import { describe, expect, it } from 'vitest';
import {
  describeFilters,
  detectWarnings,
  groupIndicateursByVolet,
  ExclusionReasonEnum,
  partitionDossiers,
  resolveDepotSource,
  toIndicateurLignes,
  toBaseOrigin,
} from './export-dossiers.rules';
import {
  makeDepot,
  makeIndicateur,
  makeLigne,
} from './export-dossiers.test-fixture';

const row = (
  id: number,
  attributs: {
    transition?: 'transmettre_pour_avis' | 'publier';
    type?: 'plan' | 'plan_expurge' | 'indicateurs';
    createdAt?: string;
  } = {}
) => ({
  id,
  transition: attributs.transition ?? 'publier',
  type: attributs.type ?? 'indicateurs',
  createdAt: attributs.createdAt ?? '2026-06-01T10:00:00Z',
  storagePath: null,
  filename: 'f.xlsx',
});

describe('partitionDossiers', () => {
  it('ne garde que les dépôts transmis à ce service, les autres avec leur motif', () => {
    const transmis = makeLigne({ demarcheId: 1 });
    const { toExport, excluded } = partitionDossiers([
      transmis,
      makeLigne({
        demarcheId: null,
        demandeAvisId: null,
        demarcheStatus: null,
        statut: 'aucun_depot',
      }),
      makeLigne({
        demarcheId: 2,
        demandeAvisId: null,
        demarcheStatus: 'en_elaboration',
      }),
      makeLigne({ demarcheId: 3, demandeAvisId: null }),
    ]);

    expect(toExport).toEqual([transmis]);
    expect(excluded.map(({ reason }) => reason)).toEqual([
      ExclusionReasonEnum.AUCUN_DEPOT,
      ExclusionReasonEnum.EN_ELABORATION,
      ExclusionReasonEnum.NON_TRANSMIS,
    ]);
  });
});

describe('resolveDepotSource', () => {
  it('retient les données de la dernière transition', () => {
    expect(
      resolveDepotSource('publie', [
        row(1, {
          transition: 'transmettre_pour_avis',
          createdAt: '2026-01-01T00:00:00Z',
        }),
        row(2, { transition: 'publier', createdAt: '2026-06-01T00:00:00Z' }),
      ])
    ).toEqual({
      type: 'fige',
      transition: 'publier',
      date: new Date('2026-06-01T00:00:00Z'),
      rowId: 2,
    });
  });

  it('un dossier instruit garde les valeurs transmises pour avis, pas celles du jour', () => {
    expect(
      resolveDepotSource('instruit', [
        row(1, { transition: 'transmettre_pour_avis' }),
      ])
    ).toMatchObject({ type: 'fige', transition: 'transmettre_pour_avis' });
  });

  it("une transition sans ligne d'indicateurs est un diagnostic vide, pas la base", () => {
    expect(
      resolveDepotSource('publie', [row(1, { type: 'plan' })])
    ).toMatchObject({ type: 'fige', rowId: null });
  });

  it('sans export figé, lit la base', () => {
    expect(resolveDepotSource('instruit_hors_plateforme', [])).toEqual({
      type: 'base',
    });
  });
});

describe('toBaseOrigin', () => {
  const date = new Date();
  it('provisoire tant que le dépôt n’est pas publié', () => {
    expect(toBaseOrigin('instruit_hors_plateforme', date).type).toBe(
      'provisoire'
    );
    expect(toBaseOrigin('instruit', date).type).toBe('provisoire');
    expect(toBaseOrigin('publie', date).type).toBe('base');
    expect(toBaseOrigin('archive', date).type).toBe('base');
  });
});

describe('toIndicateurLignes', () => {
  it("déduit l'année de référence par table de l'écran : un polluant peut différer d'un autre", () => {
    const depot = makeDepot({
      date: new Date('2026-06-01'),
      indicateurs: [
        makeIndicateur({
          identifiant: 'cae_4.aa',
          volet: 'Polluants atmosphériques',
          table: 'NOx',
          valeurs: [
            { annee: 2018, resultat: 10, objectif: null },
            { annee: 2021, resultat: 12, objectif: null },
            { annee: 2030, resultat: null, objectif: 5 },
          ],
        }),
        makeIndicateur({
          identifiant: 'cae_4.ab',
          label: 'Tertiaire',
          volet: 'Polluants atmosphériques',
          table: 'NOx',
          valeurs: [{ annee: 2018, resultat: 3, objectif: null }],
        }),
        makeIndicateur({
          identifiant: 'cae_4.ba',
          volet: 'Polluants atmosphériques',
          table: 'PM10',
          valeurs: [{ annee: 2019, resultat: 7, objectif: null }],
        }),
      ],
    });

    expect(
      toIndicateurLignes(depot).map((ligne) => [
        ligne.indicateur.identifiant,
        ligne.groupe,
        ligne.anneeReference,
        ligne.valeurReference,
        ligne.objectifs,
      ])
    ).toEqual([
      ['cae_4.aa', 'NOx', 2021, 12, [5, null, null]],
      // Même table, même année : sans résultat cette année-là, la cellule
      // reste vide plutôt que de reprendre 2018.
      ['cae_4.ab', 'NOx', 2021, null, [null, null, null]],
      ['cae_4.ba', 'PM10', 2019, 7, [null, null, null]],
    ]);
  });

  it("n'accepte pas une année postérieure à celle où les données ont été figées", () => {
    const [ligne] = toIndicateurLignes(
      makeDepot({
        date: new Date('2024-03-01'),
        indicateurs: [
          makeIndicateur({
            valeurs: [
              { annee: 2022, resultat: 1, objectif: null },
              { annee: 2025, resultat: 2, objectif: null },
            ],
          }),
        ],
      })
    );
    expect(ligne.anneeReference).toBe(2022);
  });

  it("n'a pas de groupe quand la table porte le nom du volet", () => {
    const [ligne] = toIndicateurLignes(
      makeDepot({ indicateurs: [makeIndicateur()] })
    );
    expect(ligne.groupe).toBeNull();
    expect(ligne.anneeReference).toBeNull();
  });
});

describe('groupIndicateursByVolet', () => {
  it("un onglet par onglet de l'écran, lignes dans l'ordre de l'écran puis par collectivité", () => {
    const ges = (identifiant: string, label: string) =>
      makeIndicateur({ identifiant, label });
    const volets = groupIndicateursByVolet([
      makeDepot({
        nom: 'Zeta',
        collectiviteId: 2,
        indicateurs: [
          ges('cae_1.c', 'Résidentiel'),
          ges('cae_1.d', 'Tertiaire'),
        ],
      }),
      makeDepot({
        nom: 'Alpha',
        collectiviteId: 1,
        indicateurs: [
          ges('cae_1.d', 'Tertiaire'),
          ges('cae_1.c', 'Résidentiel'),
        ],
      }),
    ]);

    expect(volets.map(({ volet }) => volet)).toEqual([
      'Émissions GES',
      'Polluants atmosphériques',
      'Séquestration carbone',
      'Consommation énergétique finale',
      'Énergies renouvelables',
    ]);
    expect(
      volets[0].lignes.map(
        (l) => `${l.indicateur.identifiant} ${l.depot.ligne.collectivite.nom}`
      )
    ).toEqual([
      'cae_1.c Alpha',
      'cae_1.c Zeta',
      'cae_1.d Alpha',
      'cae_1.d Zeta',
    ]);
  });

  it('garde à part « Chaleur » de la production et de la consommation', () => {
    const [, , , , enr] = groupIndicateursByVolet([
      makeDepot({
        indicateurs: [
          makeIndicateur({
            identifiant: 'conso_ENR_biomasse',
            volet: 'Énergies renouvelables',
            section: "Consommation d'énergie",
            table: 'Chaleur',
          }),
          makeIndicateur({
            identifiant: 'cae_3.ag',
            volet: 'Énergies renouvelables',
            section: "Production d'énergie",
            table: 'Chaleur',
          }),
        ],
      }),
    ]);
    expect(enr.lignes.map((l) => [l.section, l.groupe])).toEqual([
      ["Production d'énergie", 'Chaleur'],
      ["Consommation d'énergie", 'Chaleur'],
    ]);
  });
});

describe('detectWarnings', () => {
  it("signale un EPCI couvert par un Supra qui a aussi son dépôt, et plusieurs dépôts d'une collectivité", () => {
    const supra = makeDepot({
      nom: 'PETR du Pays',
      collectiviteId: 10,
      collectivitesCouvertes: [
        {
          id: 1,
          nom: 'CC Une',
          departementCode: '54',
          departementLibelle: null,
          regionCode: '44',
          regionLibelle: null,
          obligation: 'obligatoire',
        },
      ],
    });
    const warnings = detectWarnings([
      supra,
      makeDepot({ nom: 'CC Une', collectiviteId: 1, demarcheId: 1 }),
      makeDepot({ nom: 'CA Deux', collectiviteId: 2, demarcheId: 2 }),
      makeDepot({ nom: 'CA Deux', collectiviteId: 2, demarcheId: 3 }),
    ]);
    expect(warnings).toEqual([
      expect.stringMatching(/^Double compte possible : CC Une .*PETR du Pays/),
      expect.stringMatching(/^CA Deux a 2 dépôts/),
    ]);
  });

  it('signale un Supra retenu par un seul EPCI : ses valeurs couvrent aussi ceux hors filtres', () => {
    const epci = (id: number, nom: string, departementCode: string) => ({
      id,
      nom,
      departementCode,
      departementLibelle: null,
      regionCode: '44',
      regionLibelle: null,
      obligation: 'obligatoire' as const,
    });
    const dans54 = epci(1, 'CC Une', '54');
    const supra = makeDepot({
      nom: 'PETR du Pays',
      collectiviteId: 10,
      collectivitesCouvertes: [
        dans54,
        epci(2, 'CC Deux', '57'),
        epci(3, 'CC Trois', '88'),
      ],
      // Filtre sur le 54 : seul CC Une passe.
      couvertesRetenues: [dans54],
    });
    expect(detectWarnings([supra])).toEqual([
      'Valeurs plus larges que la sélection : le dépôt de PETR du Pays couvre 3 EPCI, dont 2 hors filtres (CC Deux, CC Trois) ; ses valeurs portent sur tout son territoire.',
    ]);
  });

  it('rien à signaler pour des dépôts distincts', () => {
    expect(
      detectWarnings([
        makeDepot({ collectiviteId: 1 }),
        makeDepot({ collectiviteId: 2 }),
      ])
    ).toEqual([]);
  });
});

describe('describeFilters', () => {
  it('rédige les filtres posés, et eux seuls, avec les libellés de l’écran', () => {
    expect(
      describeFilters(
        {
          statuts: ['en_instruction', 'depot_hors_plateforme', 'adopte'],
          obligations: [],
          regionCodes: undefined,
          departementCodes: ['54'],
          collectiviteIds: [7],
          recherche: 'agglo',
        },
        {
          regions: new Map(),
          departements: new Map([['54', 'Meurthe-et-Moselle']]),
          collectivites: new Map([[7, 'CA Sept']]),
        },
        { deposeAvis: true }
      )
    ).toEqual([
      // Comme le filtre de l'écran, pour un service qui rend l'avis.
      'Statuts : Soumis pour avis, Instruit hors plateforme, Adopté',
      'Départements : Meurthe-et-Moselle',
      'Collectivités : CA Sept',
      'Recherche : agglo',
    ]);
  });
});
