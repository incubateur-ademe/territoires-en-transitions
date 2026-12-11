import {
  buildPcaetDiagnosticIndicateurTables,
  COLLECTIVITE_PCAET_OBLIGATION_LABELS,
  DemarchePcaetStatusEnum,
  DemarchePcaetTransitionEnum,
  deriveReferenceYearFromIndicateurValeurYears,
  PCAET_DIAGNOSTIC_INDICATEURS,
  PCAET_DIAGNOSTIC_INDICATEURS_REQUIRED_OBJECTIF_YEARS,
  statutInstructionLabel,
  type DemarchePcaetStatus,
  type PcaetDiagnosticExport,
  type PcaetDiagnosticExportIndicateur,
  type PcaetDiagnosticExportVulnerabilite,
} from '@tet/domain/demarches';
import type { ListDossiersInstructionSelection } from '../../list-dossiers-instruction/list-dossiers-instruction.input';
import type {
  DossierInstructionCollectiviteCouverte,
  DossierInstructionLigne,
} from '../../list-dossiers-instruction/list-dossiers-instruction.output';
import type { DemarchePcaetExportTransition } from '../../shared/models/demarche-pcaet-export.table';
import {
  resolveDemarchePcaetExportSources,
  type DemarchePcaetExportSnapshotRow,
} from '../download-exports/resolve-demarche-pcaet-exports.rules';

/**
 * Plafond de dépôts exportés en une fois. Au-delà, l'agent resserre ses
 * filtres : l'export se construit pendant la requête, et un dépôt sans export
 * figé se relit en base. Un export asynchrone, sur le modèle de l'archive des
 * preuves, prendra le relais si le besoin se confirme.
 */
export const EXPORT_DOSSIERS_MAX_DEPOTS = 500;

/**
 * Les filtres posés sur la liste, rédigés pour l'onglet « Périmètre » : une
 * ligne par filtre posé. Une liste vide n'est pas un filtre. Les statuts se
 * lisent comme dans le filtre de l'écran, qui dépend du service (`deposeAvis`).
 */
export const describeFilters = (
  filtres: Pick<
    ListDossiersInstructionSelection,
    | 'statuts'
    | 'obligations'
    | 'regionCodes'
    | 'departementCodes'
    | 'collectiviteIds'
    | 'recherche'
  >,
  labels: {
    regions: ReadonlyMap<string, string>;
    departements: ReadonlyMap<string, string>;
    collectivites: ReadonlyMap<number, string>;
  },
  { deposeAvis }: { deposeAvis: boolean }
): string[] => {
  const ligne = <T>(
    titre: string,
    valeurs: readonly T[] | undefined,
    libelle: (valeur: T) => string
  ) =>
    valeurs !== undefined && valeurs.length > 0
      ? [`${titre} : ${valeurs.map(libelle).join(', ')}`]
      : [];
  return [
    ...ligne('Statuts', filtres.statuts, (s) =>
      statutInstructionLabel(s, { deposeAvis })
    ),
    ...ligne(
      'Obligation',
      filtres.obligations,
      (o) => COLLECTIVITE_PCAET_OBLIGATION_LABELS[o]
    ),
    ...ligne(
      'Régions',
      filtres.regionCodes,
      (code) => labels.regions.get(code) ?? code
    ),
    ...ligne(
      'Départements',
      filtres.departementCodes,
      (code) => labels.departements.get(code) ?? code
    ),
    ...ligne(
      'Collectivités',
      filtres.collectiviteIds,
      (id) => labels.collectivites.get(id) ?? String(id)
    ),
    ...(filtres.recherche ? [`Recherche : ${filtres.recherche}`] : []),
  ];
};

/**
 * Ajoute au groupe `key`, créé au besoin. En place : sur 500 dépôts, recopier
 * le groupe à chaque ajout rendrait le regroupement quadratique.
 */
export const appendToGroup = <K, V>(
  groups: Map<K, V[]>,
  key: K,
  ...values: V[]
): void => {
  const group = groups.get(key);
  if (group) {
    group.push(...values);
  } else {
    groups.set(key, values);
  }
};

/** Pourquoi une ligne de la liste n'entre pas dans l'export. */
export const ExclusionReasonEnum = {
  AUCUN_DEPOT: 'aucun_depot',
  EN_ELABORATION: 'en_elaboration',
  /** Dépôt transmis sans saisir ce service : il ne le lit pas. */
  NON_TRANSMIS: 'non_transmis',
  /** Figé en classeur avant que les données le soient, pas encore repris. */
  DONNEES_NON_REPRISES: 'donnees_non_reprises',
  /** Données figées d'une forme inconnue : rien plutôt que des valeurs fausses. */
  DONNEES_ILLISIBLES: 'donnees_illisibles',
  /** Relecture en base en échec : un dépôt manque, l'export sort quand même. */
  LECTURE_IMPOSSIBLE: 'lecture_impossible',
} as const;
export type ExclusionReason =
  (typeof ExclusionReasonEnum)[keyof typeof ExclusionReasonEnum];

