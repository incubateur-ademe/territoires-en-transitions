import { Injectable } from '@nestjs/common';
import { sendInvitationErrorConfig } from '@tet/backend/collectivites/membres/invite-membre/send-invitation.errors';
import { sendInvitationInputSchema } from '@tet/backend/collectivites/membres/invite-membre/send-invitation.input';
import { SendInvitationService } from '@tet/backend/collectivites/membres/invite-membre/send-invitation.service';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { z } from 'zod';
import { PermissionService } from '../../../users/authorizations/permission.service';
import { listPendingInvitationsErrorConfig } from '../list-pending-invitations/list-pending-invitations.errors';
import { listPendingInvitationsInputSchema } from '../list-pending-invitations/list-pending-invitations.input';
import { ListPendingInvitationsService } from '../list-pending-invitations/list-pending-invitations.service';
import { consumePendingInvitationsErrorConfig } from '../consume-pending-invitations/consume-pending-invitations.errors';
import { ConsumePendingInvitationsService } from '../consume-pending-invitations/consume-pending-invitations.service';
import { createInvitationErrorConfig } from './create-invitation.errors';
import { createInvitationInputSchema } from './create-invitation.input';
import { InvitationService } from './invitation.service';

@Injectable()
export class InvitationsRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly service: InvitationService,
    private readonly sendInvitationService: SendInvitationService,
    private readonly permissionService: PermissionService,
    private readonly listPendingInvitationsService: ListPendingInvitationsService,
    private readonly consumePendingInvitationsService: ConsumePendingInvitationsService
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    sendInvitationErrorConfig
  );

  private readonly getConsumePendingsDataOrThrowError = createTrpcErrorHandler(
    consumePendingInvitationsErrorConfig
  );
  private readonly getCreateInvitationDataOrThrowError = createTrpcErrorHandler(
    createInvitationErrorConfig
  );
  private readonly getListPendingInvitationsDataOrThrowError =
    createTrpcErrorHandler(listPendingInvitationsErrorConfig);

  router = this.trpc.router({
    listPendings: this.trpc.authedProcedure
      .input(listPendingInvitationsInputSchema)
      .query(async ({ input, ctx }) => {
        const result = await this.listPendingInvitationsService.list(input, {
          user: ctx.user,
        });
        return this.getListPendingInvitationsDataOrThrowError(result);
      }),

    // Le paramètre historique invitationId contient le jeton du lien.
    /** Résout le destinataire sans exposer son adresse dans le lien. */
    getEmail: this.trpc.publicProcedure
      .input(z.object({ invitationId: z.uuid() }))
      .query(({ input }) =>
        this.service.getInvitationEmail(input.invitationId)
      ),

    create: this.trpc.authedProcedure
      .input(createInvitationInputSchema)
      .mutation(async ({ ctx, input }) => {
        // Vérifie que la personne qui invite a les droits
        await this.permissionService.assertAllowed(
          ctx.user,
          PermissionOperationEnum['COLLECTIVITES.MEMBRES.MUTATE'],
          ResourceType.COLLECTIVITE,
          { collectiviteId: input.collectiviteId }
        );

        const result = await this.service.createInvitation(input, ctx.user);
        const invitation = this.getCreateInvitationDataOrThrowError(result);
        return invitation?.id ?? null;
      }),

    send: this.trpc.authedProcedure
      .input(sendInvitationInputSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await this.sendInvitationService.send(input, {
          user: ctx.user,
        });
        return this.getResultDataOrThrowError(result);
      }),

    consume: this.trpc.authedProcedure
      .input(z.object({ invitationId: z.uuid() }))
      .mutation(({ ctx, input }) => {
        return this.service.consumeInvitation(input.invitationId, ctx.user);
      }),

    /**
     * Reprend les invitations adressées à l'email confirmé du compte connecté,
     * pour qui l'a créé sans cliquer le lien du mail.
     */
    consumePendings: this.trpc.authedProcedure.mutation(async ({ ctx }) => {
      const result = await this.consumePendingInvitationsService.consume({
        user: ctx.user,
      });
      return this.getConsumePendingsDataOrThrowError(result);
    }),

    deletePending: this.trpc.authedProcedure
      .input(
        z.object({
          email: z.email({ pattern: z.regexes.unicodeEmail }),
          collectiviteId: z.int().positive(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        // Vérifie que la personne qui supprime l'invitation a les droits
        await this.permissionService.assertAllowed(
          ctx.user,
          PermissionOperationEnum['COLLECTIVITES.MEMBRES.MUTATE'],
          ResourceType.COLLECTIVITE,
          { collectiviteId: input.collectiviteId }
        );

        return this.service.deletePendingInvitation(
          input.email,
          input.collectiviteId
        );
      }),
  });
}
