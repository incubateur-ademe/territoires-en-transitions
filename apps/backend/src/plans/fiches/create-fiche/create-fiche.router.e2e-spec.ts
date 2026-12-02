import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  restrictToApiKeyPermissions,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { Collectivite } from '@tet/domain/collectivites';
import { StatutEnum } from '@tet/domain/plans';
import { CollectiviteRole } from '@tet/domain/users';
import { eq } from 'drizzle-orm';

describe('Create Fiche Action', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;

  let collectivite: Collectivite;
  let editorUser: AuthenticatedUser;
  let noAccessUser: AuthenticatedUser;

  beforeAll(async () => {
    app = await getTestApp();
    router = await app.get(TrpcRouter);
    db = await getTestDatabase(app);

    const testCollectiviteAndUserResult = await addTestCollectiviteAndUser(db, {
      user: {
        role: CollectiviteRole.ADMIN,
      },
    });

    collectivite = testCollectiviteAndUserResult.collectivite;
    editorUser = getAuthUserFromUserCredentials(
      testCollectiviteAndUserResult.user
    );

    const noAccessUserResult = await addTestUser(db);
    noAccessUser = getAuthUserFromUserCredentials(noAccessUserResult.user);

  });

  afterAll(async () => {
    await app.close();
  });

  describe('Create Fiche Action - Success Cases', () => {
    test('Successfully create a fiche action', async () => {
      const caller = router.createCaller({ user: editorUser });

      const ficheInput = {
        titre: 'Fiche à créer',
        collectiviteId: collectivite.id,
      };

      const createdFiche = await caller.plans.fiches.create({
        fiche: ficheInput,
      });
      const ficheId = createdFiche.id;
      assert(ficheId);

      onTestFinished(async () => {
        await caller.plans.fiches.delete({ ficheId, deleteMode: 'hard' });
      });

      const fiche = await caller.plans.fiches.get({ id: ficheId });

      expect(fiche).toEqual(
        expect.objectContaining({
          id: ficheId,
          titre: ficheInput.titre,
          collectiviteId: collectivite.id,
        })
      );
    });
  });

  describe('Create Fiche Action - Jauge', () => {
    test.each([
      { statut: StatutEnum.REALISE, jauge: 100 },
      { statut: StatutEnum.EN_COURS, jauge: 0 },
      { statut: StatutEnum.A_VENIR, jauge: 0 },
      { statut: null, jauge: 0 },
    ])(
      'Une fiche créée au statut $statut démarre à la jauge $jauge',
      async ({ statut, jauge }) => {
        const caller = router.createCaller({ user: editorUser });

        const { id: ficheId } = await caller.plans.fiches.create({
          fiche: { collectiviteId: collectivite.id, statut, jauge: 40 },
        });
        onTestFinished(async () => {
          await caller.plans.fiches.delete({ ficheId, deleteMode: 'hard' });
        });

        const fiche = await caller.plans.fiches.get({ id: ficheId });
        expect(fiche).toMatchObject({ statut, jauge });
      }
    );

    test('Une fiche créée avec le statut Réalisé dans ses champs démarre à 100 %', async () => {
      const caller = router.createCaller({ user: editorUser });

      const { id: ficheId } = await caller.plans.fiches.create({
        fiche: { collectiviteId: collectivite.id },
        ficheFields: { statut: StatutEnum.REALISE },
      });
      onTestFinished(async () => {
        await caller.plans.fiches.delete({ ficheId, deleteMode: 'hard' });
      });

      const fiche = await caller.plans.fiches.get({ id: ficheId });
      expect(fiche).toMatchObject({ statut: StatutEnum.REALISE, jauge: 100 });
    });

    test('Une sous-action créée Réalisé reste à 0 %', async () => {
      const caller = router.createCaller({ user: editorUser });

      const { id: parentId } = await caller.plans.fiches.create({
        fiche: { collectiviteId: collectivite.id },
      });
      const { id: sousActionId } = await caller.plans.fiches.create({
        fiche: {
          collectiviteId: collectivite.id,
          parentId,
          statut: StatutEnum.REALISE,
        },
      });
      onTestFinished(async () => {
        for (const ficheId of [sousActionId, parentId]) {
          await caller.plans.fiches.delete({ ficheId, deleteMode: 'hard' });
        }
      });

      const sousAction = await caller.plans.fiches.get({ id: sousActionId });
      expect(sousAction).toMatchObject({
        statut: StatutEnum.REALISE,
        jauge: 0,
      });
    });
  });

  describe('Create Fiche Action - clé API restreinte', () => {
    test('une clé API en lecture seule ne crée pas de sous-action sous une fiche que son propriétaire peut modifier', async () => {
      const caller = router.createCaller({ user: editorUser });
      const { id: parentId } = await caller.plans.fiches.create({
        fiche: { collectiviteId: collectivite.id },
      });
      onTestFinished(async () => {
        await caller.plans.fiches.delete({
          ficheId: parentId,
          deleteMode: 'hard',
        });
      });

      const keyCaller = router.createCaller({
        user: restrictToApiKeyPermissions(editorUser, ['plans.fiches.read']),
      });
      await expect(
        keyCaller.plans.fiches.create({
          fiche: { collectiviteId: collectivite.id, parentId },
        })
      ).rejects.toThrow(/plans.fiches.create/);
    });

    test('une clé API sans plans.fiches.update ne modifie pas une fiche que son propriétaire peut modifier', async () => {
      const caller = router.createCaller({ user: editorUser });
      const { id: ficheId } = await caller.plans.fiches.create({
        fiche: { collectiviteId: collectivite.id },
      });
      onTestFinished(async () => {
        await caller.plans.fiches.delete({ ficheId, deleteMode: 'hard' });
      });

      const keyCaller = router.createCaller({
        user: restrictToApiKeyPermissions(editorUser, ['plans.fiches.read']),
      });
      await expect(
        keyCaller.plans.fiches.update({
          ficheId,
          ficheFields: { titre: 'via une clé en lecture seule' },
        })
      ).rejects.toThrow();
    });
  });

  describe('Create Fiche Action - Validation', () => {
    test('Cannot create a fiche with a titre exceeding 300 characters', async () => {
      const caller = router.createCaller({ user: editorUser });

      const longTitre = 'a'.repeat(301);

      await expect(
        caller.plans.fiches.create({
          fiche: {
            titre: longTitre,
            collectiviteId: collectivite.id,
          },
        })
      ).rejects.toThrow('Le titre ne doit pas dépasser 300 caractères');
    });

    test('Server-controlled fields (createdBy, id) cannot be spoofed via payload', async () => {
      const caller = router.createCaller({ user: editorUser });
      const spoofedUserId = noAccessUser.id;

      // Cast volontaire : `id` et `createdBy` n'existent plus dans le shape
      // ficheSchemaCreate côté types — on simule un client malicieux qui
      // bypasse le type-system pour les envoyer quand même.
      const maliciousPayload = {
        titre: 'Tentative de spoof',
        collectiviteId: collectivite.id,
        id: 999999,
        createdBy: spoofedUserId,
      } as unknown as Parameters<typeof caller.plans.fiches.create>[0]['fiche'];

      const created = await caller.plans.fiches.create({
        fiche: maliciousPayload,
      });
      const ficheId = created.id;
      assert(ficheId);

      onTestFinished(async () => {
        await caller.plans.fiches.delete({ ficheId, deleteMode: 'hard' });
      });

      // createdBy doit être l'utilisateur authentifié, pas l'id spoofé.
      // On lit la colonne brute pour éviter le JOIN sur dcp qui peut ne pas
      // avoir de row pour les utilisateurs de test.
      const [row] = await db.db
        .select({ createdBy: ficheActionTable.createdBy })
        .from(ficheActionTable)
        .where(eq(ficheActionTable.id, ficheId));
      expect(row.createdBy).toBe(editorUser.id);
      expect(row.createdBy).not.toBe(spoofedUserId);
    });
  });

  describe('Create Fiche Action - Access Rights', () => {
    test('User without rights on collectivite cannot create fiche', async () => {
      const caller = router.createCaller({ user: noAccessUser });

      await expect(
        caller.plans.fiches.create({
          fiche: {
            titre: 'Fiche non autorisée',
            collectiviteId: collectivite.id,
          },
        })
      ).rejects.toThrow(
        `Droits insuffisants, l'utilisateur ${noAccessUser.id} n'a pas l'autorisation plans.fiches.create sur la ressource Collectivité ${collectivite.id}`
      );
    });

    test('User with lecture rights on collectivite cannot create fiche', async () => {
      const { user, cleanup } = await addTestUser(db, {
        collectiviteId: collectivite.id,
        role: CollectiviteRole.LECTURE,
      });

      onTestFinished(async () => {
        await cleanup();
      });

      const lectureUser = getAuthUserFromUserCredentials(user);
      const caller = router.createCaller({ user: lectureUser });

      await expect(
        caller.plans.fiches.create({
          fiche: {
            titre: 'Fiche non autorisée',
            collectiviteId: collectivite.id,
          },
        })
      ).rejects.toThrow(
        `Droits insuffisants, l'utilisateur ${user.id} n'a pas l'autorisation plans.fiches.create sur la ressource Collectivité ${collectivite.id}`
      );
    });

    test('User with limited edition rights on collectivite cannot create fiche', async () => {
      const { user, cleanup } = await addTestUser(db, {
        collectiviteId: collectivite.id,
        role: CollectiviteRole.EDITION_FICHES_INDICATEURS,
      });

      onTestFinished(async () => {
        await cleanup();
      });

      const limitedEditionUser = getAuthUserFromUserCredentials(user);
      const caller = router.createCaller({ user: limitedEditionUser });

      await expect(
        caller.plans.fiches.create({
          fiche: {
            titre: 'Fiche non autorisée',
            collectiviteId: collectivite.id,
          },
        })
      ).rejects.toThrow(
        `Droits insuffisants, l'utilisateur ${user.id} n'a pas l'autorisation plans.fiches.create sur la ressource Collectivité ${collectivite.id}`
      );
    });

    test('Contributeur pilote can create a sous-action under a fiche they pilot', async () => {
      const { user, cleanup } = await addTestUser(db, {
        collectiviteId: collectivite.id,
        role: CollectiviteRole.EDITION_FICHES_INDICATEURS,
      });

      onTestFinished(async () => {
        await cleanup();
      });

      const editorCaller = router.createCaller({ user: editorUser });
      const parentFiche = await editorCaller.plans.fiches.create({
        fiche: {
          titre: 'Fiche parente pilotée par le contributeur',
          collectiviteId: collectivite.id,
        },
      });
      const parentFicheId = parentFiche.id;
      assert(parentFicheId);

      await db.db.insert(ficheActionPiloteTable).values({
        ficheId: parentFicheId,
        userId: user.id,
        createdBy: editorUser.id,
      });

      const contributeurUser = getAuthUserFromUserCredentials(user);
      const contributeurCaller = router.createCaller({
        user: contributeurUser,
      });

      const sousAction = await contributeurCaller.plans.fiches.create({
        fiche: {
          titre: 'Sous-action créée par le contributeur',
          collectiviteId: collectivite.id,
          parentId: parentFicheId,
        },
      });
      const sousActionId = sousAction.id;
      expect(sousActionId).toBeDefined();

      onTestFinished(async () => {
        await editorCaller.plans.fiches.delete({
          ficheId: sousActionId,
          deleteMode: 'hard',
        });
        await editorCaller.plans.fiches.delete({
          ficheId: parentFicheId,
          deleteMode: 'hard',
        });
      });

      expect(sousAction).toEqual(
        expect.objectContaining({
          id: sousActionId,
          parentId: parentFicheId,
          collectiviteId: collectivite.id,
        })
      );
    });

    test('Contributeur non-pilote cannot create a sous-action under a fiche they do not pilot', async () => {
      const { user, cleanup } = await addTestUser(db, {
        collectiviteId: collectivite.id,
        role: CollectiviteRole.EDITION_FICHES_INDICATEURS,
      });

      onTestFinished(async () => {
        await cleanup();
      });

      const editorCaller = router.createCaller({ user: editorUser });
      const parentFiche = await editorCaller.plans.fiches.create({
        fiche: {
          titre: 'Fiche parente non pilotée par le contributeur',
          collectiviteId: collectivite.id,
        },
      });
      const parentFicheId = parentFiche.id;
      assert(parentFicheId);

      onTestFinished(async () => {
        await editorCaller.plans.fiches.delete({
          ficheId: parentFicheId,
          deleteMode: 'hard',
        });
      });

      const contributeurUser = getAuthUserFromUserCredentials(user);
      const contributeurCaller = router.createCaller({
        user: contributeurUser,
      });

      await expect(
        contributeurCaller.plans.fiches.create({
          fiche: {
            titre: 'Sous-action non autorisée',
            collectiviteId: collectivite.id,
            parentId: parentFicheId,
          },
        })
      ).rejects.toThrow(
        `Droits insuffisants, l'utilisateur ${user.id} n'a pas l'autorisation plans.fiches.update sur la ressource Collectivité ${collectivite.id}`
      );
    });

    test('Cannot create a sous-action in a different collectivite than its parent fiche', async () => {
      const { user, cleanup } = await addTestUser(db, {
        collectiviteId: collectivite.id,
        role: CollectiviteRole.EDITION_FICHES_INDICATEURS,
      });

      const otherCollectiviteAndUser = await addTestCollectiviteAndUser(db, {
        user: {
          role: CollectiviteRole.ADMIN,
        },
      });
      const otherCollectivite = otherCollectiviteAndUser.collectivite;

      onTestFinished(async () => {
        await cleanup();
        await otherCollectiviteAndUser.cleanup();
      });

      const editorCaller = router.createCaller({ user: editorUser });
      const parentFiche = await editorCaller.plans.fiches.create({
        fiche: {
          titre: 'Fiche parente dans la collectivité principale',
          collectiviteId: collectivite.id,
        },
      });
      const parentFicheId = parentFiche.id;
      assert(parentFicheId);

      await db.db.insert(ficheActionPiloteTable).values({
        ficheId: parentFicheId,
        userId: user.id,
        createdBy: editorUser.id,
      });

      onTestFinished(async () => {
        await editorCaller.plans.fiches.delete({
          ficheId: parentFicheId,
          deleteMode: 'hard',
        });
      });

      const contributeurUser = getAuthUserFromUserCredentials(user);
      const contributeurCaller = router.createCaller({
        user: contributeurUser,
      });

      // Le contributeur pilote la fiche parente (dans la collectivité principale),
      // mais tente de créer une sous-action dans une autre collectivité :
      // la création doit être refusée.
      await expect(
        contributeurCaller.plans.fiches.create({
          fiche: {
            titre: 'Sous-action avec mauvaise collectivité',
            collectiviteId: otherCollectivite.id,
            parentId: parentFicheId,
          },
        })
      ).rejects.toThrow(
        `La sous-action doit appartenir à la même collectivité que la fiche parente ${parentFicheId}`
      );
    });
  });
});
