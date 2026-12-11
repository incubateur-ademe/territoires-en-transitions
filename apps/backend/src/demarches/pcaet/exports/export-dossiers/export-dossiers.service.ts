import { Injectable, Logger } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { mapWithConcurrency } from '@tet/backend/utils/map-with-concurrency';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  getDateCivileFrance,
  PCAET_DIAGNOSTIC_EXPORT_VERSION,
  pcaetDiagnosticExportSchema,
  peutDeposerAvisInstructeur,
  type PcaetDiagnosticExport,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import { PermissionOperationEnum } from '@tet/domain/users';
import { inArray } from 'drizzle-orm';
import {
  ListDossiersInstructionService,
  type DossiersSelection,
} from '../../list-dossiers-instruction/list-dossiers-instruction.service';
import { listerDepartements } from '../../list-dossiers-instruction/list-dossiers-instruction.rules';
import type { DemarchePcaetExportSummary } from '../../shared/models/demarche-pcaet-export.table';
import { DemarchePcaetEventEnum } from '../../shared/tracking/demarche-pcaet-tracking.constants';
import { DemarchePcaetTrackingService } from '../../shared/tracking/demarche-pcaet-tracking.service';
import { BuildDemarchePcaetWorkbooksService } from '../build-workbooks/build-demarche-pcaet-workbooks.service';
import { DemarchePcaetExportRepository } from '../demarche-pcaet-export.repository';
import {
  ExportDossiersError,
  ExportDossiersErrorEnum,
} from './export-dossiers.errors';
import type { ExportDossiersInput } from './export-dossiers.input';
import {
  appendToGroup,
  describeFilters,
  detectWarnings,
  EXPORT_DOSSIERS_MAX_DEPOTS,
  ExclusionReasonEnum,
  partitionDossiers,
  resolveDepotSource,
  toBaseOrigin,
  type ExcludedDepot,
  type IncludedDepot,
  type DepotOrigin,
  type DossierToExport,
} from './export-dossiers.rules';
import { exportDossiersXLSX } from './export-dossiers.xlsx';

/** Lectures en base simultanées, pour les dépôts sans export figé. */
const LIVE_READ_CONCURRENCY = 4;

const DIAGNOSTIC_VIDE: PcaetDiagnosticExport = {
  version: PCAET_DIAGNOSTIC_EXPORT_VERSION,
  indicateurs: [],
  vulnerabilite: [],
};

export type ExportDossiersFile = {
  filename: string;
  content: Buffer;
};

/** Un dépôt à exporter et ce qu'on en a lu, avant l'enrichissement. */
type LoadedDepot =
  | {
      type: 'included';
      ligne: DossierToExport;
      origin: DepotOrigin;
      data: PcaetDiagnosticExport;
    }
  | ({ type: 'excluded' } & ExcludedDepot);

/**
 * Le classeur des indicateurs de tous les dossiers de la liste filtrée d'un
 * service instructeur.
 *
 * - **Sélection** : celle de la liste (`selectDossiers`), toutes pages
 *   confondues.
 * - **Droits** : ceux de la liste, puis, ligne par ligne, la saisine — ce qui
 *   ouvre le dossier à l'écran (`canConsulterDossier`). Le reste va dans
 *   « Périmètre » avec son motif.
 * - **Données** : celles figées à la dernière transition (ce que le service a
 *   instruit), lues en une requête ; à défaut, celles de la base, marquées
 *   provisoires tant que le dépôt n'est pas publié.
 */
@Injectable()
export class ExportDossiersService {
  private readonly logger = new Logger(ExportDossiersService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService,
    private readonly listDossiersService: ListDossiersInstructionService,
    private readonly exportRepository: DemarchePcaetExportRepository,
    private readonly buildWorkbooksService: BuildDemarchePcaetWorkbooksService,
    private readonly trackingService: DemarchePcaetTrackingService
  ) {}

