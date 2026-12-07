import { describe, expect, it } from 'vitest';
import type { IndicateurValeurAvecMetadonnesDefinition } from '../../../indicateurs';
import {
  hasPcaetDiagnosticExportData,
  toPcaetDiagnosticExport,
} from './demarche-pcaet-diagnostic-export.rules';
import {
  pcaetDiagnosticExportSchema,
  type PcaetDiagnosticExport,
} from './demarche-pcaet-diagnostic-export.schema';
import { buildPcaetDiagnosticIndicateurTables } from './demarche-pcaet-diagnostic-tables.rules';
import {
  ALL_PCAET_DIAGNOSTIC_INDICATEUR_IDS,
  PCAET_DIAGNOSTIC_INDICATEURS,
} from './demarche-pcaet-diagnostic.config';
import type {
  PcaetDiagnostic,
  PcaetDiagnosticIndicateur,
  PcaetDiagnosticIndicateurParentConfig,
  PcaetDiagnosticVulnerabilite,
} from './demarche-pcaet-diagnostic.schema';
import type {
  DemarchePcaetVulnerabiliteLigne,
  DemarchePcaetVulnerabiliteThematique,
} from './demarche-pcaet-vulnerabilite.schema';

const makeDefinition = (
  id: number,
  identifiantReferentiel: string,
  isApplicable = true
): PcaetDiagnosticIndicateur =>
  ({
    id,
    identifiantReferentiel,
    titre: `Titre ${identifiantReferentiel}`,
    unite: 'kt',
    isApplicable,
  } as PcaetDiagnosticIndicateur);

const leaf = (indicateurDefinitionId: string) => ({
  label: `Libellé ${indicateurDefinitionId}`,
  indicateurDefinitionId,
});

const GES: PcaetDiagnosticIndicateurParentConfig = {
  code: 'ges',
  label: 'GES',
  icon: 'fire-line',
  indicateurDefinitionId: 'ges',
  referenceYearApplyLevel: 'parent',
  children: [leaf('ges.a'), leaf('ges.b')],
};

const POLLUANTS: PcaetDiagnosticIndicateurParentConfig = {
  code: 'polluants',
  label: 'Polluants',
  icon: 'haze-2-line',
  indicateurDefinitionId: 'polluants',
  referenceYearApplyLevel: 'child',
  children: [
    { ...leaf('nox'), children: [leaf('nox.a'), leaf('nox.b')] },
    { ...leaf('pm10'), children: [leaf('pm10.a')] },
  ],
};

const definitions = [
  makeDefinition(1, 'ges'),
  makeDefinition(2, 'ges.a'),
  makeDefinition(3, 'ges.b'),
  makeDefinition(10, 'nox'),
  makeDefinition(11, 'nox.a'),
  makeDefinition(12, 'nox.b'),
  makeDefinition(20, 'pm10'),
  makeDefinition(21, 'pm10.a'),
];

const makeValeur = (
  indicateurId: number,
  {
    annee = 2022,
    resultat = 1,
    objectif = null,
  }: { annee?: number; resultat?: number | null; objectif?: number | null } = {}
) =>
  ({
    indicateurValeur: {
      periodicite: 'annuelle',
      dateValeur: `${annee}-01-01`,
      resultat,
      objectif,
    },
    indicateurDefinition: { id: indicateurId, periodicite: 'annuelle' },
    indicateurSourceMetadonnee: {
      id: 7,
      sourceId: 'pcaet-collectivite',
      dateVersion: '2026-01-01',
    },
  } as unknown as IndicateurValeurAvecMetadonnesDefinition);

const thematique = (
  id: number,
  label: string,
  parentId: number | null = null,
  code: string | null = null
): DemarchePcaetVulnerabiliteThematique => ({
  id,
  code,
  label,
  parentId,
  requis: false,
  isSocle: code !== null,
});

const ligneVierge = (
  thematiqueId: number
): DemarchePcaetVulnerabiliteLigne => ({
  thematiqueId,
  niveauMaintenant: null,
  niveau2050: null,
  niveau2100: null,
  objectifs2050: null,
  objectifs2100: null,
});

const makeVulnerabilite = (
  thematiques: DemarchePcaetVulnerabiliteThematique[] = [],
  lignes: DemarchePcaetVulnerabiliteLigne[] = []
): PcaetDiagnosticVulnerabilite => ({
  code: 'vulnerabilite_territoire',
  label: 'Vulnérabilité du territoire',
  icon: 'map-2-line',
  horizons: [2050, 2100],
  thematiques,
  lignes,
});

const makeDiagnostic = ({
  configs = [GES],
  valeurs = [],
  indicateurDefinitions = definitions,
  vulnerabilite = makeVulnerabilite(),
}: {
  configs?: readonly PcaetDiagnosticIndicateurParentConfig[];
  valeurs?: IndicateurValeurAvecMetadonnesDefinition[];
  indicateurDefinitions?: PcaetDiagnosticIndicateur[];
  vulnerabilite?: PcaetDiagnosticVulnerabilite;
} = {}): PcaetDiagnostic => ({
  indicateurParentConfigs: configs,
  indicateurDefinitions,
  indicateurValeurs: valeurs,
  vulnerabilite,
});

