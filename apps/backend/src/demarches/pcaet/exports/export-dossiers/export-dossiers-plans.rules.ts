import { getDateCivileFrance } from '@tet/domain/demarches';
import type { DossierInstructionLigne } from '../../list-dossiers-instruction/list-dossiers-instruction.output';
import type { DemarchePcaetExportTransition } from '../../shared/models/demarche-pcaet-export.table';
import {
  resolveDemarchePcaetExportSources,
  type DemarchePcaetExportSnapshotRow,
} from '../download-exports/resolve-demarche-pcaet-exports.rules';
import {
  EXCLUSION_REASON_LABELS,
  type DossierToExport,
  type ExcludedDepot,
} from './export-dossiers.rules';

/**
 * Le classeur du plan d'un dépôt, complet : fiches restreintes comprises,
 * comme le service saisi les lit à l'écran.
 * - `fige` : celui de la dernière transition, dans le stockage ;
 * - `base` : aucun export figé, construit sur l'état du jour ;
 * - `sans_plan` : rien à mettre dans l'archive.
 */
export type PlanSource =
  | {
      type: 'fige';
      transition: DemarchePcaetExportTransition;
      storagePath: string;
      /** Le moment du figement, qui date le nom du classeur. */
      date: Date;
    }
  | { type: 'base' }
  | { type: 'sans_plan'; reason: string };

export const SANS_PLAN_A_LA_SOUMISSION = 'Aucun plan lié à la soumission';
export const SANS_PLAN_ABOUTI = 'Aucun plan abouti lié au dépôt';

/**
 * La même règle que le téléchargement d'un dossier : l'export figé de la
 * dernière transition prime ; sans lui, la base. Une transition sans ligne
 * `plan` veut dire qu'aucun plan n'était lié : on ne va pas chercher celui du
 * jour, qui n'est pas ce que le service a instruit.
 */
export const resolvePlanSource = (
  depot: Pick<DossierToExport, 'demarcheStatus'>,
  rows: readonly DemarchePcaetExportSnapshotRow[],
  hasActivePlan: boolean
): PlanSource => {
  const sources = resolveDemarchePcaetExportSources({
    status: depot.demarcheStatus,
    rows,
    lectureSeule: false,
  });
  if (sources.source === 'snapshot') {
    const row = sources.rows.plan;
    // Un plan figé a toujours son fichier : la contrainte de la table le
    // garantit.
    return row?.storagePath
      ? {
          type: 'fige',
          transition: sources.transition,
          storagePath: row.storagePath,
          date: new Date(row.createdAt),
        }
      : { type: 'sans_plan', reason: SANS_PLAN_A_LA_SOUMISSION };
  }
  return hasActivePlan
    ? { type: 'base' }
    : { type: 'sans_plan', reason: SANS_PLAN_ABOUTI };
};

/** Une ligne de la liste qui n'a pas de plan dans l'archive. */
export type DepotSansPlan = {
  ligne: DossierInstructionLigne;
  reason: string;
};

export const PLANS_ARCHIVE_MANIFEST_FILENAME = 'depots-sans-plan.txt';

/**
 * Le manifeste des dossiers de la liste absents de l'archive : écartés
 * (aucun dépôt, non transmis…) ou sans plan. Une ligne chacun, `null` s'il n'y
 * a rien à dire.
 */
export const buildPlansArchiveManifest = (
  excluded: readonly ExcludedDepot[],
  sansPlan: readonly DepotSansPlan[]
): string | null => {
  const lignes = [
    ...excluded.map(({ ligne, reason }) => ({
      ligne,
      reason: EXCLUSION_REASON_LABELS[reason],
    })),
    ...sansPlan,
  ]
    .map(
      ({ ligne, reason }) =>
        `${toSingleLine(ligne.collectivite.nom)} — ${reason}`
    )
    .sort((a, b) => a.localeCompare(b, 'fr'));
  return lignes.length > 0 ? `${lignes.join('\n')}\n` : null;
};

const toSingleLine = (value: string): string =>
  value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').trim();

export const buildPlansArchiveFilename = (
  nbDepots: number,
  date: Date
): string => `PCAET_Plans_${nbDepots}-depots_${getDateCivileFrance(date)}.zip`;
