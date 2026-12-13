import { Injectable, Logger } from '@nestjs/common';
import { DemarchePlanActionsRepository } from '@tet/backend/demarches/shared/demarche-plan-actions.repository';
import type {
  ArchiveFile,
  GeneratedArchiveFile,
} from '@tet/backend/utils/archive/archive-arborescence.types';
import { ArchiveAssemblyService } from '@tet/backend/utils/archive/archive-assembly.service';
import { checkArchiveLimits } from '@tet/backend/utils/archive/check-archive-limits.utils';
import { MAX_FILENAME_LENGTH } from '@tet/backend/utils/archive/prepare-archive-entries.utils';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { getErrorMessage } from '@tet/domain/utils';
import type { Writable } from 'node:stream';
import type { DemarchePcaetExportSummary } from '../../shared/models/demarche-pcaet-export.table';
import { DemarchePcaetEventEnum } from '../../shared/tracking/demarche-pcaet-tracking.constants';
import { DemarchePcaetTrackingService } from '../../shared/tracking/demarche-pcaet-tracking.service';
import { BuildDemarchePcaetWorkbooksService } from '../build-workbooks/build-demarche-pcaet-workbooks.service';
import { buildDemarchePcaetExportFilename } from '../demarche-pcaet-export-filename.rules';
import { DemarchePcaetExportRepository } from '../demarche-pcaet-export.repository';
import { DEMARCHE_PCAET_EXPORTS_BUCKET } from '../demarche-pcaet-exports-storage.service';
import {
  buildPlansArchiveFilename,
  buildPlansArchiveManifest,
  PLANS_ARCHIVE_MANIFEST_FILENAME,
  resolvePlanSource,
  SANS_PLAN_ABOUTI,
  type DepotSansPlan,
} from './export-dossiers-plans.rules';
import {
  ExportDossiersError,
  ExportDossiersErrorEnum,
} from './export-dossiers.errors';
import type { ExportDossiersInput } from './export-dossiers.input';
import { appendToGroup, type DossierToExport } from './export-dossiers.rules';
import { SelectDossiersToExportService } from './select-dossiers-to-export.service';

const PLAN_BUILD_FAILED = 'Génération du plan échouée';

export type PreparedPlansArchive = {
  filename: string;
  writeTo: (
    destination: Writable
  ) => Promise<Result<{ totalFiles: number }, ExportDossiersError>>;
};

/**
 * L'archive des plans de tous les dossiers de la liste filtrée d'un service
 * instructeur : un classeur par dépôt, complet (fiches restreintes comprises,
 * comme pour un service saisi à l'écran).
 *
 * - **Sélection et droits** : ceux de `SelectDossiersToExportService`.
 * - **Plans** : le classeur figé à la dernière transition, lu dans le
 *   stockage ; à défaut d'export figé, construit sur l'état du jour, un dépôt
 *   à la fois pendant l'écriture de l'archive.
 * - **Manifeste** : les dossiers écartés et les dépôts sans plan, avec leur
 *   motif.
 */
@Injectable()
export class ExportDossiersPlansService {
  private readonly logger = new Logger(ExportDossiersPlansService.name);

  constructor(
    private readonly selectService: SelectDossiersToExportService,
    private readonly exportRepository: DemarchePcaetExportRepository,
    private readonly demarchePlanActionsRepository: DemarchePlanActionsRepository,
    private readonly buildWorkbooksService: BuildDemarchePcaetWorkbooksService,
    private readonly archiveAssemblyService: ArchiveAssemblyService,
    private readonly trackingService: DemarchePcaetTrackingService
  ) {}

