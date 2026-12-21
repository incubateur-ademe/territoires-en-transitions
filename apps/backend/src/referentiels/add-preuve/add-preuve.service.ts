import { Injectable } from '@nestjs/common';
import type { ReferentielModeGuardError } from '@tet/backend/collectivites/collectivite-referentiel-mode/referentiel-mode-guard.errors';
import { BibliothequeFichierRepository } from '@tet/backend/collectivites/documents/bibliotheque-fichier.repository';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { failure, Result } from '@tet/backend/utils/result.type';
import { CommonErrorEnum } from '@tet/backend/utils/trpc/common-errors';
import {
  ReferentielId,
  tryGetReferentielIdFromActionId,
} from '@tet/domain/referentiels';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import type {
  AddPreuveComplementaireInput,
  AddPreuveReglementaireInput,
} from './add-preuve.input';
import type { AddPreuveOutput } from './add-preuve.output';
import { AddPreuveRepository } from './add-preuve.repository';

@Injectable()
export class AddPreuveService {
  constructor(
    private readonly permissionService: PermissionService,
    private readonly addPreuveRepository: AddPreuveRepository,
    private readonly bibliothequeFichierRepository: BibliothequeFichierRepository
  ) {}

  async addPreuveReglementaire(
    input: AddPreuveReglementaireInput,
    user: AuthenticatedUser
  ): Promise<Result<AddPreuveOutput, ReferentielModeGuardError>> {
    const referentielIds =
      await this.addPreuveRepository.listReferentielIdsForPreuve(input);
    const permissionResult = await this.assertReferentielWriteAllowed(
      input.collectiviteId,
      referentielIds,
      user
    );
    if (!permissionResult.success) {
      return permissionResult;
    }

    const commentaire = input.commentaire ?? '';

    if ('fichierId' in input) {
      const fichierOwnershipResult =
        await this.bibliothequeFichierRepository.isFichierOwnedByCollectivite({
          fichierId: input.fichierId,
          collectiviteId: input.collectiviteId,
        });
      if (!fichierOwnershipResult.success) {
        return failure(
          fichierOwnershipResult.error,
          fichierOwnershipResult.cause
        );
      }
      if (!fichierOwnershipResult.data) {
        return failure(CommonErrorEnum.NOT_FOUND);
      }

      return this.addPreuveRepository.addPreuveReglementaireWithFile({
        ...input,
        commentaire,
        modifiedBy: user.id,
      });
    }

    return this.addPreuveRepository.addPreuveReglementaireWithLink({
      ...input,
      commentaire,
      modifiedBy: user.id,
    });
  }

  async addPreuveComplementaire(
    input: AddPreuveComplementaireInput,
    user: AuthenticatedUser
  ): Promise<Result<AddPreuveOutput, ReferentielModeGuardError>> {
    const referentielId = tryGetReferentielIdFromActionId(input.actionId);
    if (!referentielId) {
      return failure(CommonErrorEnum.NOT_FOUND);
    }

    const permissionResult = await this.assertReferentielWriteAllowed(
      input.collectiviteId,
      [referentielId],
      user
    );
    if (!permissionResult.success) {
      return permissionResult;
    }

    const commentaire = input.commentaire ?? '';

    if ('fichierId' in input) {
      const fichierOwnershipResult =
        await this.bibliothequeFichierRepository.isFichierOwnedByCollectivite({
          fichierId: input.fichierId,
          collectiviteId: input.collectiviteId,
        });
      if (!fichierOwnershipResult.success) {
        return failure(
          fichierOwnershipResult.error,
          fichierOwnershipResult.cause
        );
      }
      if (!fichierOwnershipResult.data) {
        return failure(CommonErrorEnum.NOT_FOUND);
      }

      return this.addPreuveRepository.addPreuveComplementaireWithFile({
        ...input,
        commentaire,
        modifiedBy: user.id,
      });
    }

    return this.addPreuveRepository.addPreuveComplementaireWithLink({
      ...input,
      commentaire,
      modifiedBy: user.id,
    });
  }

  private async assertReferentielWriteAllowed(
    collectiviteId: number,
    referentielIds: ReferentielId[],
    user: AuthenticatedUser
  ): Promise<Result<void, ReferentielModeGuardError>> {
    if (!referentielIds.length) {
      return failure(CommonErrorEnum.NOT_FOUND);
    }

    // Seuls les clients sans actionId peuvent cibler plusieurs référentiels.
    // La preuve partagée peut alors être déposée depuis l'un de ceux en écriture.
    for (const referentielId of referentielIds) {
      const result = await this.permissionService.isAllowed(
        user,
        PermissionOperationEnum['REFERENTIELS.MUTATE'],
        ResourceType.REFERENTIEL,
        { collectiviteId, referentielId }
      );
      if (result.success || result.error !== 'REFERENTIEL_NOT_WRITABLE') {
        return result;
      }
    }

    return failure('REFERENTIEL_NOT_WRITABLE');
  }
}
