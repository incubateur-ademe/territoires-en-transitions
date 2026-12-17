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
import { computeAvisDeadline } from '@tet/domain/demarches';
import { CollectiviteRole } from '@tet/domain/users';
import { NotifiedOnEnum } from '@tet/domain/utils';
import { and, eq, inArray } from 'drizzle-orm';
import { onTestFinished } from 'vitest';
import {
  completeTestDossierPcaet,
  listTestDemarchePcaetExports,
  pickFreeRegionCode,
} from '../demarches-pcaet.test-fixture';
import { pcaetAvisTable } from '../shared/models/pcaet-avis.table';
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

  const transmettre = async ({
    caller,
    collectiviteId,
  }: Pick<Awaited<ReturnType<typeof setup>>, 'caller' | 'collectiviteId'>) => {
    const { id: demarcheId } = await caller.demarches.pcaet.create({
      collectiviteId,
    });
    await completeTestDossierPcaet(db, { collectiviteId, demarcheId });
    const transmise = await caller.demarches.pcaet.transmettrePourAvis({
      collectiviteId,
      demarcheId,
    });
    return { ref: { collectiviteId, demarcheId }, transmise };
  };

  test('aller puis retour : la date d’origine revient, sans nouvelle notification', async () => {
    const context = await setup();
    const { caller, drealId } = context;
    const { ref, transmise } = await transmettre(context);
    const nbNotifications = await countNotificationsDreal(
      ref.demarcheId,
      drealId
    );
    expect(nbNotifications).toBeGreaterThan(0);
    await context.enableSuperAdmin();

    const horsPlateforme =
      await caller.demarches.pcaet.declarerInstruitHorsPlateforme(ref);
    expect(horsPlateforme).toMatchObject({
      status: 'instruit_hors_plateforme',
      transmittedOffPlatform: true,
      transmittedAt: null,
      avisDeadlineAt: null,
      amontModifiable: true,
      avalModifiable: true,
    });
    const saisines = await listSaisines(ref.demarcheId);
    expect(saisines.length).toBeGreaterThan(0);
    expect(
      saisines.every(({ source }) => source === 'depot_hors_plateforme')
    ).toBe(true);
    expect(await listTestDemarchePcaetExports(db, ref.demarcheId)).toEqual([]);

    const reprise = await caller.demarches.pcaet.remettreEnInstruction(ref);
    expect(reprise).toMatchObject({
      status: 'transmis_pour_avis',
      transmittedOffPlatform: false,
      amontModifiable: false,
    });
    // Le journal est écrit dans la même transaction que la transmission, à
    // quelques secondes près.
    const ecartMs = Math.abs(
      new Date(reprise.transmittedAt as string).getTime() -
        new Date(transmise.transmittedAt as string).getTime()
    );
    expect(ecartMs).toBeLessThan(30_000);
    expect(new Date(reprise.avisDeadlineAt as string)).toEqual(
      computeAvisDeadline(new Date(reprise.transmittedAt as string))
    );
    expect(
      (await listSaisines(ref.demarcheId)).every(
        ({ source }) => source === 'transmission'
      )
    ).toBe(true);
    expect(
      (await listTestDemarchePcaetExports(db, ref.demarcheId)).length
    ).toBeGreaterThan(0);
    expect(await countNotificationsDreal(ref.demarcheId, drealId)).toBe(
      nbNotifications
    );
  });

  test('un dépôt créé hors plateforme : complétude exigée, puis vraie transmission', async () => {
    const { caller, collectiviteId, drealId, enableSuperAdmin } = await setup();
    const { id: demarcheId } = await caller.demarches.pcaet.create({
      collectiviteId,
      transmittedOffPlatform: true,
    });
    const ref = { collectiviteId, demarcheId };
    await enableSuperAdmin();

    await expect(
      caller.demarches.pcaet.remettreEnInstruction(ref)
    ).rejects.toThrow('DOSSIER_INCOMPLET');

    await completeTestDossierPcaet(db, ref);
    const avant = Date.now();
    const reprise = await caller.demarches.pcaet.remettreEnInstruction(ref);
    expect(reprise.status).toBe('transmis_pour_avis');
    expect(
      new Date(reprise.transmittedAt as string).getTime()
    ).toBeGreaterThanOrEqual(avant);
    expect(await countNotificationsDreal(demarcheId, drealId)).toBeGreaterThan(
      0
    );
  });

  test('refusée sans le mode super admin, dans les deux sens', async () => {
    const context = await setup();
    const { caller } = context;
    const { ref } = await transmettre(context);
    await expect(
      caller.demarches.pcaet.declarerInstruitHorsPlateforme(ref)
    ).rejects.toThrow('NON_SUPER_ADMIN');

    const autre = await setup();
    const { id: demarcheId } = await autre.caller.demarches.pcaet.create({
      collectiviteId: autre.collectiviteId,
      transmittedOffPlatform: true,
    });
    await expect(
      autre.caller.demarches.pcaet.remettreEnInstruction({
        collectiviteId: autre.collectiviteId,
        demarcheId,
      })
    ).rejects.toThrow('NON_SUPER_ADMIN');
  });

  test('refusée depuis tout autre statut, même en super admin', async () => {
    const { caller, collectiviteId, enableSuperAdmin } = await setup();
    const { id: demarcheId } = await caller.demarches.pcaet.create({
      collectiviteId,
    });
    await enableSuperAdmin();
    const ref = { collectiviteId, demarcheId };

    await expect(
      caller.demarches.pcaet.declarerInstruitHorsPlateforme(ref)
    ).rejects.toThrow('TRANSITION_NOT_ALLOWED');
    await expect(
      caller.demarches.pcaet.remettreEnInstruction(ref)
    ).rejects.toThrow('TRANSITION_NOT_ALLOWED');
  });

  test('une saisine qui porte un avis garde sa provenance, et son avis', async () => {
    const context = await setup();
    const { ref } = await transmettre(context);
    const saisineDreal = (await listSaisines(ref.demarcheId)).find(
      ({ instructeurId }) => instructeurId === context.drealId
    );
    if (!saisineDreal) {
      throw new Error('La DREAL du test doit être saisie');
    }
    await db.db.insert(pcaetAvisTable).values({
      demandeAvisId: saisineDreal.id,
      emetteurCollectiviteId: context.drealId,
      auTitreDe: 'prefet_region',
    });
    await context.enableSuperAdmin();

    await context.caller.demarches.pcaet.declarerInstruitHorsPlateforme(ref);

    const apres = await listSaisines(ref.demarcheId);
    expect(apres.find(({ id }) => id === saisineDreal.id)?.source).toBe(
      'transmission'
    );
    expect(
      await db.db
        .select({ id: pcaetAvisTable.id })
        .from(pcaetAvisTable)
        .where(eq(pcaetAvisTable.demandeAvisId, saisineDreal.id))
    ).toHaveLength(1);
  });
});
