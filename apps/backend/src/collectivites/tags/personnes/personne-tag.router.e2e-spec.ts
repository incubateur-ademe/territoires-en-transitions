import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { transferredTables } from '@tet/backend/collectivites/tags/personnes/personne-tag.service';
import { personneTagTable } from '@tet/backend/collectivites/tags/personnes/personne-tag.table';
import { demarchePiloteTable } from '@tet/backend/demarches/shared/models/demarche-pilote.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionReferentTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-referent.table';
import { createPlan } from '@tet/backend/plans/fiches/fiches.test-fixture';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { planPiloteTable } from '@tet/backend/plans/fiches/shared/models/plan-pilote.table';
import { planReferentTable } from '@tet/backend/plans/fiches/shared/models/plan-referent.table';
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
import { Collectivite, TagEnum } from '@tet/domain/collectivites';
import { DemarcheTypeEnum } from '@tet/domain/demarches';
import { CollectiviteRole } from '@tet/domain/users';
import { eq, getTableName, inArray, sql } from 'drizzle-orm';
import { onTestFinished } from 'vitest';
import { invitationTable } from '../../membres/invitation.table';

describe('Test PersonneTagService', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let adminUser: AuthenticatedUser;
  let adminUserId: string;
  let databaseService: DatabaseService;
  let collectivite: Collectivite;

  // Tags
  let tag1Id: number;
  // tag2Id est créé uniquement pour avoir 4 tags dans la collectivité (non référencé ensuite)
  let _tag2Id: number;
  let tag3Id: number;
  let _tag4Id: number;

  // Fiches
  let ficheIds: number[];

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    databaseService = await getTestDatabase(app);

    // Create collectivite with admin user
    const testResult = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
    });
    collectivite = testResult.collectivite;
    adminUser = getAuthUserFromUserCredentials(testResult.user);
    adminUserId = testResult.user.id;

    const caller = router.createCaller({ user: adminUser });

    // Create 4 personne tags
    const [t1] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Lou Piote Test', collectiviteId: collectivite.id })
      .returning();
    const [t2] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Mia Réfé Test', collectiviteId: collectivite.id })
      .returning();
    const [t3] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Harry Cot Test', collectiviteId: collectivite.id })
      .returning();
    const [t4] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Zéli Tag Test', collectiviteId: collectivite.id })
      .returning();
    tag1Id = t1.id;
    _tag2Id = t2.id;
    tag3Id = t3.id;
    _tag4Id = t4.id;

    // Create 6 fiches
    const fiches = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        caller.plans.fiches.create({
          fiche: {
            collectiviteId: collectivite.id,
            titre: `Fiche personne-tag test ${i + 1}`,
          },
        })
      )
    );
    ficheIds = fiches.map((f) => f.id);

    // Setup pilotes: admin on fiche1, tag1 on fiche1+fiche2, tag3 on fiche3+fiche4
    await databaseService.db.insert(ficheActionPiloteTable).values([
      { ficheId: ficheIds[0], userId: adminUserId, createdBy: adminUserId },
      { ficheId: ficheIds[0], tagId: tag1Id, createdBy: adminUserId },
      { ficheId: ficheIds[1], tagId: tag1Id, createdBy: adminUserId },
      { ficheId: ficheIds[2], tagId: tag3Id, createdBy: adminUserId },
      { ficheId: ficheIds[3], tagId: tag3Id, createdBy: adminUserId },
    ]);

    // Setup referents: tag3 on fiche1,fiche5,fiche6; tag1 on fiche4; admin on fiche2
    await databaseService.db.insert(ficheActionReferentTable).values([
      { ficheId: ficheIds[0], tagId: tag3Id, createdBy: adminUserId },
      { ficheId: ficheIds[1], userId: adminUserId, createdBy: adminUserId },
      { ficheId: ficheIds[3], tagId: tag1Id, createdBy: adminUserId },
      { ficheId: ficheIds[4], tagId: tag3Id, createdBy: adminUserId },
      { ficheId: ficheIds[5], tagId: tag3Id, createdBy: adminUserId },
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  test('Appelle liste en tant que visiteur', async () => {
    const caller = router.createCaller({ user: adminUser });
    await expect(
      caller.collectivites.tags.personnes.list({
        collectiviteId: 99999,
      })
    ).resolves.toBeDefined();
  });

  test('Appelle list', async () => {
    const caller = router.createCaller({ user: adminUser });
    const invitationEmail = `personne-tag-list-${crypto.randomUUID()}@test.fr`;

    // Crée explicitement deux tags personnes pour la collectivité de test via le router
    const createdTag1 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Test Tag 1',
      collectiviteId: collectivite.id,
    });
    const createdTag2 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Test Tag 2',
      collectiviteId: collectivite.id,
    });
    const tagIds = [createdTag1.id, createdTag2.id];

    // Crée une invitation via le router, avec les tags associés
    const invitationId = await caller.collectivites.membres.invitations.create({
      collectiviteId: collectivite.id,
      email: invitationEmail,
      role: CollectiviteRole.EDITION,
      tagIds,
    });

    onTestFinished(async () => {
      if (invitationId) {
        await databaseService.db
          .delete(invitationTable)
          .where(eq(invitationTable.id, invitationId));
      }

      await Promise.all(
        tagIds.map((tagId) =>
          caller.collectivites.tags.delete({
            tagType: TagEnum.Personne,
            collectiviteId: collectivite.id,
            id: tagId,
          })
        )
      );
    });

    // Récupère les personne_tag créés pour la collectivité de test
    const result = await caller.collectivites.tags.personnes.list({
      collectiviteId: collectivite.id,
      tagIds,
    });

    // Retourne les 2 personne_tags créés pour la collectivité de test
    expect(result.length).toBe(2);

    // Est-ce qu'il y a bien 2 tags ayant une invitation ?
    expect(result.filter((tag) => tag.email).length).toBe(2);

    // Récupère les deux tags créés
    const resultTwo = await caller.collectivites.tags.personnes.list({
      collectiviteId: collectivite.id,
      tagIds,
    });
    // Retourne 2 tags ?
    expect(resultTwo.length).toBe(2);

    // Si on annule l'invitation, le tag ne doit plus avoir d'invitation associée
    await caller.collectivites.membres.invitations.deletePending({
      email: invitationEmail,
      collectiviteId: collectivite.id,
    });
    const resultAfter = await caller.collectivites.tags.personnes.list({
      collectiviteId: collectivite.id,
      tagIds: [tagIds[0]],
    });
    // Le tag ne doit plus avoir d'invitation associée
    expect(resultAfter.length).toBe(1);
    expect(resultAfter[0].email).toBeNull();
  });

  test('Appelle toUser sans avoir les droits', async () => {
    const caller = router.createCaller({ user: adminUser });
    await expect(
      caller.collectivites.tags.personnes.convertToUser({
        collectiviteId: 99999,
        userId: adminUserId,
        tagIds: [tag1Id, tag3Id],
      })
    ).rejects.toThrowError();
  });

  test("convertToUser renvoie BAD_REQUEST quand l'utilisateur n'est pas membre", async () => {
    const caller = router.createCaller({ user: adminUser });
    const outsider = await addTestUser(databaseService, { collectiviteId: null });
    const tag = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert outsider tag',
      collectiviteId: collectivite.id,
    });

    onTestFinished(async () => {
      await outsider.cleanup();
      await caller.collectivites.tags.delete({
        tagType: TagEnum.Personne,
        collectiviteId: collectivite.id,
        id: tag.id,
      });
    });

    await expect(
      caller.collectivites.tags.personnes.convertToUser({
        collectiviteId: collectivite.id,
        userId: outsider.user.id,
        tagIds: [tag.id],
      })
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: `L'utilisateur ${outsider.user.id} n'est pas rattaché à la collectivité ${collectivite.id}.`,
    });
  });

  test('convertToUser renvoie BAD_REQUEST si le tag appartient à une autre collectivité', async () => {
    const caller = router.createCaller({ user: adminUser });
    const otherCollectivite = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
    });
    const otherCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(otherCollectivite.user),
    });

    const otherTag = await otherCaller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert other collectivite tag',
      collectiviteId: otherCollectivite.collectivite.id,
    });

    onTestFinished(async () => {
      await otherCollectivite.cleanup();
    });

    await expect(
      caller.collectivites.tags.personnes.convertToUser({
        collectiviteId: collectivite.id,
        userId: adminUserId,
        tagIds: [otherTag.id],
      })
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: `Le tag "${otherTag.nom}" (${otherTag.id}) appartient à la collectivité ${otherCollectivite.collectivite.id} et non à la collectivité donnée ${collectivite.id}`,
    });
  });

  test('convertToUser', async () => {
    const caller = router.createCaller({ user: adminUser });

    // Crée explicitement deux tags personnes pour la collectivité de test via le router
    const tag1 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert Tag 1',
      collectiviteId: collectivite.id,
    });
    const tag2 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert Tag 2',
      collectiviteId: collectivite.id,
    });

    // Crée deux fiches actions pour la collectivité 1
    const [fiche1] = await databaseService.db
      .insert(ficheActionTable)
      .values({ collectiviteId: collectivite.id, titre: 'Fiche convert 1' })
      .returning();
    const [fiche2] = await databaseService.db
      .insert(ficheActionTable)
      .values({ collectiviteId: collectivite.id, titre: 'Fiche convert 2' })
      .returning();

    // Ajoute des pilotes et référents basés sur les tags créés
    await databaseService.db.insert(ficheActionPiloteTable).values([
      { ficheId: fiche1.id, tagId: tag1.id, createdBy: adminUser.id },
      { ficheId: fiche2.id, tagId: tag2.id, createdBy: adminUser.id },
    ]);
    await databaseService.db.insert(ficheActionReferentTable).values([
      { ficheId: fiche1.id, tagId: tag1.id, createdBy: adminUser.id },
      { ficheId: fiche2.id, tagId: tag2.id, createdBy: adminUser.id },
    ]);

    // Vérifie avant la transformation qu'il y a bien 2 pilotes tag pour nos tags
    const pilotesBefore = await databaseService.db
      .select()
      .from(ficheActionPiloteTable);
    const tagPilotesBefore = pilotesBefore.filter(
      (p) => p.tagId === tag1.id || p.tagId === tag2.id
    ).length;
    expect(tagPilotesBefore).toBe(2);
    const referentsBefore = await databaseService.db
      .select()
      .from(ficheActionReferentTable);
    const tagReferentsBefore = referentsBefore.filter(
      (r) => r.tagId === tag1.id || r.tagId === tag2.id
    ).length;
    expect(tagReferentsBefore).toBe(2);

    // Lance la transformation pour nos tags
    await caller.collectivites.tags.personnes.convertToUser({
      collectiviteId: collectivite.id,
      userId: adminUserId,
      tagIds: [tag1.id, tag2.id],
    });

    // Vérifie après la transformation
    const pilotesAfter = await databaseService.db
      .select()
      .from(ficheActionPiloteTable);

    // Il n'y a plus de pilotes tag pour nos tags
    const tagPilotesAfter = pilotesAfter.filter(
      (p) => p.tagId === tag1.id || p.tagId === tag2.id
    ).length;
    expect(tagPilotesAfter).toBe(0);

    // Les fiches ont maintenant un pilote utilisateur correspondant à yoloDodoUser
    const userPilotesForUser = pilotesAfter.filter(
      (p) =>
        p.userId === adminUserId &&
        (p.ficheId === fiche1.id || p.ficheId === fiche2.id)
    ).length;
    expect(userPilotesForUser).toBe(2);
    const referentsAfter = await databaseService.db
      .select()
      .from(ficheActionReferentTable);
    const tagReferentsAfter = referentsAfter.filter(
      (r) => r.tagId === tag1.id || r.tagId === tag2.id
    ).length;
    expect(tagReferentsAfter).toBe(0);
    const userReferentsForUser = referentsAfter.filter(
      (r) =>
        r.userId === adminUserId &&
        (r.ficheId === fiche1.id || r.ficheId === fiche2.id)
    ).length;
    expect(userReferentsForUser).toBe(2);
    const tagsAfter = await databaseService.db
      .select()
      .from(personneTagTable)
      .where(inArray(personneTagTable.id, [tag1.id, tag2.id]));
    expect(tagsAfter.length).toBe(0);

    onTestFinished(async () => {
      try {
        await databaseService.db
          .delete(ficheActionPiloteTable)
          .where(
            inArray(ficheActionPiloteTable.ficheId, [fiche1.id, fiche2.id])
          );
        await databaseService.db
          .delete(ficheActionReferentTable)
          .where(
            inArray(ficheActionReferentTable.ficheId, [fiche1.id, fiche2.id])
          );
        await databaseService.db
          .delete(ficheActionTable)
          .where(inArray(ficheActionTable.id, [fiche1.id, fiche2.id]));
        await databaseService.db
          .delete(personneTagTable)
          .where(inArray(personneTagTable.id, [tag1.id, tag2.id]));
      } catch (error) {
        console.error('Erreur lors de la suppression:', error);
      }
    });
  });

  test('convertToUser transfère les pilotes de démarche et les pilotes et référents de plan', async () => {
    const caller = router.createCaller({ user: adminUser });

    const [tag, otherTag] = await Promise.all(
      ['Convert Tag démarche plan', 'Convert Tag démarche plan bis'].map(
        (nom) =>
          caller.collectivites.tags.create({
            tagType: TagEnum.Personne,
            nom,
            collectiviteId: collectivite.id,
          })
      )
    );
    const [demarche] = await databaseService.db
      .insert(demarcheTable)
      .values({
        collectiviteId: collectivite.id,
        type: DemarcheTypeEnum.PCAET,
        titre: 'PCAET convert',
      })
      .returning();
    const [plan1, plan2] = await Promise.all(
      ['Plan convert 1', 'Plan convert 2'].map((nom) =>
        createPlan({
          caller,
          planData: { nom, collectiviteId: collectivite.id },
        })
      )
    );

    onTestFinished(async () => {
      await databaseService.db
        .delete(demarcheTable)
        .where(eq(demarcheTable.id, demarche.id));
      await databaseService.db
        .delete(personneTagTable)
        .where(inArray(personneTagTable.id, [tag.id, otherTag.id]));
    });

    await databaseService.db.insert(demarchePiloteTable).values({
      demarcheId: demarche.id,
      tagId: tag.id,
      createdBy: adminUserId,
    });
    await databaseService.db.insert(planPiloteTable).values([
      { planId: plan1.id, tagId: tag.id, createdBy: adminUserId },
      { planId: plan1.id, tagId: otherTag.id, createdBy: adminUserId },
      { planId: plan2.id, tagId: tag.id, createdBy: adminUserId },
      { planId: plan2.id, userId: adminUserId, createdBy: adminUserId },
    ]);
    await databaseService.db.insert(planReferentTable).values({
      planId: plan1.id,
      tagId: tag.id,
      createdBy: adminUserId,
    });

    await caller.collectivites.tags.personnes.convertToUser({
      collectiviteId: collectivite.id,
      userId: adminUserId,
      tagIds: [tag.id, otherTag.id],
    });

    const demarchePilotes = await databaseService.db
      .select({
        userId: demarchePiloteTable.userId,
        tagId: demarchePiloteTable.tagId,
      })
      .from(demarchePiloteTable)
      .where(eq(demarchePiloteTable.demarcheId, demarche.id));
    expect(demarchePilotes).toEqual([{ userId: adminUserId, tagId: null }]);

    const planPilotes = await databaseService.db
      .select({
        planId: planPiloteTable.planId,
        userId: planPiloteTable.userId,
        tagId: planPiloteTable.tagId,
      })
      .from(planPiloteTable)
      .where(inArray(planPiloteTable.planId, [plan1.id, plan2.id]));
    expect(planPilotes).toHaveLength(2);
    expect(planPilotes).toEqual(
      expect.arrayContaining([
        { planId: plan1.id, userId: adminUserId, tagId: null },
        { planId: plan2.id, userId: adminUserId, tagId: null },
      ])
    );

    const planReferents = await databaseService.db
      .select({
        userId: planReferentTable.userId,
        tagId: planReferentTable.tagId,
      })
      .from(planReferentTable)
      .where(eq(planReferentTable.planId, plan1.id));
    expect(planReferents).toEqual([{ userId: adminUserId, tagId: null }]);
  });

  test('Toutes les tables qui référencent personne_tag sont transférées', async () => {
    const referencingTables = await databaseService.db.execute<{
      table_name: string;
    }>(sql`
      select conrelid::regclass::text as table_name
      from pg_constraint
      where contype = 'f' and confrelid = 'public.personne_tag'::regclass
    `);

    expect(referencingTables.rows.map((row) => row.table_name).sort()).toEqual(
      transferredTables.map(({ table }) => getTableName(table)).sort()
    );
  });
});
