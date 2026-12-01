import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { PersonneTagService } from '@tet/backend/collectivites/tags/personnes/personne-tag.service';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { z } from 'zod';
import { convertToUserErrorConfig } from './convert-to-user.errors';
import { PermissionService } from '../../../users/authorizations/permission.service';

@Injectable()
export class PersonneTagRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: PersonneTagService,
    private readonly permissionService: PermissionService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    convertToUserErrorConfig
  );

  router = this.trpc.router({
    convertToUser: this.trpc.authedProcedure
      .input(
        z.object({
          userId: z.string(),
          tagIds: z.number().array(),
          collectiviteId: z.number(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const result = await this.service.convertTagsToUser(
          input.userId,
          input.tagIds,
          input.collectiviteId,
          ctx.user
        );
        return this.getResultDataOrThrowError(result);
      }),

    list: this.trpc.authedProcedure
      .input(
        z.object({
          collectiviteId: z.number(),
          tagIds: z.number().array().optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        // Vérification des droits
        await this.permissionService.assertAllowed(
          ctx.user,
          PermissionOperationEnum['COLLECTIVITES.TAGS.READ'],
          ResourceType.COLLECTIVITE,
          { collectiviteId: input.collectiviteId }
        );

        return this.service.listPersonneTags(
          input.collectiviteId,
          input.tagIds ?? []
        );
      }),
  });
}
