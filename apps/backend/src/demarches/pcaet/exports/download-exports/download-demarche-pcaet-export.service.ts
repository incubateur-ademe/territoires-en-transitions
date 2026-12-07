import { Injectable, Logger } from '@nestjs/common';
import CollectivitesService from '@tet/backend/collectivites/services/collectivites.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { pcaetDiagnosticExportSchema } from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import type { Readable } from 'node:stream';
import { BuildDemarchePcaetWorkbooksService } from '../build-workbooks/build-demarche-pcaet-workbooks.service';
import { exportDiagnosticXLSX } from '../build-workbooks/export-diagnostic.xlsx';
import { DemarchePcaetExportRepository } from '../demarche-pcaet-export.repository';
import { buildDemarchePcaetExportFilename } from '../demarche-pcaet-export-filename.rules';
import { DEMARCHE_PCAET_EXPORTS_BUCKET } from '../demarche-pcaet-exports-storage.service';
import { DemarchePcaetEventEnum } from '../../shared/tracking/demarche-pcaet-tracking.constants';
import { DemarchePcaetTrackingService } from '../../shared/tracking/demarche-pcaet-tracking.service';
import {
  DemarchePcaetExportsError,
  DemarchePcaetExportsErrorEnum,
} from './demarche-pcaet-exports.errors';
import type { DemarchePcaetExportRef } from './demarche-pcaet-exports.input';
import type {
  DemarchePcaetExportKind,
  DemarchePcaetExportSnapshotRow,
} from './resolve-demarche-pcaet-exports.rules';
import {
  ResolveDemarchePcaetExportsService,
  type ResolvedDemarchePcaetExports,
} from './resolve-demarche-pcaet-exports.service';

/** Le classeur à envoyer : en mémoire s'il est rendu, en flux s'il est stocké. */
export type DemarchePcaetExportFile = {
  filename: string;
  content: Buffer | Readable;
};

/**
 * Le classeur d'un dépôt, quelle que soit sa source : c'est ici, et non au
 * front, que se choisit ce qui est servi.
 *
 * - **Export figé** (`snapshot`) : le plan est lu dans le stockage ; les
 *   indicateurs sont rendus depuis leurs données figées. Des indicateurs figés
 *   avant que les données le soient, tant que la reprise
 *   (`BackfillIndicateursDataService`) ne les a pas traités, servent leur
 *   classeur stocké : jamais la base, qui a pu bouger depuis la soumission. Le
 *   nom est celui de la ligne de suivi, daté de la soumission.
 * - **Export du jour** (`on_demand`) : dépôt soumis sans export figé, le
 *   classeur est construit sur l'état lu à l'instant.
 * - Dépôt en élaboration : rien à télécharger.
 */
@Injectable()
export class DownloadDemarchePcaetExportService {
  private readonly logger = new Logger(DownloadDemarchePcaetExportService.name);

  constructor(
    private readonly resolveService: ResolveDemarchePcaetExportsService,
    private readonly buildWorkbooksService: BuildDemarchePcaetWorkbooksService,
    private readonly exportRepository: DemarchePcaetExportRepository,
    private readonly documentStorageService: DocumentStorageService,
    private readonly collectivitesService: CollectivitesService,
    private readonly trackingService: DemarchePcaetTrackingService
  ) {}

  async download(
    {
      ref,
      type,
    }: { ref: DemarchePcaetExportRef; type: DemarchePcaetExportKind },
    { user }: ServiceSecondArg
  ): Promise<Result<DemarchePcaetExportFile, DemarchePcaetExportsError>> {
    const resolved = await this.resolveService.resolve(ref, { user });
    if (!resolved.success) {
      return resolved;
    }
    const file = await this.loadFile(resolved.data, type);
    if (!file.success) {
      return file;
    }

    const { sources, dossier } = resolved.data;
    if (dossier) {
      this.trackingService.trackDossierInstruction(
        DemarchePcaetEventEnum.DOSSIER_TELECHARGE,
        dossier,
        {
          userId: user.id,
          properties: {
            type: `export_${type}`,
            source: sources.source,
            ...(sources.source === 'snapshot'
              ? { transition: sources.transition }
              : {}),
          },
        }
      );
    }
    return file;
  }

  private async loadFile(
    {
      sources,
      demarcheId,
      collectiviteId,
      lectureSeule,
    }: ResolvedDemarchePcaetExports,
    type: DemarchePcaetExportKind
  ): Promise<Result<DemarchePcaetExportFile, DemarchePcaetExportsError>> {
    const depot = { demarcheId, collectiviteId };

    if (sources.source === 'none') {
      return failure(DemarchePcaetExportsErrorEnum.EXPORT_NOT_FOUND);
    }

    if (sources.source === 'snapshot') {
      const row = sources.rows[type];
      if (row === null) {
        return failure(DemarchePcaetExportsErrorEnum.EXPORT_NOT_FOUND);
      }
      const content =
        row.type === 'indicateurs'
          ? await this.renderFrozenIndicateurs(depot, row)
          : await this.streamStoredWorkbook(row);
      return content.success
        ? success({ filename: row.filename, content: content.data })
        : content;
    }

    // Export du jour : un dépôt soumis sans export figé (dépôts antérieurs à
    // la génération à la soumission). Hors transaction : une lecture, rien
    // n'est écrit. Seul le classeur demandé est construit.
    const [content, collectiviteResult] = await Promise.all([
      type === 'indicateurs'
        ? this.renderLiveIndicateurs(depot)
        : this.buildPlanWorkbook(depot, lectureSeule),
      this.collectivitesService.getCollectivite(collectiviteId),
    ]);
    if (!content.success) {
      return content;
    }
    if (!collectiviteResult.success) {
      return failure(
        DemarchePcaetExportsErrorEnum.BUILD_EXPORT_ERROR,
        collectiviteResult.cause
      );
    }
    return success({
      content: content.data,
      filename: buildDemarchePcaetExportFilename({
        collectiviteNom: collectiviteResult.data.collectivite.nom,
        type,
        date: new Date(),
      }),
    });
  }