const lignes = ({ indicateurs }: PcaetDiagnosticExport) =>
  indicateurs.map(({ identifiant, volet, section, table }) => [
    identifiant,
    [volet, section, table].filter((titre) => titre !== null).join(' / '),
  ]);

describe('toPcaetDiagnosticExport', () => {
  it("suit l'ordre des tables de l'écran, chaque ligne rangée sous leurs titres", () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({ configs: [POLLUANTS, GES] })
    );

    expect(lignes(data)).toEqual([
      ['nox.a', 'Polluants / Libellé nox'],
      ['nox.b', 'Polluants / Libellé nox'],
      ['pm10.a', 'Polluants / Libellé pm10'],
      ['ges.a', 'GES / GES'],
      ['ges.b', 'GES / GES'],
    ]);
    expect(data.indicateurs[0]).toEqual({
      identifiant: 'nox.a',
      label: 'Libellé nox.a',
      volet: 'Polluants',
      section: null,
      table: 'Libellé nox',
      unite: 'kt',
      applicable: true,
      valeurs: [],
    });
  });

  it("ne reprend ni les agrégats, absents de l'écran, ni leurs valeurs", () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        configs: [POLLUANTS, GES],
        valeurs: [makeValeur(10), makeValeur(1), makeValeur(2)],
      })
    );

    expect(data.indicateurs.map(({ identifiant }) => identifiant)).toEqual([
      'nox.a',
      'nox.b',
      'pm10.a',
      'ges.a',
      'ges.b',
    ]);
    expect(
      data.indicateurs.filter(({ valeurs }) => valeurs.length > 0)
    ).toEqual([expect.objectContaining({ identifiant: 'ges.a' })]);
  });

  it('range les lignes du volet ENR sous leur section et leur groupe', () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        configs: PCAET_DIAGNOSTIC_INDICATEURS,
        indicateurDefinitions: ALL_PCAET_DIAGNOSTIC_INDICATEUR_IDS.map(
          (id, i) => makeDefinition(i + 1, id)
        ),
      })
    );
    const categories = new Map(lignes(data).map(([id, c]) => [id, c]));

    expect(categories.has('cae_3.a')).toBe(false);
    expect(categories.get('cae_3.ad')).toBe(
      "Énergies renouvelables / Production d'énergie / Électricité"
    );
    expect(categories.get('conso_ENR_biomasse')).toBe(
      "Énergies renouvelables / Consommation d'énergie / Chaleur"
    );
    expect(categories.get('pcaet_valo_stockage')).toBe(
      "Énergies renouvelables / Valorisation des potentiels d'énergie / Récupération et stockage"
    );
  });

  it("garde la ligne d'un indicateur non applicable, sans ses valeurs", () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        valeurs: [makeValeur(2), makeValeur(3)],
        indicateurDefinitions: definitions.map((definition) =>
          definition.identifiantReferentiel === 'ges.b'
            ? { ...definition, isApplicable: false }
            : definition
        ),
      })
    );

    expect(data.indicateurs).toEqual([
      expect.objectContaining({
        identifiant: 'ges.a',
        applicable: true,
        valeurs: [{ annee: 2022, resultat: 1, objectif: null }],
      }),
      expect.objectContaining({
        identifiant: 'ges.b',
        applicable: false,
        valeurs: [],
      }),
    ]);
  });

  it("ignore une ligne dont la définition n'est pas servie", () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        configs: [{ ...GES, children: [leaf('inconnu'), leaf('ges.b')] }],
      })
    );

    expect(data.indicateurs.map(({ identifiant }) => identifiant)).toEqual([
      'ges.b',
    ]);
  });

  it('range les valeurs renseignées par année croissante, sans les années vides', () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        valeurs: [
          makeValeur(2, { annee: 2050, resultat: null, objectif: 10 }),
          makeValeur(2, { annee: 2019, resultat: 120 }),
          makeValeur(2, { annee: 2030, resultat: null, objectif: null }),
        ],
      })
    );

    expect(data.indicateurs[0].valeurs).toEqual([
      { annee: 2019, resultat: 120, objectif: null },
      { annee: 2050, resultat: null, objectif: 10 },
    ]);
  });

  it("reprend une fois chaque ligne saisissable de la config réelle, dans l'ordre de l'écran", () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        configs: PCAET_DIAGNOSTIC_INDICATEURS,
        indicateurDefinitions: ALL_PCAET_DIAGNOSTIC_INDICATEUR_IDS.map(
          (id, i) => makeDefinition(i + 1, id)
        ),
      })
    );

    expect(data.indicateurs.map(({ identifiant }) => identifiant)).toEqual(
      PCAET_DIAGNOSTIC_INDICATEURS.flatMap(buildPcaetDiagnosticIndicateurTables)
        .flatMap((table) => table.rows)
        .map((row) => row.indicateurDefinitionId)
    );
  });

  it('rend la vulnérabilité dans l’ordre de l’écran, chaque sous-thématique sous sa parente', () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        vulnerabilite: makeVulnerabilite(
          [
            // La sous-thématique précède sa parente dans la liste servie.
            thematique(3, 'Inondations', 2),
            thematique(1, 'Ressource en eau', null, 'ressource_eau'),
            thematique(2, 'Risques naturels'),
            // Sous-thématique dont la parente n'est pas servie.
            thematique(4, 'Submersion', 99),
          ],
          [
            {
              ...ligneVierge(1),
              niveauMaintenant: 'moyen',
              niveau2050: 'fort',
              objectifs2050: 'Réduire les prélèvements',
            },
            {
              ...ligneVierge(3),
              niveauMaintenant: 'non_concerne',
              objectifs2100: 'Adapter le bâti',
            },
          ]
        ),
      })
    );

    expect(data.vulnerabilite).toEqual([
      {
        code: 'ressource_eau',
        thematique: 'Ressource en eau',
        sousThematique: null,
        niveauActuel: 'moyen',
        niveau2050: 'fort',
        niveau2100: null,
        objectifs2050: 'Réduire les prélèvements',
        objectifs2100: null,
      },
      expect.objectContaining({
        code: null,
        thematique: 'Risques naturels',
        sousThematique: null,
        niveauActuel: null,
      }),
      expect.objectContaining({
        thematique: 'Risques naturels',
        sousThematique: 'Inondations',
        niveauActuel: 'non_concerne',
        objectifs2100: 'Adapter le bâti',
      }),
      // Sans parente servie, elle remonte à la racine plutôt que de disparaître.
      expect.objectContaining({
        thematique: 'Submersion',
        sousThematique: null,
      }),
    ]);
  });

  it('produit des données conformes au schéma', () => {
    const data = toPcaetDiagnosticExport(
      makeDiagnostic({
        valeurs: [makeValeur(2)],
        vulnerabilite: makeVulnerabilite(
          [thematique(1, 'Ressource en eau')],
          [ligneVierge(1)]
        ),
      })
    );

    expect(pcaetDiagnosticExportSchema.safeParse(data).success).toBe(true);
  });
});

