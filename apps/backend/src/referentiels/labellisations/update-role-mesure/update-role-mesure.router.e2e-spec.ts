import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUsers } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { actionPiloteTable } from '../../models/action-pilote.table';
import { actionStatutTable } from '../../models/action-statut.table';
import { historiqueActionStatutTable } from '../../models/historique-action-statut.table';
import { auditTable } from '../audit.table';
import { addAuditeurPermission } from '../labellisations.test-fixture';

const mesureId = 'cae_5.1.1.1.3';

describe('UpdateRoleMesureRouter', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let database: DatabaseService;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    database = await getTestDatabase(app);
    return async () => {
      await app.close();
    };
  });

  const setupRole = async () => {
    const fixture = await addTestCollectiviteAndUsers(database, {
      users: [
        { role: CollectiviteRole.EDITION },
        { role: CollectiviteRole.LECTURE },
      ],
    });
    const collectiviteId = fixture.collectivite.id;
    const editor = getAuthUserFromUserCredentials(fixture.users[0]);
    const auditeur = getAuthUserFromUserCredentials(fixture.users[1]);
    const caller = router.createCaller({ user: editor });
    await caller.referentiels.actions.upsertPilotes({
      collectiviteId,
      mesureId,
      pilotes: [{ userId: editor.id }],
    });
    await caller.referentiels.actions.updateStatut({
      collectiviteId,
      actionId: mesureId,
      statut: 'programme',
    });
    return { collectiviteId, caller, editor, auditeur };
  };

  const readState = async (collectiviteId: number) => ({
    pilotes: await database.db
      .select()
      .from(actionPiloteTable)
      .where(eq(actionPiloteTable.collectiviteId, collectiviteId))
      .orderBy(actionPiloteTable.actionId),
    statuts: await database.db
      .select()
      .from(actionStatutTable)
      .where(eq(actionStatutTable.collectiviteId, collectiviteId))
      .orderBy(actionStatutTable.actionId),
    historique: await database.db
      .select()
      .from(historiqueActionStatutTable)
      .where(eq(historiqueActionStatutTable.collectiviteId, collectiviteId))
      .orderBy(historiqueActionStatutTable.id),
  });

  test("un refus d'audit conserve les pilotes et statuts ; seul l'auditeur peut modifier un audit en cours", async () => {
    const { collectiviteId, caller, editor, auditeur } = await setupRole();
    const [audit] = await database.db
      .update(auditTable)
      .set({ dateDebut: new Date().toISOString() })
      .where(eq(auditTable.collectiviteId, collectiviteId))
      .returning();
    await addAuditeurPermission({
      databaseService: database,
      auditId: audit.id,
      userId: auditeur.id,
    });
    const before = await readState(collectiviteId);

    await expect(
      caller.referentiels.labellisations.updateRoleMesure({
        collectiviteId,
        mesureId,
        pilotes: [],
      })
    ).rejects.toThrow('Un audit est en cours');
    expect(await readState(collectiviteId)).toEqual(before);

    const auditeurCaller = router.createCaller({ user: auditeur });
    await auditeurCaller.referentiels.labellisations.updateRoleMesure({
      collectiviteId,
      mesureId,
      pilotes: [{ userId: editor.id }],
    });
    const after = await readState(collectiviteId);
    expect(
      after.statuts.find((statut) => statut.actionId === mesureId)?.avancement
    ).toBe('fait');
    expect(after.pilotes).toEqual(before.pilotes);

    await database.db
      .update(auditTable)
      .set({ valide: true, dateFin: new Date().toISOString() })
      .where(eq(auditTable.id, audit.id));
    await expect(
      caller.referentiels.labellisations.updateRoleMesure({
        collectiviteId,
        mesureId,
        pilotes: [],
      })
    ).rejects.toThrow("L'audit est validé");
    expect(await readState(collectiviteId)).toEqual(after);
  });

  test("une erreur d'écriture du pilote annule aussi les statuts et leur historique", async () => {
    const { collectiviteId, caller } = await setupRole();
    const before = await readState(collectiviteId);
    await expect(
      caller.referentiels.labellisations.updateRoleMesure({
        collectiviteId,
        mesureId,
        pilotes: [{ userId: randomUUID() }],
      })
    ).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    expect(await readState(collectiviteId)).toEqual(before);
  });
});
