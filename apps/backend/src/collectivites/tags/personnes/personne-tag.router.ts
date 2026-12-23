import { Injectable } from '@nestjs/common';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { PersonneTagService } from '@tet/backend/collectivites/tags/personnes/personne-tag.service';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { z } from 'zod';
import { convertToUserErrorConfig } from './convert-to-user.errors';
import {
  listRattachementsInput,
  mutateRattachementsInput,
} from './rattachements.input';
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
    listAnciensMembres: this.trpc.authedProcedure
      .input(listRattachementsInput.pick({ collectiviteId: true }))
      .query(async ({ ctx, input }) =>
        this.getResultDataOrThrowError(
          await this.service.listAnciensMembres(input.collectiviteId, {
            user: ctx.user,
          })
        )
      ),

    listRattachements: this.trpc.authedProcedure
      .input(listRattachementsInput)
      .query(async ({ ctx, input }) =>
        this.getResultDataOrThrowError(
          await this.service.listRattachements(input, { user: ctx.user })
        )
      ),

    mutateRattachements: this.trpc.authedProcedure
      .input(mutateRattachementsInput)
      .mutation(async ({ ctx, input }) =>
        this.getResultDataOrThrowError(
          await this.service.mutateRattachements(input, { user: ctx.user })
        )
      ),

    convertToUser: this.trpc.authedProcedure
      .input(
        z.object({
          userId: z.uuid(),
          tagIds: z.array(z.number().int().positive()).min(1),
          collectiviteId: z.number().int().positive(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const result = await this.service.convertTagsToUser(input, {
          user: ctx.user,
        });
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