  async exportIndicateurs(
    input: ExportDossiersInput,
    { user }: ServiceSecondArg
  ): Promise<Result<ExportDossiersFile, ExportDossiersError>> {
    // Comme `canConsulterDossier` par la saisine : une clé d'API restreinte
    // doit porter la lecture des dossiers.
    if (
      !this.permissionService.isApiKeyAllowed(
        user,
        PermissionOperationEnum['DEMARCHES.PCAET.READ']
      ).success
    ) {
      return failure(ExportDossiersErrorEnum.UNAUTHORIZED);
    }

    const selection = await this.listDossiersService.selectDossiers(input, {
      user,
    });
    if (!selection.success) {
      return failure(
        selection.error === 'UNAUTHORIZED'
          ? ExportDossiersErrorEnum.UNAUTHORIZED
          : ExportDossiersErrorEnum.EXPORT_DOSSIERS_ERROR,
        selection.cause
      );
    }

    const { toExport, excluded } = partitionDossiers(selection.data.retenues);
    if (toExport.length > EXPORT_DOSSIERS_MAX_DEPOTS) {
      return failure(ExportDossiersErrorEnum.TOO_MANY_DEPOTS);
    }

    let depots: LoadedDepot[];
    let sirens: Map<number, string | null>;
    try {
      [depots, sirens] = await Promise.all([
        this.loadDepots(toExport),
        this.listSirens(toExport.map(({ collectivite }) => collectivite.id)),
      ]);
    } catch (error) {
      return this.toFailure('Lecture des dépôts à exporter', error);
    }

    const couvertesByDemarche = new Map(
      selection.data.lignes.flatMap((ligne) =>
        ligne.demarcheId === null
          ? []
          : [[ligne.demarcheId, ligne.collectivitesCouvertes] as const]
      )
    );
    const included: IncludedDepot[] = [];
    const unreadDepots: ExcludedDepot[] = [];
    for (const depot of depots) {
      if (depot.type === 'excluded') {
        unreadDepots.push({ ligne: depot.ligne, reason: depot.reason });
        continue;
      }
      included.push({
        ligne: depot.ligne,
        origin: depot.origin,
        data: depot.data,
        siren: sirens.get(depot.ligne.collectivite.id) ?? null,
        collectivitesCouvertes:
          couvertesByDemarche.get(depot.ligne.demarcheId) ?? [],
      });
    }

    const date = new Date();
    let content: Buffer;
    try {
      content = await exportDossiersXLSX({
        date,
        filters: describeFilters(
          input,
          this.buildFilterLabels(selection.data),
          {
            deposeAvis: peutDeposerAvisInstructeur(
              selection.data.instructeurType
            ),
          }
        ),
        included,
        excluded: [...excluded, ...unreadDepots],
        warnings: detectWarnings(included),
      });
    } catch (error) {
      return this.toFailure('Rendu du classeur des dossiers', error);
    }

    this.trackingService.trackService(
      DemarchePcaetEventEnum.DOSSIERS_INDICATEURS_EXPORTES,
      {
        collectiviteId: input.collectiviteId,
        instructeurType: selection.data.instructeurType,
      },
      {
        userId: user.id,
        properties: {
          nbDepots: included.length,
          nbDepotsFiges: included.filter(({ origin }) => origin.type === 'fige')
            .length,
          nbDepotsProvisoires: included.filter(
            ({ origin }) => origin.type === 'provisoire'
          ).length,
          nbExclus: excluded.length + unreadDepots.length,
          statuts: input.statuts,
        },
      }
    );

    return success({
      content,
      filename: `PCAET_Indicateurs_${
        included.length
      }-depots_${getDateCivileFrance(date)}.xlsx`,
    });
  }

