import {
  ALL_PCAET_DIAGNOSTIC_INDICATEUR_IDS,
  buildPcaetDiagnosticIndicateurTables,
  PCAET_DIAGNOSTIC_INDICATEURS,
  type DemarchePcaetVulnerabiliteThematique,
  type PcaetDiagnostic,
} from '@tet/domain/demarches';

/**
 * Ce fichier sert aussi à rendre `parse-diagnostic.legacy.xlsx` avec l'ancien
 * code : il ne doit dépendre que de ce que le domaine exposait déjà.
 */

export const identifiants = [...ALL_PCAET_DIAGNOSTIC_INDICATEUR_IDS];

/** Les lignes saisissables de l'écran, dans son ordre. */
export const saisissables = [
  ...new Set(
    PCAET_DIAGNOSTIC_INDICATEURS.flatMap((config) =>
      buildPcaetDiagnosticIndicateurTables(config).flatMap((table) =>
        table.rows.map((row) => row.indicateurDefinitionId)
      )
    )
  ),
];

/** Un total de volet : pas saisi à l'écran, ses valeurs ne sont pas exportées. */
export const agregat = identifiants.find((id) => !saisissables.includes(id));
export const second = saisissables[1];
export const nonApplicable = saisissables[2];

const idOf = (identifiant: string | undefined) => {
  const index = identifiants.indexOf(identifiant ?? '');
  if (index < 0) throw new Error(`Identifiant témoin absent : ${identifiant}`);
  return index + 1;
};

const valeur = (
  identifiant: string | undefined,
  annee: number,
  resultat: number | null,
  objectif: number | null
) => ({
  indicateurValeur: {
    periodicite: 'annuelle',
    dateValeur: `${annee}-01-01`,
    resultat,
    objectif,
  },
  indicateurDefinition: { id: idOf(identifiant), periodicite: 'annuelle' },
  indicateurSourceMetadonnee: null,
});

/**
 * Des valeurs sur toutes les lignes saisissables, de quatre formes en
 * alternance : résultats et objectifs sur plusieurs années, objectifs seuls,
 * résultat négatif seul (séquestration), rien. Décimales, grands nombres et
 * zéros compris.
 */
const valeursSaisies = saisissables.flatMap((identifiant, index) => {
  if (identifiant === second) {
    return [valeur(identifiant, 2018, 0, 0)];
  }
  if (identifiant === nonApplicable) {
    // Non applicable : ses valeurs ne sont pas exportées.
    return [valeur(identifiant, 2018, 42, 21)];
  }
  switch (index % 4) {
    case 0:
      return [
        valeur(identifiant, 2015, index * 1.25, null),
        valeur(identifiant, 2018, index === 0 ? 1234567.891 : index, null),
        valeur(identifiant, 2030, null, index / 2),
        valeur(identifiant, 2050, null, 0),
      ];
    case 1:
      return [
        valeur(identifiant, 2030, null, index + 0.5),
        valeur(identifiant, 2050, null, index),
      ];
    case 2:
      return [valeur(identifiant, 2021, -(index + 0.25), null)];
    default:
      return [];
  }
});

const thematique = (
  id: number,
  label: string,
  {
    code = null,
    parentId = null,
  }: { code?: string | null; parentId?: number | null } = {}
): DemarchePcaetVulnerabiliteThematique => ({
  id,
  code,
  label,
  parentId,
  requis: code !== null,
  isSocle: code !== null,
});

/**
 * Diagnostic témoin : tout l'écran (chaque ligne saisissable a sa définition
 * et la plupart des valeurs), un indicateur non applicable et un total qui ont
 * des valeurs non exportées, des sous-thématiques.
 */
export const diagnostic = {
  indicateurParentConfigs: PCAET_DIAGNOSTIC_INDICATEURS,
  indicateurDefinitions: identifiants.map((identifiant, index) => ({
    id: index + 1,
    identifiantReferentiel: identifiant,
    titre: identifiant,
    unite: index % 2 === 0 ? 'kteqCO2' : 'GWh',
    isApplicable: identifiant === nonApplicable ? false : undefined,
  })),
  indicateurValeurs: [...valeursSaisies, valeur(agregat, 2018, 999, 888)],
  vulnerabilite: {
    code: 'vulnerabilite_territoire',
    label: 'Vulnérabilité du territoire',
    icon: 'map-2-line',
    horizons: [2050, 2100],
    thematiques: [
      thematique(1, 'Ressource en eau', { code: 'ressource_eau' }),
      thematique(2, 'Risques naturels', { code: 'risques_naturels' }),
      thematique(3, 'Inondations', { parentId: 2 }),
      thematique(4, 'Tourisme'),
    ],
    lignes: [
      {
        thematiqueId: 1,
        niveauMaintenant: 'non_concerne',
        niveau2050: 'fort',
        niveau2100: null,
        objectifs2050: 'Réduire les prélèvements',
        objectifs2100: null,
      },
      {
        thematiqueId: 3,
        niveauMaintenant: 'moyen',
        niveau2050: null,
        niveau2100: 'faible',
        objectifs2050: null,
        objectifs2100: 'Relocaliser',
      },
    ],
  },
} as unknown as PcaetDiagnostic;
