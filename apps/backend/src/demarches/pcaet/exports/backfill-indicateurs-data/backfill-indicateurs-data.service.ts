import { Injectable, Logger } from '@nestjs/common';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { getErrorMessage } from '@tet/domain/utils';
import { isEqual } from 'es-toolkit';
import { BuildDemarchePcaetWorkbooksService } from '../build-workbooks/build-demarche-pcaet-workbooks.service';
import { DemarchePcaetExportRepository } from '../demarche-pcaet-export.repository';
import { DEMARCHE_PCAET_EXPORTS_BUCKET } from '../demarche-pcaet-exports-storage.service';
import { DemarchePcaetVulnerabiliteRepository } from '../../shared/demarche-pcaet-vulnerabilite.repository';
import type { DemarchePcaetExportTransition } from '../../shared/models/demarche-pcaet-export.table';
import { parseDiagnosticXLSX } from './parse-diagnostic.xlsx';

export type BackfillIndicateursDataRow = {
  exportId: number;
  demarcheId: number;
  collectiviteId: number;
  transition: DemarchePcaetExportTransition;
  storagePath: string;
} & (
  | {
      status: 'filled' | 'would_fill' | 'already_filled';
      indicateurs: number;
      valeurs: number;
      vulnerabilite: number;
      /**
       * Les données relues valent-elles celles qu'on lirait aujourd'hui en
       * base ? `false` dit que le dépôt a bougé depuis sa soumission : c'est
       * ce que la reprise préserve. `null` : la base n'a pas pu être lue, la
       * comparaison n'a pas eu lieu (`liveDataError` en donne la raison).
       */
      matchesLiveData: boolean | null;
      liveDataError?: string;
    }
  | { status: 'error'; error: string }
);

export type BackfillIndicateursDataReport = {
  dryRun: boolean;
  rows: BackfillIndicateursDataRow[];
};

/**
 * Reprise ponctuelle : les indicateurs figés avant que les données le soient
 * n'ont que leur classeur stocké. On en relit les données, telles qu'elles
 * ont été soumises, pour que tout classeur d'indicateurs soit rendu depuis
 * des données figées et jamais relu en base. À retirer, avec
 * `parseDiagnosticXLSX`, une fois exécutée en production.
 *
 * Une ligne en échec n'arrête pas les autres ; son classeur reste servi tel
 * quel. Le classeur stocké est conservé.
 */
@Injectable()
export class BackfillIndicateursDataService {
  private readonly logger = new Logger(BackfillIndicateursDataService.name);

  constructor(
    private readonly exportRepository: DemarchePcaetExportRepository,
    private readonly documentStorageService: DocumentStorageService,
    private readonly buildWorkbooksService: BuildDemarchePcaetWorkbooksService,
    private readonly vulnerabiliteRepository: DemarchePcaetVulnerabiliteRepository
  ) {}

  async backfill({
    dryRun,
  }: {
    dryRun: boolean;
  }): Promise<Result<BackfillIndicateursDataReport, 'DATABASE_ERROR'>> {
    let lignes: Awaited<
      ReturnType<DemarchePcaetExportRepository['listIndicateursWithoutData']>
    >;
    try {
      lignes = await this.exportRepository.listIndicateursWithoutData();
    } catch (error) {
      return failure(
        'DATABASE_ERROR',
        error instanceof Error ? error : new Error(getErrorMessage(error))
      );
    }

    const rows: BackfillIndicateursDataRow[] = [];
    for (const ligne of lignes) {
      const ref = {
        exportId: ligne.id,
        demarcheId: ligne.demarcheId,
        collectiviteId: ligne.collectiviteId,
        transition: ligne.transition,
        storagePath: ligne.storagePath,
      };
      try {
        rows.push({ ...ref, ...(await this.backfillRow(ligne, dryRun)) });
      } catch (error) {
        const message = getErrorMessage(error);
        this.logger.error(
          `Reprise des données de l'export ${ligne.id} (démarche PCAET ${ligne.demarcheId}) : ${message}`
        );
        rows.push({ ...ref, status: 'error', error: message });
      }
    }

    this.logger.log(
      `Reprise des données d'indicateurs${dryRun ? ' (dry-run)' : ''} : ${
        rows.length
      } ligne(s), ${
        rows.filter((row) => row.status === 'error').length
      } en échec`
    );
    return success({ dryRun, rows });
  }

  private async backfillRow(
    {
      id,
      demarcheId,
      collectiviteId,
      storagePath,
    }: {
      id: number;
      demarcheId: number;
      collectiviteId: number;
      storagePath: string;
    },
    dryRun: boolean
  ) {
    const file = await this.documentStorageService.downloadDocument({
      bucketId: DEMARCHE_PCAET_EXPORTS_BUCKET,
      key: storagePath,
    });
    if (!file.success) {
      throw new Error(`Classeur illisible dans le stockage : ${storagePath}`);
    }

    const thematiques =
      await this.vulnerabiliteRepository.listThematiquesDeLaDemarche({
        demarcheId,
        collectiviteId,
      });
    const data = await parseDiagnosticXLSX(file.data.buffer, { thematiques });
    // Une base illisible n'empêche pas la reprise : le classeur fait foi, la
    // comparaison est seulement indicative.
    const live = await this.buildWorkbooksService.loadIndicateursData({
      demarcheId,
      collectiviteId,
    });

    const status = dryRun
      ? 'would_fill'
      : (await this.exportRepository.fillData(id, data))
      ? 'filled'
      : 'already_filled';
    return {
      status,
      indicateurs: data.indicateurs.length,
      valeurs: data.indicateurs.reduce(
        (total, { valeurs }) => total + valeurs.length,
        0
      ),
      vulnerabilite: data.vulnerabilite.length,
      ...(live.success
        ? { matchesLiveData: isEqual(live.data, data) }
        : {
            matchesLiveData: null,
            liveDataError: live.cause
              ? `${live.error} : ${getErrorMessage(live.cause)}`
              : live.error,
          }),
    } as const;
  }
}
