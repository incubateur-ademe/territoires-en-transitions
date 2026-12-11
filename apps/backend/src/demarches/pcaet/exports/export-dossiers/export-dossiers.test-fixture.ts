import {
  CollectivitePcaetObligationEnum,
  PCAET_DIAGNOSTIC_EXPORT_VERSION,
  PcaetStatutInstructionEnum,
  type PcaetDiagnosticExport,
  type PcaetDiagnosticExportIndicateur,
} from '@tet/domain/demarches';
import type { DossierInstructionLigne } from '../../list-dossiers-instruction/list-dossiers-instruction.output';
import type { IncludedDepot, DossierToExport } from './export-dossiers.rules';

export const makeLigne = (
  attributs: Partial<DossierInstructionLigne> & {
    nom?: string;
    collectiviteId?: number;
  } = {}
): DossierInstructionLigne => {
  const { nom = 'Agglo test', collectiviteId = 1, ...reste } = attributs;
  return {
    demarcheId: 1,
    demandeAvisId: 1,
    demarcheTitre: 'PCAET',
    demarcheStatus: 'publie',
    launchedAt: null,
    avisDeadlineAt: null,
    transmittedAt: null,
    dateSaisine: null,
    peutModifierDateSaisine: false,
    adoptedAt: null,
    collectivite: {
      id: collectiviteId,
      nom,
      departementCode: '54',
      departementLibelle: 'Meurthe-et-Moselle',
      regionCode: '44',
      regionLibelle: 'Grand Est',
    },
    pilotes: [],
    deposeAvis: false,
    statut: PcaetStatutInstructionEnum.ADOPTE,
    obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
    obligationSource: 'demarche',
    isScotAec: false,
    nbAvisValides: 0,
    nbAvisBrouillons: 0,
    typePorteurSupra: null,
    collectivitesCouvertes: [],
    ...reste,
  };
};

export const makeIndicateur = (
  attributs: Partial<PcaetDiagnosticExportIndicateur> = {}
): PcaetDiagnosticExportIndicateur => ({
  identifiant: 'cae_1.c',
  label: 'Résidentiel',
  volet: 'Émissions GES',
  section: null,
  table: 'Émissions GES',
  unite: 'kteq CO2',
  applicable: true,
  valeurs: [],
  ...attributs,
});

export const makeData = (
  indicateurs: PcaetDiagnosticExportIndicateur[] = [],
  vulnerabilite: PcaetDiagnosticExport['vulnerabilite'] = []
): PcaetDiagnosticExport => ({
  version: PCAET_DIAGNOSTIC_EXPORT_VERSION,
  indicateurs,
  vulnerabilite,
});

export const makeDepot = ({
  nom = 'Agglo test',
  collectiviteId = 1,
  demarcheId = collectiviteId,
  indicateurs = [],
  collectivitesCouvertes = [],
  couvertesRetenues = collectivitesCouvertes,
  date = new Date('2026-06-01T10:00:00Z'),
}: {
  nom?: string;
  collectiviteId?: number;
  demarcheId?: number;
  indicateurs?: PcaetDiagnosticExportIndicateur[];
  /** Tous les EPCI que couvre le dépôt. */
  collectivitesCouvertes?: IncludedDepot['collectivitesCouvertes'];
  /** Ceux qui passent les filtres de la liste : tous, sans filtre. */
  couvertesRetenues?: IncludedDepot['collectivitesCouvertes'];
  date?: Date;
} = {}): IncludedDepot => ({
  ligne: {
    ...makeLigne({
      nom,
      collectiviteId,
      demarcheId,
      collectivitesCouvertes: couvertesRetenues,
    }),
    demarcheId,
    demarcheStatus: 'publie',
  } as DossierToExport,
  collectivitesCouvertes,
  siren: '200000000',
  origin: { type: 'fige', transition: 'publier', date },
  data: makeData(indicateurs),
});
