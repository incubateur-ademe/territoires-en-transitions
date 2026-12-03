import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { Injectable } from '@nestjs/common';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import {
  findActionById,
  getParentId,
  getReferentielIdFromActionId,
  getRoleMesureIds,
  propagateStatutToTaches,
  StatutAvancementEnum,
} from '@tet/domain/referentiels';
import { HandleMesurePilotesService } from '../../handle-mesure-pilotes/handle-mesure-pilotes.service';
import { mapSnapshotsError } from '../../snapshots/snapshots.errors';
import { SnapshotsService } from '../../snapshots/snapshots.service';
import { UpdateActionStatutService } from '../../update-action-statut/update-action-statut.service';
import { UpdateRoleMesureError } from './update-role-mesure.errors';
import { UpdateRoleMesureInput } from './update-role-mesure.input';

@Injectable()
export class UpdateRoleMesureService {
  constructor(
    private readonly permissionService: PermissionService,
    private readonly snapshots: SnapshotsService,
    private readonly statuts: UpdateActionStatutService,
    private readonly pilotes: HandleMesurePilotesService,
    private readonly transactionManager: TransactionManager
  ) {}

  async update(
    { collectiviteId, mesureId, pilotes }: UpdateRoleMesureInput,
    { user }: Pick<ServiceSecondArg, 'user'>
  ): Promise<Result<void, UpdateRoleMesureError>> {
    let referentielId;
    try {
      referentielId = getReferentielIdFromActionId(mesureId);
    } catch {
      return failure('INVALID_ACTION_ID');
    }
    const permission = await this.permissionService.isAllowed(
      user,
      PermissionOperationEnum['REFERENTIELS.MUTATE'],
      ResourceType.REFERENTIEL,
      { collectiviteId, referentielId }
    );
    if (!permission.success) return failure(permission.error);
    const parentId = getParentId({ actionId: mesureId });
    if (!parentId || !getRoleMesureIds(referentielId).includes(mesureId)) {
      return failure('INVALID_ACTION_ID');
    }

    const snapshot = await this.snapshots.get(
      collectiviteId,
      referentielId,
      undefined,
      { user }
    );
    if (!snapshot.success) {
      return mapSnapshotsError(snapshot, {
        snapshotNotFound: 'ACTION_NOT_IN_SNAPSHOT',
        defaultError: 'DATABASE_ERROR',
      });
    }
    let sousAction;
    try {
      sousAction = findActionById(snapshot.data.scoresPayload.scores, parentId);
    } catch {
      return failure('ACTION_NOT_IN_SNAPSHOT');
    }
    const actionStatuts = propagateStatutToTaches({
      collectiviteId,
      tacheId: mesureId,
      statut: pilotes.length
        ? StatutAvancementEnum.FAIT
        : StatutAvancementEnum.NON_RENSEIGNE,
      sousAction,
    });

    const writeResult = await this.transactionManager.executeSingle<
      void,
      UpdateRoleMesureError
    >(async (tx) => {
      // Les mêmes règles d'audit que pour toute modification de statut sont
      // appliquées avant l'affectation. Un échec annule les deux écritures.
      const statutsResult =
        await this.statuts.upsertActionStatutsWithoutSnapshot(actionStatuts, {
          user,
          tx,
        });
      if (!statutsResult.success) return statutsResult;

      const pilotesResult = pilotes.length
        ? await this.pilotes.upsertPilotes(collectiviteId, mesureId, pilotes, {
            user,
            tx,
          })
        : await this.pilotes.deletePilotes(collectiviteId, mesureId, {
            user,
            tx,
          });
      if (!pilotesResult.success)
        return failure(pilotesResult.error, pilotesResult.cause);
      return success(undefined);
    });
    if (!writeResult.success) return writeResult;

    // Le calcul lit les données committées, comme la mutation de statut seule.
    const computed = await this.snapshots.computeAndUpsert(
      { collectiviteId, referentielId },
      { user }
    );
    if (!computed.success) {
      return mapSnapshotsError(computed, {
        snapshotConflict: 'SNAPSHOT_UPDATE_FAILED',
        snapshotSaveFailed: 'SNAPSHOT_UPDATE_FAILED',
        defaultError: 'DATABASE_ERROR',
      });
    }
    return success(undefined);
  }
}