  /**
   * Tout ce qui peut échouer avant l'envoi des en-têtes : droits, sélection,
   * plafond, lecture des exports figés. L'écriture du zip vient ensuite.
   */
  async preparePlansArchive(
    input: ExportDossiersInput,
    { user }: ServiceSecondArg
  ): Promise<Result<PreparedPlansArchive, ExportDossiersError>> {
    const selected = await this.selectService.select(input, { user });
    if (!selected.success) {
      return selected;
    }
    const { selection, toExport, excluded } = selected.data;

    let rowsByDemarche: Map<number, DemarchePcaetExportSummary[]>;
    let withActivePlans: Set<number>;
    try {
      const demarcheIds = toExport.map(({ demarcheId }) => demarcheId);
      const [rows, activePlans] = await Promise.all([
        this.exportRepository.listByDemarcheIds(demarcheIds),
        this.demarchePlanActionsRepository.listDemarcheIdsWithActivePlans(
          demarcheIds
        ),
      ]);
      rowsByDemarche = new Map();
      for (const row of rows) {
        appendToGroup(rowsByDemarche, row.demarcheId, row);
      }
      withActivePlans = activePlans;
    } catch (error) {
      const cause =
        error instanceof Error ? error : new Error(getErrorMessage(error));
      this.logger.error(`Lecture des plans à exporter : ${cause.message}`);
      return failure(ExportDossiersErrorEnum.EXPORT_DOSSIERS_ERROR, cause);
    }

    const date = new Date();
    const storedFiles: ArchiveFile[] = [];
    const builtFiles: GeneratedArchiveFile[] = [];
    const sansPlan: DepotSansPlan[] = [];
    for (const depot of toExport) {
      const source = resolvePlanSource(
        depot,
        rowsByDemarche.get(depot.demarcheId) ?? [],
        withActivePlans.has(depot.demarcheId)
      );
      if (source.type === 'sans_plan') {
        sansPlan.push({ ligne: depot, reason: source.reason });
      } else if (source.type === 'fige') {
        storedFiles.push({
          folderSegments: [],
          // Recomposé plutôt que repris de la ligne de suivi : borné sans
          // perdre la transition ni la date.
          filename: buildDemarchePcaetExportFilename({
            collectiviteNom: depot.collectivite.nom,
            type: 'plan',
            transition: source.transition,
            date: source.date,
            maxLength: MAX_FILENAME_LENGTH,
          }),
          bucketId: DEMARCHE_PCAET_EXPORTS_BUCKET,
          key: source.storagePath,
          // La ligne de suivi ne garde pas la taille : seul le nombre de
          // fichiers est borné, un plan pèse quelques centaines de Ko.
          filesize: 0,
        });
      } else {
        builtFiles.push(this.toBuiltPlanFile(depot, date));
      }
    }

    const limitsCheck = checkArchiveLimits(storedFiles, {}, builtFiles.length);
    if (!limitsCheck.withinLimits) {
      this.logger.warn(
        `Archive des plans refusée : ${limitsCheck.exceeded} au-delà de ${limitsCheck.limit}`
      );
      return failure(ExportDossiersErrorEnum.TOO_MANY_DEPOTS);
    }

    const manifest = buildPlansArchiveManifest(excluded, sansPlan);
    const generatedFiles: GeneratedArchiveFile[] = manifest
      ? [
          ...builtFiles,
          {
            folderSegments: [],
            filename: PLANS_ARCHIVE_MANIFEST_FILENAME,
            build: async () => success(Buffer.from(manifest, 'utf8')),
          },
        ]
      : builtFiles;

    this.trackingService.trackService(
      DemarchePcaetEventEnum.DOSSIERS_PLANS_EXPORTES,
      {
        collectiviteId: input.collectiviteId,
        instructeurType: selection.instructeurType,
      },
      {
        userId: user.id,
        properties: {
          nbDepots: storedFiles.length + builtFiles.length,
          nbDepotsFiges: storedFiles.length,
          nbDepotsSansPlan: sansPlan.length,
          nbExclus: excluded.length,
          statuts: input.statuts,
        },
      }
    );

    return success({
      filename: buildPlansArchiveFilename(
        storedFiles.length + builtFiles.length,
        date
      ),
      writeTo: async (destination) => {
        const assembled = await this.archiveAssemblyService.assembleZip({
          arborescence: {
            files: storedFiles,
            generatedFiles,
            linkFolders: [],
            skippedFiles: [],
          },
          destination,
        });
        return assembled.success
          ? assembled
          : failure(ExportDossiersErrorEnum.EXPORT_DOSSIERS_ERROR);
      },
    });
  }

  /**
   * Le plan du jour d'un dépôt sans export figé, construit au moment de
   * l'écrire : sur 500 dépôts, construire tout d'avance tiendrait tous les
   * classeurs en mémoire.
   */
  private toBuiltPlanFile(
    depot: DossierToExport,
    date: Date
  ): GeneratedArchiveFile {
    return {
      folderSegments: [],
      filename: buildDemarchePcaetExportFilename({
        collectiviteNom: depot.collectivite.nom,
        type: 'plan',
        date,
        maxLength: MAX_FILENAME_LENGTH,
      }),
      build: async () => {
        const workbook = await this.buildWorkbooksService.buildPlanWorkbook({
          demarcheId: depot.demarcheId,
          collectiviteId: depot.collectivite.id,
          withoutFichesRestreintes: false,
        });
        if (!workbook.success) {
          return failure(PLAN_BUILD_FAILED);
        }
        // Le plan a pu être détaché depuis la préparation.
        return workbook.data === null
          ? failure(SANS_PLAN_ABOUTI)
          : success(workbook.data);
      },
    };
  }
}
