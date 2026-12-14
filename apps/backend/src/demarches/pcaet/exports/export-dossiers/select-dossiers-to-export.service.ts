import { Injectable } from '@nestjs/common';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { PermissionOperationEnum } from '@tet/domain/users';
import {
  ListDossiersInstructionService,
  type DossiersSelection,
} from '../../list-dossiers-instruction/list-dossiers-instruction.service';
import {
  ExportDossiersError,
  ExportDossiersErrorEnum,
} from './export-dossiers.errors';
import type { ExportDossiersInput } from './export-dossiers.input';
import {
  EXPORT_DOSSIERS_MAX_DEPOTS,
  partitionDossiers,
  type DossierToExport,
  type ExcludedDepot,
} from './export-dossiers.rules';

export type DossiersToExport = {
  selection: DossiersSelection;
  toExport: DossierToExport[];
  excluded: ExcludedDepot[];
};

/**
 * Les dépôts qu'un export multi-dossiers reprend, partagés par le classeur des
 * indicateurs et l'archive des plans.
 *
 * - **Sélection** : celle de la liste (`selectDossiers`), toutes pages
 *   confondues.
 * - **Droits** : ceux de la liste, puis, ligne par ligne, la saisine — ce qui
 *   ouvre le dossier à l'écran (`canConsulterDossier`). Le reste est exclu
 *   avec son motif.
 * - **Plafond** : `EXPORT_DOSSIERS_MAX_DEPOTS`, l'export se construisant
 *   pendant la requête.
 */
@Injectable()
export class SelectDossiersToExportService {
  constructor(
    private readonly permissionService: PermissionService,
    private readonly listDossiersService: ListDossiersInstructionService
  ) {}

  async select(
    input: ExportDossiersInput,
    { user }: ServiceSecondArg
  ): Promise<Result<DossiersToExport, ExportDossiersError>> {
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
    return success({ selection: selection.data, toExport, excluded });
  }
}