  /** Un classeur figé, en flux depuis le stockage. */
  private async streamStoredWorkbook({
    storagePath,
  }: DemarchePcaetExportSnapshotRow): Promise<
    Result<Readable, DemarchePcaetExportsError>
  > {
    // Un plan figé a toujours son fichier, la contrainte de la table le
    // garantit ; des indicateurs sans données aussi, la reprise le vérifie.
    if (storagePath === null) {
      return failure(DemarchePcaetExportsErrorEnum.EXPORT_READ_ERROR);
    }
    const stream = await this.documentStorageService.getDocumentStream({
      bucketId: DEMARCHE_PCAET_EXPORTS_BUCKET,
      key: storagePath,
    });
    return stream.success
      ? stream
      : failure(DemarchePcaetExportsErrorEnum.EXPORT_READ_ERROR, stream.cause);
  }

  /**
   * Le classeur des indicateurs figés, rendu depuis leurs données. Sans
   * données (figés avant qu'elles le soient, pas encore repris) : le classeur
   * stocké.
   */
  private async renderFrozenIndicateurs(
    { demarcheId }: { demarcheId: number },
    row: DemarchePcaetExportSnapshotRow
  ): Promise<Result<Buffer | Readable, DemarchePcaetExportsError>> {
    let frozen: Awaited<ReturnType<DemarchePcaetExportRepository['getData']>>;
    try {
      frozen = await this.exportRepository.getData(row.id);
    } catch (error) {
      return this.toFailure(
        DemarchePcaetExportsErrorEnum.EXPORT_READ_ERROR,
        `Lecture des données figées (export ${row.id}, démarche PCAET ${demarcheId})`,
        error
      );
    }
    if (frozen === null) {
      return this.streamStoredWorkbook(row);
    }
    // Une forme inconnue (version à venir, écriture hors du code) est une
    // erreur franche plutôt qu'un classeur faux.
    const parsed = pcaetDiagnosticExportSchema.safeParse(frozen);
    if (!parsed.success) {
      this.logger.error(
        `Données figées illisibles (export ${row.id}, démarche PCAET ${demarcheId}) : ${parsed.error.message}`
      );
      return failure(DemarchePcaetExportsErrorEnum.EXPORT_READ_ERROR);
    }
    try {
      return success(await exportDiagnosticXLSX(parsed.data));
    } catch (error) {
      return this.toFailure(
        DemarchePcaetExportsErrorEnum.EXPORT_READ_ERROR,
        `Rendu des indicateurs figés (export ${row.id}, démarche PCAET ${demarcheId})`,
        error
      );
    }
  }

  private toFailure(
    error: DemarchePcaetExportsError,
    context: string,
    cause: unknown
  ): Result<never, DemarchePcaetExportsError> {
    const normalized =
      cause instanceof Error ? cause : new Error(getErrorMessage(cause));
    this.logger.error(`${context} : ${normalized.message}`);
    return failure(error, normalized);
  }

  /** Le classeur des indicateurs du jour, depuis la base. */
  private async renderLiveIndicateurs(depot: {
    demarcheId: number;
    collectiviteId: number;
  }): Promise<Result<Buffer, DemarchePcaetExportsError>> {
    const live = await this.buildWorkbooksService.loadIndicateursData(depot);
    if (!live.success) {
      return failure(
        DemarchePcaetExportsErrorEnum.BUILD_EXPORT_ERROR,
        live.cause
      );
    }
    if (live.data === null) {
      return failure(DemarchePcaetExportsErrorEnum.EXPORT_NOT_FOUND);
    }
    try {
      return success(await exportDiagnosticXLSX(live.data));
    } catch (error) {
      return this.toFailure(
        DemarchePcaetExportsErrorEnum.BUILD_EXPORT_ERROR,
        `Rendu des indicateurs du jour (démarche PCAET ${depot.demarcheId})`,
        error
      );
    }
  }

  /** Le plan du jour, la variante choisie avant la sérialisation. */
  private async buildPlanWorkbook(
    depot: { demarcheId: number; collectiviteId: number },
    lectureSeule: boolean
  ): Promise<Result<Buffer, DemarchePcaetExportsError>> {
    const workbook = await this.buildWorkbooksService.buildPlanWorkbook({
      ...depot,
      withoutFichesRestreintes: lectureSeule,
    });
    if (!workbook.success) {
      return failure(
        DemarchePcaetExportsErrorEnum.BUILD_EXPORT_ERROR,
        workbook.cause
      );
    }
    if (workbook.data === null) {
      return failure(DemarchePcaetExportsErrorEnum.EXPORT_NOT_FOUND);
    }
    return success(workbook.data);
  }
}
