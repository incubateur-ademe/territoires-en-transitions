import { Injectable } from '@nestjs/common';
import { ExportConnectService } from '@tet/backend/collectivites/membres/sync-membres-with-crm-connect/export-connect.service';
import { createTrpcErrorHandler } from '@tet/backend/utils/trpc/trpc-error-handler';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { exportConnectCreateSchema } from '@tet/domain/collectivites';
import z from 'zod';
import { ImportCorrespondantsRouter } from './import-correspondants/import-correspondants.router';
import { listAdminContactsInputSchema } from './list-admin-contacts/list-admin-contacts.input';
import { adminContactSchema } from './list-admin-contacts/list-admin-contacts.output';
import { ListAdminContactsService } from './list-admin-contacts/list-admin-contacts.service';
import { listMembresErrorConfig } from './list-membres/list-membres.errors';
import { listMembresInputSchema } from './list-membres/list-membres.input';
import { ListMembresService } from './list-membres/list-membres.service';
import { InvitationsRouter } from './mutate-invitations/invitations.router';
import { mutateMembresErrorConfig } from './mutate-membres/mutate-membres.errors';
import {
  joinAsMembreInputSchema,
  removeMembreInputSchema,
  updateConseillersReferentsInputSchema,
  updateMembreInputSchema,
} from './mutate-membres/mutate-membres.input';
import { MutateMembresService } from './mutate-membres/mutate-membres.service';

@Injectable()
export class CollectiviteMembresRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly listMembresService: ListMembresService,
    private readonly listAdminContactsService: ListAdminContactsService,
    private readonly mutateMembresService: MutateMembresService,
    private readonly exportConnectService: ExportConnectService,
    private readonly invitationRouter: InvitationsRouter,
    private readonly importCorrespondantsRouter: ImportCorrespondantsRouter
  ) {}

  private readonly getResultDataOrThrowError = createTrpcErrorHandler(
    mutateMembresErrorConfig
  );
  private readonly getListResultDataOrThrowError = createTrpcErrorHandler(
    listMembresErrorConfig
  );

  router = this.trpc.router({
    invitations: this.invitationRouter.router,
    imports: this.importCorrespondantsRouter.router,

    list: this.trpc.authedProcedure
      .input(listMembresInputSchema)
      .query(async ({ input, ctx }) => {
        const result = await this.listMembresService.list(input, {
          user: ctx.user,
        });
        return this.getListResultDataOrThrowError(result);
      }),

    listAdminContacts: this.trpc.authedProcedure
      .input(listAdminContactsInputSchema)
      .output(z.array(adminContactSchema))
      .query(async ({ input }) => {
        const result = await this.listAdminContactsService.list(input);
        return this.getResultDataOrThrowError(result);
      }),

    update: this.trpc.authedProcedure
      .input(z.array(updateMembreInputSchema))
      .mutation(async ({ input, ctx }) => {
        const result = await this.mutateMembresService.update(input, ctx.user);
        return this.getResultDataOrThrowError(result);
      }),

    updateConseillersReferents: this.trpc.authedProcedure
      .input(updateConseillersReferentsInputSchema)
      .mutation(async ({ input, ctx }) => {
        const result =
          await this.mutateMembresService.updateConseillersReferents(
            input,
            { user: ctx.user }
          );
        return this.getResultDataOrThrowError(result);
      }),

    remove: this.trpc.authedProcedure
      .input(removeMembreInputSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.mutateMembresService.remove(input, ctx.user);
        return this.getResultDataOrThrowError(result);
      }),

    join: this.trpc.authedProcedure
      .input(joinAsMembreInputSchema)
      .mutation(async ({ input, ctx }) => {
        const result = await this.mutateMembresService.join(input, ctx.user);
        return this.getResultDataOrThrowError(result);
      }),

    listExportConnect: this.trpc.authedOrServiceRoleProcedure.query(({ ctx }) =>
      this.exportConnectService.list(ctx.user)
    ),

    upsertExportConnect: this.trpc.authedOrServiceRoleProcedure
      .input(z.array(exportConnectCreateSchema))
      .mutation(({ input, ctx }) =>
        this.exportConnectService.upsert(input, ctx.user)
      ),
  });
}
