import { Injectable } from '@nestjs/common';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { TRPCError } from '@trpc/server';
import z from 'zod';
import { updateUserRoleErrorConfig } from './update-user-role.errors';
import { UpdateUserRoleService } from './update-user-role.service';

const getResultDataOrThrowError = createTrpcErrorHandler(
  updateUserRoleErrorConfig
);

@Injectable()
export class UpdateUserRoleRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly roleUpdateService: UpdateUserRoleService,
    private readonly permissionService: PermissionService
  ) {}

  router = this.trpc.router({
    toggleSuperAdminRole: this.trpc.authedProcedure
      .input(
        z.object({
          isEnabled: z.boolean(),
        })
      )
      .mutation(async ({ input, ctx: { user } }) => {
        // Le rôle support est celui du propriétaire : une clé d'API ne bascule
        // le mode super admin que si l'opération figure dans sa liste.
        if (
          !this.permissionService.isApiKeyAllowed(
            user,
            'users.authorizations.mutate_super_admin_role'
          ).success
        ) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message:
              "Droits insuffisants, la clé d'api n'a pas l'autorisation users.authorizations.mutate_super_admin_role.",
          });
        }

        const result = await this.roleUpdateService.toggleSuperAdminRole({
          userId: user.id,
          isEnabled: input.isEnabled,
        });

        return getResultDataOrThrowError(result);
      }),
  });
}