  /**
   * Les données de chaque dépôt : figées, lues en une requête, sinon relues en
   * base, quelques dépôts à la fois.
   */
  private async loadDepots(
    toExport: DossierToExport[]
  ): Promise<LoadedDepot[]> {
    const rowsByDemarche = new Map<number, DemarchePcaetExportSummary[]>();
    for (const row of await this.exportRepository.listByDemarcheIds(
      toExport.map(({ demarcheId }) => demarcheId)
    )) {
      appendToGroup(rowsByDemarche, row.demarcheId, row);
    }
    const sources = toExport.map((ligne) => ({
      ligne,
      source: resolveDepotSource(
        ligne.demarcheStatus,
        rowsByDemarche.get(ligne.demarcheId) ?? []
      ),
    }));
    const dataByRow = await this.exportRepository.listData(
      sources.flatMap(({ source }) =>
        source.type === 'fige' && source.rowId !== null ? [source.rowId] : []
      )
    );

    return mapWithConcurrency(
      sources,
      LIVE_READ_CONCURRENCY,
      async ({ ligne, source }): Promise<LoadedDepot> => {
        if (source.type === 'base') {
          const date = new Date();
          const live = await this.buildWorkbooksService.loadIndicateursData({
            demarcheId: ligne.demarcheId,
            collectiviteId: ligne.collectivite.id,
          });
          if (!live.success) {
            // Comme des données figées illisibles : ce dépôt manque, avec
            // son motif, plutôt que tout l'export.
            this.logger.error(
              `Relecture en base impossible (démarche PCAET ${
                ligne.demarcheId
              }) : ${getErrorMessage(live.cause ?? live.error)}`
            );
            return {
              type: 'excluded',
              ligne,
              reason: ExclusionReasonEnum.LECTURE_IMPOSSIBLE,
            };
          }
          return {
            type: 'included',
            ligne,
            origin: toBaseOrigin(ligne.demarcheStatus, date),
            data: live.data ?? DIAGNOSTIC_VIDE,
          };
        }

        const origin: DepotOrigin = {
          type: 'fige',
          transition: source.transition,
          date: source.date,
        };
        // Transition sans ligne d'indicateurs : le diagnostic était vide.
        if (source.rowId === null) {
          return { type: 'included', ligne, origin, data: DIAGNOSTIC_VIDE };
        }
        const frozen = dataByRow.get(source.rowId) ?? null;
        if (frozen === null) {
          return {
            type: 'excluded',
            ligne,
            reason: ExclusionReasonEnum.DONNEES_NON_REPRISES,
          };
        }
        const parsed = pcaetDiagnosticExportSchema.safeParse(frozen);
        if (!parsed.success) {
          this.logger.error(
            `Données figées illisibles (export ${source.rowId}, démarche PCAET ${ligne.demarcheId}) : ${parsed.error.message}`
          );
          return {
            type: 'excluded',
            ligne,
            reason: ExclusionReasonEnum.DONNEES_ILLISIBLES,
          };
        }
        return { type: 'included', ligne, origin, data: parsed.data };
      }
    );
  }

  private async listSirens(
    collectiviteIds: number[]
  ): Promise<Map<number, string | null>> {
    if (collectiviteIds.length === 0) {
      return new Map();
    }
    const rows = await this.databaseService.db
      .select({ id: collectiviteTable.id, siren: collectiviteTable.siren })
      .from(collectiviteTable)
      .where(inArray(collectiviteTable.id, [...new Set(collectiviteIds)]));
    return new Map(rows.map(({ id, siren }) => [id, siren]));
  }

  private buildFilterLabels({ lignes, perimetreRegions }: DossiersSelection) {
    return {
      regions: new Map(
        perimetreRegions.map(({ code, libelle }) => [code, libelle])
      ),
      departements: new Map(
        listerDepartements(lignes).map(({ code, libelle }) => [code, libelle])
      ),
      collectivites: new Map(
        lignes.flatMap((ligne) =>
          [ligne.collectivite, ...ligne.collectivitesCouvertes].map(
            ({ id, nom }) => [id, nom] as const
          )
        )
      ),
    };
  }

  private toFailure(
    context: string,
    cause: unknown
  ): Result<never, ExportDossiersError> {
    const normalized =
      cause instanceof Error ? cause : new Error(getErrorMessage(cause));
    this.logger.error(`${context} : ${normalized.message}`);
    return failure(ExportDossiersErrorEnum.EXPORT_DOSSIERS_ERROR, normalized);
  }
}