export const EXCLUSION_REASON_LABELS: Record<ExclusionReason, string> = {
  aucun_depot: 'Aucun dépôt',
  en_elaboration: 'Dépôt en élaboration, rien de transmis',
  non_transmis: 'Dépôt non transmis à ce service',
  donnees_non_reprises:
    'Données figées pas encore reprises : téléchargez le classeur du dossier',
  donnees_illisibles: 'Données figées illisibles',
  lecture_impossible:
    'Lecture des données impossible : téléchargez le classeur du dossier',
};

/**
 * D'où viennent les valeurs d'un dépôt :
 * - `fige` : figées à la dernière transition (transmission pour avis ou
 *   publication), ce que le service a instruit ;
 * - `base` : relues en base, faute d'export figé, pour un dépôt publié ou
 *   archivé avant que les exports ne soient figés ;
 * - `provisoire` : relues en base pour un dépôt pas encore publié (instruit
 *   hors plateforme, notamment) : la collectivité peut encore les modifier.
 */
export type DepotOrigin =
  | { type: 'fige'; transition: DemarchePcaetExportTransition; date: Date }
  | { type: 'base'; date: Date }
  | { type: 'provisoire'; date: Date };

export const formatOrigin = (origine: DepotOrigin): string => {
  if (origine.type === 'fige') {
    return origine.transition === DemarchePcaetTransitionEnum.PUBLIER
      ? 'Figées à la publication'
      : 'Figées à la transmission pour avis';
  }
  return origine.type === 'base'
    ? 'À ce jour (aucune version figée)'
    : 'Provisoires (à ce jour, modifiables)';
};

/** Une ligne de la liste qui a un dépôt transmis à ce service. */
export type DossierToExport = DossierInstructionLigne & {
  demarcheId: number;
  demarcheStatus: DemarchePcaetStatus;
};

export type ExcludedDepot = {
  ligne: DossierInstructionLigne;
  reason: ExclusionReason;
};

/**
 * Les lignes de la liste qui ont des données à exporter, et les autres avec
 * leur motif. Un dépôt se lit par sa saisine : sans elle, ce service ne le lit
 * pas à l'écran, il ne le reçoit pas dans l'export.
 */
export const partitionDossiers = (
  lignes: readonly DossierInstructionLigne[]
): { toExport: DossierToExport[]; excluded: ExcludedDepot[] } => {
  const toExport: DossierToExport[] = [];
  const excluded: ExcludedDepot[] = [];
  for (const ligne of lignes) {
    const { demarcheId, demarcheStatus } = ligne;
    if (demarcheId === null || demarcheStatus === null) {
      excluded.push({ ligne, reason: ExclusionReasonEnum.AUCUN_DEPOT });
    } else if (demarcheStatus === DemarchePcaetStatusEnum.EN_ELABORATION) {
      excluded.push({ ligne, reason: ExclusionReasonEnum.EN_ELABORATION });
    } else if (ligne.demandeAvisId === null) {
      excluded.push({ ligne, reason: ExclusionReasonEnum.NON_TRANSMIS });
    } else {
      toExport.push({ ...ligne, demarcheId, demarcheStatus });
    }
  }
  return { toExport, excluded };
};

/**
 * Ce qu'on lit pour un dépôt, d'après ses exports figés. La même règle que le
 * téléchargement d'un dossier (`resolveDemarchePcaetExportSources`) :
 * - dernière transition avec une ligne `indicateurs` : ses données (`null`
 *   tant que la reprise ne les a pas écrites) ;
 * - dernière transition sans ligne `indicateurs` : diagnostic vide ;
 * - aucun export figé : la base.
 */
export type DepotSource =
  | {
      type: 'fige';
      transition: DemarchePcaetExportTransition;
      date: Date;
      /** La ligne qui porte les données, `null` pour un diagnostic vide. */
      rowId: number | null;
    }
  | { type: 'base' };

export const resolveDepotSource = (
  status: DemarchePcaetStatus,
  rows: readonly DemarchePcaetExportSnapshotRow[]
): DepotSource => {
  const sources = resolveDemarchePcaetExportSources({
    status,
    rows,
    lectureSeule: false,
  });
  if (sources.source !== 'snapshot') {
    return { type: 'base' };
  }
  const ofTransition = rows.filter(
    (row) => row.transition === sources.transition
  );
  const indicateurs = sources.rows.indicateurs;
  return {
    type: 'fige',
    transition: sources.transition,
    // La date de la ligne indicateurs, ou à défaut d'une ligne de la même
    // transition : toutes sont écrites dans la même transaction.
    date: new Date((indicateurs ?? ofTransition[0]).createdAt),
    rowId: indicateurs?.id ?? null,
  };
};