describe('hasPcaetDiagnosticExportData', () => {
  const vulnerabilite = (lignes: DemarchePcaetVulnerabiliteLigne[]) =>
    makeVulnerabilite([thematique(1, 'Ressource en eau')], lignes);

  it('est faux sans valeur, même si chaque thématique a sa ligne vierge', () => {
    expect(
      hasPcaetDiagnosticExportData(
        toPcaetDiagnosticExport(
          makeDiagnostic({ vulnerabilite: vulnerabilite([ligneVierge(1)]) })
        )
      )
    ).toBe(false);
    expect(
      hasPcaetDiagnosticExportData(
        toPcaetDiagnosticExport(
          makeDiagnostic({
            valeurs: [makeValeur(2, { resultat: null, objectif: null })],
            vulnerabilite: vulnerabilite([
              { ...ligneVierge(1), objectifs2050: '  ' },
            ]),
          })
        )
      )
    ).toBe(false);
  });

  it('est faux quand seuls un agrégat ou un indicateur non applicable ont des valeurs : elles ne sont pas reprises', () => {
    expect(
      hasPcaetDiagnosticExportData(
        toPcaetDiagnosticExport(
          makeDiagnostic({
            valeurs: [makeValeur(1), makeValeur(3)],
            indicateurDefinitions: definitions.map((definition) =>
              definition.identifiantReferentiel === 'ges.b'
                ? { ...definition, isApplicable: false }
                : definition
            ),
          })
        )
      )
    ).toBe(false);
  });

  it("est vrai dès une valeur d'indicateur", () => {
    expect(
      hasPcaetDiagnosticExportData(
        toPcaetDiagnosticExport(
          makeDiagnostic({
            valeurs: [makeValeur(2, { resultat: null, objectif: 12 })],
          })
        )
      )
    ).toBe(true);
  });

  it('est vrai dès un niveau ou un objectif de vulnérabilité', () => {
    expect(
      hasPcaetDiagnosticExportData(
        toPcaetDiagnosticExport(
          makeDiagnostic({
            vulnerabilite: vulnerabilite([
              { ...ligneVierge(1), niveau2050: 'non_concerne' },
            ]),
          })
        )
      )
    ).toBe(true);
    expect(
      hasPcaetDiagnosticExportData(
        toPcaetDiagnosticExport(
          makeDiagnostic({
            vulnerabilite: vulnerabilite([
              { ...ligneVierge(1), objectifs2100: 'Désimperméabiliser' },
            ]),
          })
        )
      )
    ).toBe(true);
  });
});
