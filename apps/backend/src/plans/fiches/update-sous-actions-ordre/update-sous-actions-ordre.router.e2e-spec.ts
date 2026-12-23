import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { historiqueFicheActionTable } from '@tet/backend/plans/fiches/shared/models/historique-fiche-action.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import { inArray } from 'drizzle-orm';
import { createFiche } from '../fiches.test-fixture';

describe("Changer l'ordre des sous-actions", () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let collectiviteId: number;
  let admin: AuthenticatedUser;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    const { collectivite, user } = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    collectiviteId = collectivite.id;
    admin = getAuthUserFromUserCredentials(user);

    return async () => {
      await app.close();
    };
  });

  const createSousAction = (parentId: number, titre: string) =>
    createFiche({
      caller: router.createCaller({ user: admin }),
      ficheInput: { collectiviteId, parentId, titre },
    });

  const createActionWithSousActions = async () => {
    const ficheId = await createFiche({
      caller: router.createCaller({ user: admin }),
      ficheInput: { collectiviteId, titre: 'Action' },
    });
    const a = await createSousAction(ficheId, 'A');
    const b = await createSousAction(ficheId, 'B');
    const c = await createSousAction(ficheId, 'C');
    return { ficheId, a, b, c };
  };

  const updateOrdre = (
    ficheId: number,
    sousActionIds: number[],
    user = admin
  ) =>
    router
      .createCaller({ user })
      .plans.fiches.updateSousActionsOrdre({ ficheId, sousActionIds });

  const listSousActions = async (ficheId: number) => {
    const { data } = await router
      .createCaller({ user: admin })
      .plans.fiches.listFiches({
        collectiviteId,
        filters: { parentsId: [ficheId] },
        queryOptions: {
          sort: [{ field: 'ordre', direction: 'asc' }],
          limit: 'all',
        },
      });
    return data;
  };

  const listIds = async (ficheId: number) =>
    (await listSousActions(ficheId)).map(({ id }) => id);

  const listTitres = async (ficheId: number) =>
    (await listSousActions(ficheId)).map(({ titre }) => titre);

  test('garde la date de création tant que rien n’est déplacé', async () => {
    const { ficheId, a, b, c } = await createActionWithSousActions();

    expect(await listIds(ficheId)).toEqual([a, b, c]);
  });

  test('applique le dernier ordre choisi, et place une nouvelle sous-action à la fin', async () => {
    const { ficheId, a, b, c } = await createActionWithSousActions();

    await updateOrdre(ficheId, [c, a, b]);
    expect(await listIds(ficheId)).toEqual([c, a, b]);

    const d = await createSousAction(ficheId, 'D');
    expect(await listIds(ficheId)).toEqual([c, a, b, d]);

    await updateOrdre(ficheId, [c, d, a, b]);
    expect(await listIds(ficheId)).toEqual([c, d, a, b]);
  });

  test('ne trace aucune modification sur les sous-actions déplacées', async () => {
    const { ficheId, a, b, c } = await createActionWithSousActions();
    const readTraces = async () => ({
      historique: await db.db
        .select()
        .from(historiqueFicheActionTable)
        .where(inArray(historiqueFicheActionTable.ficheId, [ficheId, a, b, c]))
        .orderBy(historiqueFicheActionTable.id),
      modifiedAt: (await listSousActions(ficheId))
        .map(({ id, modifiedAt }) => ({ id, modifiedAt }))
        .sort((first, second) => first.id - second.id),
    });
    const before = await readTraces();

    await updateOrdre(ficheId, [c, b, a]);

    expect(await readTraces()).toEqual(before);
  });

  test("refuse une sous-action d'une autre action, sans rien changer", async () => {
    const { ficheId, a, b, c } = await createActionWithSousActions();
    const autre = await createActionWithSousActions();

    await expect(
      updateOrdre(ficheId, [c, autre.a, b, a])
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(await listIds(ficheId)).toEqual([a, b, c]);
    expect(await listIds(autre.ficheId)).toEqual([autre.a, autre.b, autre.c]);
  });

  test('refuse un membre en lecture seule', async () => {
    const { ficheId, a, b, c } = await createActionWithSousActions();
    const { user } = await addTestUser(db, {
      collectiviteId,
      role: CollectiviteRole.LECTURE,
    });

    await expect(
      updateOrdre(ficheId, [c, b, a], getAuthUserFromUserCredentials(user))
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await listIds(ficheId)).toEqual([a, b, c]);
  });

  test("n'autorise un contributeur que s'il pilote l'action", async () => {
    const { ficheId, a, b, c } = await createActionWithSousActions();
    const { user } = await addTestUser(db, {
      collectiviteId,
      role: CollectiviteRole.EDITION_FICHES_INDICATEURS,
    });
    const contributeur = getAuthUserFromUserCredentials(user);

    await expect(
      updateOrdre(ficheId, [c, b, a], contributeur)
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await router.createCaller({ user: admin }).plans.fiches.update({
      ficheId,
      ficheFields: { pilotes: [{ userId: contributeur.id }] },
      isNotificationEnabled: false,
    });
    await updateOrdre(ficheId, [c, b, a], contributeur);
    expect(await listIds(ficheId)).toEqual([c, b, a]);
  });

  test("garde l'ordre choisi quand l'action est dupliquée", async () => {
    const { ficheId, a, b, c } = await createActionWithSousActions();
    await updateOrdre(ficheId, [c, a, b]);

    const { ficheId: copieId } = await router
      .createCaller({ user: admin })
      .plans.fiches.duplicate({ ficheId });

    expect(await listTitres(copieId)).toEqual(['C', 'A', 'B']);
  });

  test("garde l'ordre choisi quand le plan est dupliqué", async () => {
    const caller = router.createCaller({ user: admin });
    const plan = await caller.plans.plans.create({
      nom: 'Plan',
      collectiviteId,
    });
    const { ficheId, a, b, c } = await createActionWithSousActions();
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: { axes: [{ id: plan.id }] },
      isNotificationEnabled: false,
    });
    await updateOrdre(ficheId, [c, a, b]);

    const { planId } = await caller.plans.plans.duplicate({
      planId: plan.id,
      nom: 'Plan (copie)',
    });
    const { data: actions } = await caller.plans.fiches.listFiches({
      collectiviteId,
      filters: { planActionIds: [planId] },
    });

    expect(await listTitres(actions[0].id)).toEqual(['C', 'A', 'B']);
  });
});