/** Lu en base : provisoire tant que le dépôt n'est pas publié. */
export const toBaseOrigin = (
  status: DemarchePcaetStatus,
  date: Date
): DepotOrigin =>
  status === DemarchePcaetStatusEnum.PUBLIE ||
  status === DemarchePcaetStatusEnum.ARCHIVE
    ? { type: 'base', date }
    : { type: 'provisoire', date };

/** Un dépôt exporté, avec ses données. */
export type IncludedDepot = {
  ligne: DossierToExport;
  /** Tous les EPCI que couvre le dépôt d'un Supra, filtres ignorés. */
  collectivitesCouvertes: DossierInstructionCollectiviteCouverte[];
  siren: string | null;
  origin: DepotOrigin;
  data: PcaetDiagnosticExport;
};

/**
 * Ce que l'agent doit savoir avant de sommer :
 * - un EPCI couvert par le dépôt d'un Supra qui a aussi son propre dépôt dans
 *   la sélection : ses émissions comptent deux fois ;
 * - un dépôt de Supra retenu alors qu'une partie des EPCI qu'il couvre sort
 *   des filtres : ses valeurs portent aussi sur eux, la somme déborde de la
 *   sélection ;
 * - une collectivité avec plusieurs dépôts (un PCAET publié et son
 *   renouvellement) : ils ne s'additionnent pas.
 */
export const detectWarnings = (depots: readonly IncludedDepot[]): string[] => {
  const warnings: string[] = [];

  const depotsByCollectivite = new Map<number, IncludedDepot[]>();
  for (const depot of depots) {
    appendToGroup(depotsByCollectivite, depot.ligne.collectivite.id, depot);
  }

  for (const depot of depots) {
    for (const couverte of depot.collectivitesCouvertes) {
      if (depotsByCollectivite.has(couverte.id)) {
        warnings.push(
          `Double compte possible : ${couverte.nom} a son propre dépôt et est aussi couverte par le dépôt de ${depot.ligne.collectivite.nom}, dont les valeurs portent sur tout son territoire.`
        );
      }
    }
  }

  // La ligne retenue ne garde que les EPCI couverts qui passent les filtres ;
  // le dépôt, lui, les porte tous.
  for (const depot of depots) {
    const retenues = new Set(
      depot.ligne.collectivitesCouvertes.map(({ id }) => id)
    );
    const horsFiltres = depot.collectivitesCouvertes.filter(
      ({ id }) => !retenues.has(id)
    );
    if (horsFiltres.length > 0) {
      warnings.push(
        `Valeurs plus larges que la sélection : le dépôt de ${
          depot.ligne.collectivite.nom
        } couvre ${depot.collectivitesCouvertes.length} EPCI, dont ${
          horsFiltres.length
        } hors filtres (${horsFiltres
          .map(({ nom }) => nom)
          .join(', ')}) ; ses valeurs portent sur tout son territoire.`
      );
    }
  }

  for (const [, collectiviteDepots] of depotsByCollectivite) {
    if (collectiviteDepots.length > 1) {
      warnings.push(
        `${collectiviteDepots[0].ligne.collectivite.nom} a ${collectiviteDepots.length} dépôts dans la sélection : leurs valeurs ne s'additionnent pas.`
      );
    }
  }
  return warnings;
};

/** Les horizons d'objectif, une colonne chacun. */
export const OBJECTIF_YEARS =
  PCAET_DIAGNOSTIC_INDICATEURS_REQUIRED_OBJECTIF_YEARS;

/** Une ligne d'un onglet d'indicateurs : un indicateur d'un dépôt. */
export type IndicateurLigne = {
  depot: IncludedDepot;
  volet: string;
  section: string | null;
  /** Le titre de la table, `null` quand il ne fait que répéter le volet. */
  groupe: string | null;
  indicateur: PcaetDiagnosticExportIndicateur;
  anneeReference: number | null;
  valeurReference: number | null;
  /** Par horizon de `OBJECTIF_YEARS`. */
  objectifs: (number | null)[];
};

const tableKey = ({
  volet,
  section,
  table,
}: Pick<PcaetDiagnosticExportIndicateur, 'volet' | 'section' | 'table'>) =>
  JSON.stringify([volet, section, table]);

