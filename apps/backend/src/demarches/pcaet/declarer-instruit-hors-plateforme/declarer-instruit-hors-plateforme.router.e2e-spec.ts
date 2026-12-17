import { INestApplication } from '@nestjs/common';
import {
  addTestCollectiviteAndUser,
  cleanupCollectiviteDemarches,
} from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
} from '@tet/backend/test';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { addAndEnableUserSuperAdminMode } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { notificationTable } from '@tet/backend/utils/notifications/models/notification.table';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import { NotifiedOnEnum } from '@tet/domain/utils';
import { and, eq, inArray } from 'drizzle-orm';
import { onTestFinished } from 'vitest';
import {
  completeTestDossierPcaet,
  pickFreeRegionCode,
} from '../demarches-pcaet.test-fixture';
import { pcaetDemandeAvisTable } from '../shared/models/pcaet-demande-avis.table';

describe('Bascule « instruit hors plateforme » par un super admin', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;

  beforeAll(async () => {
    app = await getTestApp();
    router = app.get(TrpcRouter);
    db = await getTestDatabase(app);

    return async () => {
      await app.close();
    };
  });

  /** Une collectivité couverte par une DREAL qui a un agent. */
  const setup = async () => {
    const regionCode = await pickFreeRegionCode(db, 'dreal');
    const fixture = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: { regionCode },
    });
    const dreal = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: {
        type: 'dreal',
        regionCode,
        nom: 'DREAL test bascule hors plateforme',
      },
    });
    onTestFinished(async () => {
      await cleanupCollectiviteDemarches(db, fixture.collectivite.id);
      // Le plan rattaché par `completeTestDossierPcaet` retient la collectivité.
      await db.db
        .delete(axeTable)
        .where(eq(axeTable.collectiviteId, fixture.collectivite.id));
      await fixture.cleanup();
      await dreal.cleanup();
    });
    const user = getAuthUserFromUserCredentials(fixture.user);
    const caller = router.createCaller({ user });
    return {
      caller,
      collectiviteId: fixture.collectivite.id,
      drealId: dreal.collectivite.id,
      enableSuperAdmin: async () => {
        const { cleanup } = await addAndEnableUserSuperAdminMode({
          app,
          caller,
          userId: user.id,
        });
        onTestFinished(cleanup);
      },
    };
  };

  const listSaisines = (demarcheId: number) =>
    db.db
      .select({
        id: pcaetDemandeAvisTable.id,
        instructeurId: pcaetDemandeAvisTable.instructeurCollectiviteId,
        source: pcaetDemandeAvisTable.source,
      })
      .from(pcaetDemandeAvisTable)
      .where(eq(pcaetDemandeAvisTable.demarcheId, demarcheId));

  /** Les notifications adressées à la DREAL du test, la seule qu'il maîtrise. */
  const countNotificationsDreal = async (
    demarcheId: number,
    drealId: number
  ) => {
    const demandeIds = (await listSaisines(demarcheId))
      .filter(({ instructeurId }) => instructeurId === drealId)
      .map(({ id }) => `${id}`);
    const rows = await db.db
      .select({ id: notificationTable.id })
      .from(notificationTable)
      .where(
        and(
          eq(
            notificationTable.notifiedOn,
            NotifiedOnEnum['DEMARCHES.PCAET.DOSSIER_TRANSMIS_POUR_AVIS']
          ),
          inArray(notificationTable.entityId, demandeIds)
        )
      );
    return rows.length;
  };

  test('aller puis retour : les services saisis sans notification, puis une vraie transmission', async () => {
    const { caller, collectiviteId, drealId, enableSuperAdmin } = await setup();
    const { id: demarcheId } = await caller.demarches.pcaet.create({
      collectiviteId,
    });
    const ref = { collectiviteId, demarcheId };
    await enableSuperAdmin();

    const horsPlateforme =
      await caller.demarches.pcaet.declarerInstruitHorsPlateforme(ref);
    expect(horsPlateforme).toMatchObject({
      status: 'instruit_hors_plateforme',
      transmittedOffPlatform: true,
      transmittedAt: null,
      avisDeadlineAt: null,
    });
    const saisines = await listSaisines(demarcheId);
    expect(saisines.map(({ instructeurId }) => instructeurId)).toContain(
      drealId
    );
    expect(
      saisines.every(({ source }) => source === 'depot_hors_plateforme')
    ).toBe(true);
    expect(await countNotificationsDreal(demarcheId, drealId)).toBe(0);

    const retour = await caller.demarches.pcaet.remettreEnElaboration(ref);
    expect(retour).toMatchObject({
      status: 'en_elaboration',
      transmittedOffPlatform: false,
      transmittedAt: null,
    });
    expect(await listSaisines(demarcheId)).toEqual([]);

    await completeTestDossierPcaet(db, ref);
    const transmise = await caller.demarches.pcaet.transmettrePourAvis(ref);
    expect(transmise.status).toBe('transmis_pour_avis');
    expect(await countNotificationsDreal(demarcheId, drealId)).toBeGreaterThan(
      0
    );
  });

  test('refusée sans le mode super admin, dans les deux sens', async () => {
    const { caller, collectiviteId } = await setup();
    const { id: enElaboration } = await caller.demarches.pcaet.create({
      collectiviteId,
    });
    await expect(
      caller.demarches.pcaet.declarerInstruitHorsPlateforme({
        collectiviteId,
        demarcheId: enElaboration,
      })
    ).rejects.toThrow('NON_SUPER_ADMIN');

    const autre = await setup();
    const { id: horsPlateforme } = await autre.caller.demarches.pcaet.create({
      collectiviteId: autre.collectiviteId,
      transmittedOffPlatform: true,
    });
    await expect(
      autre.caller.demarches.pcaet.remettreEnElaboration({
        collectiviteId: autre.collectiviteId,
        demarcheId: horsPlateforme,
      })
    ).rejects.toThrow('NON_SUPER_ADMIN');
  });

  test('refusée sur un dossier transmis, même en super admin', async () => {
    const { caller, collectiviteId, enableSuperAdmin } = await setup();
    const { id: demarcheId } = await caller.demarches.pcaet.create({
      collectiviteId,
    });
    const ref = { collectiviteId, demarcheId };
    await completeTestDossierPcaet(db, ref);
    await caller.demarches.pcaet.transmettrePourAvis(ref);
    await enableSuperAdmin();

    await expect(
      caller.demarches.pcaet.declarerInstruitHorsPlateforme(ref)
    ).rejects.toThrow('TRANSITION_NOT_ALLOWED');
    await expect(
      caller.demarches.pcaet.remettreEnElaboration(ref)
    ).rejects.toThrow('TRANSITION_NOT_ALLOWED');
  });
});