/**
 * Les indicateurs d'un dépôt, chacun avec l'année de référence de sa table à
 * l'écran (une par volet, par polluant, par groupe ENR) : la plus récente année
 * de résultat saisie, au plus l'année où les valeurs ont été lues ou figées.
 */
export const toIndicateurLignes = (depot: IncludedDepot): IndicateurLigne[] => {
  const { indicateurs } = depot.data;
  const yearsByTable = new Map<string, number[]>();
  for (const indicateur of indicateurs) {
    const key = tableKey(indicateur);
    appendToGroup(
      yearsByTable,
      key,
      ...indicateur.valeurs
        .filter(({ resultat }) => resultat !== null)
        .map(({ annee }) => annee)
    );
  }
  const currentYear = depot.origin.date.getFullYear();
  const referenceYearByTable = new Map(
    [...yearsByTable].map(([key, resultYears]) => [
      key,
      deriveReferenceYearFromIndicateurValeurYears({
        resultYears,
        currentYear,
      }),
    ])
  );

  return indicateurs.map((indicateur) => {
    const anneeReference =
      referenceYearByTable.get(tableKey(indicateur)) ?? null;
    const valeur = (annee: number | null) =>
      annee === null
        ? undefined
        : indicateur.valeurs.find((v) => v.annee === annee);
    return {
      depot,
      volet: indicateur.volet,
      section: indicateur.section,
      groupe: indicateur.table === indicateur.volet ? null : indicateur.table,
      indicateur,
      anneeReference,
      valeurReference: valeur(anneeReference)?.resultat ?? null,
      objectifs: OBJECTIF_YEARS.map((annee) => valeur(annee)?.objectif ?? null),
    };
  });
};

/** Les onglets de l'écran, dans son ordre. */
const VOLETS_ECRAN: readonly string[] = PCAET_DIAGNOSTIC_INDICATEURS.map(
  ({ label }) => label
);

/** Rang de chaque ligne saisissable à l'écran, tous volets confondus. */
const RANG_ECRAN = new Map(
  PCAET_DIAGNOSTIC_INDICATEURS.flatMap(buildPcaetDiagnosticIndicateurTables)
    .flatMap(({ rows }) => rows)
    .map(({ indicateurDefinitionId }, index) => [indicateurDefinitionId, index])
);

export type IndicateursByVolet = {
  volet: string;
  lignes: IndicateurLigne[];
}[];

/**
 * Un onglet par onglet de l'écran, toujours présents, puis ceux qu'un dépôt
 * figé sous un ancien libellé porterait encore. Dans chacun, l'ordre des lignes
 * de l'écran puis des collectivités : les collectivités d'un même indicateur se
 * suivent et se somment d'un coup.
 */
export const groupIndicateursByVolet = (
  depots: readonly IncludedDepot[]
): IndicateursByVolet => {
  const parVolet = new Map<string, IndicateurLigne[]>(
    VOLETS_ECRAN.map((volet) => [volet, []])
  );
  // Un identifiant inconnu de l'écran (retiré depuis) vient après les autres,
  // dans l'ordre où on le rencontre.
  const rangs = new Map(RANG_ECRAN);
  for (const depot of depots) {
    for (const ligne of toIndicateurLignes(depot)) {
      const { identifiant } = ligne.indicateur;
      if (!rangs.has(identifiant)) {
        rangs.set(identifiant, rangs.size);
      }
      appendToGroup(parVolet, ligne.volet, ligne);
    }
  }
  return [...parVolet].map(([volet, lignes]) => ({
    volet,
    lignes: lignes.sort(
      (a, b) =>
        (rangs.get(a.indicateur.identifiant) ?? 0) -
          (rangs.get(b.indicateur.identifiant) ?? 0) ||
        compareDepots(a.depot, b.depot)
    ),
  }));
};

/** Par collectivité, puis par dépôt. */
export const compareDepots = (a: IncludedDepot, b: IncludedDepot): number =>
  a.ligne.collectivite.nom.localeCompare(b.ligne.collectivite.nom, 'fr') ||
  (a.ligne.demarcheTitre ?? '').localeCompare(
    b.ligne.demarcheTitre ?? '',
    'fr'
  ) ||
  a.ligne.demarcheId - b.ligne.demarcheId;

/** Une ligne de vulnérabilité d'un dépôt. */
export type VulnerabiliteLigne = {
  depot: IncludedDepot;
  ligne: PcaetDiagnosticExportVulnerabilite;
};

/** Par collectivité, chaque dépôt dans l'ordre de son écran. */
export const listVulnerabilite = (
  depots: readonly IncludedDepot[]
): VulnerabiliteLigne[] =>
  [...depots]
    .sort(compareDepots)
    .flatMap((depot) =>
      depot.data.vulnerabilite.map((ligne) => ({ depot, ligne }))
    );
