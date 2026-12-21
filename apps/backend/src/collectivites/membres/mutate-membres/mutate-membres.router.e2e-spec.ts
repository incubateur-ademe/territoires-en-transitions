import { INestApplication } from '@nestjs/common';
import { MembreFonctionEnum } from '@tet/domain/collectivites';
import { CollectiviteRole, ResourceType } from '@tet/domain/users';
import { inferProcedureInput } from '@trpc/server';
import { and, eq, sql } from 'drizzle-orm';
import { onTestFinished, vi } from 'vitest';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  restrictToApiKeyPermissions,
} from '@tet/backend/test';
import {
  addAuditeurPermission,
  createAudit,
} from '@tet/backend/referentiels/labellisations/labellisations.test-fixture';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  addTestUser,
  deleteUserCollectiviteRole,
  setUserCollectiviteRole,
} from '@tet/backend/users/users/users.test-fixture';
import { AuthenticatedUser } from '../../../users/models/auth.models';
import { DatabaseService } from '../../../utils/database/database.service';
import { AppRouter, TrpcRouter } from '../../../utils/trpc/trpc.router';
import { utilisateurCollectiviteAccessTable } from '../../../users/authorizations/utilisateur-collectivite-access.table';
import { membreTable } from '../membre.table';
import { collectiviteTable } from '../../shared/models/collectivite.table';

type ListInput = inferProcedureInput<
  AppRouter['collectivites']['membres']['list']
>;

describe('CollectiviteMembresRouter mutate', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let collectivite1: { id: number };
  let collectivite2: { id: number };
  let collectivite3: { id: number };
  let adminUser: AuthenticatedUser;
  let editionUser: AuthenticatedUser;
  let lectureUser: AuthenticatedUser;
  let externalUser: AuthenticatedUser;
  const allCleanup: (() => Promise<void>)[] = [];

  beforeAll(async () => {
    app = await getTestApp();
    router = app.get(TrpcRouter);
    db = await getTestDatabase(app);

    const { collectivite: c1, cleanup: c1Cleanup } = await addTestCollectivite(
      db
    );
    const { collectivite: c2, cleanup: c2Cleanup } = await addTestCollectivite(
      db
    );
    const { collectivite: c3, cleanup: c3Cleanup } = await addTestCollectivite(
      db
    );
    collectivite1 = c1;
    collectivite2 = c2;
    collectivite3 = c3;

    // Admin sur collectivités 1 et 2
    const { user: admin, cleanup: adminCleanup } = await addTestUser(db, {
      collectiviteId: collectivite1.id,
      role: CollectiviteRole.ADMIN,
    });
    await setUserCollectiviteRole(db, {
      userId: admin.id,
      collectiviteId: collectivite2.id,
      role: CollectiviteRole.ADMIN,
    });
    adminUser = getAuthUserFromUserCredentials(admin);
    allCleanup.push(async () => {
      await deleteUserCollectiviteRole(db, {
        userId: admin.id,
        collectiviteId: collectivite2.id,
      });
      await adminCleanup();
    });

    // Edition sur collectivités 1 et 2
    const { user: edition, cleanup: editionCleanup } = await addTestUser(db, {
      collectiviteId: collectivite1.id,
      role: CollectiviteRole.EDITION,
    });
    await setUserCollectiviteRole(db, {
      userId: edition.id,
      collectiviteId: collectivite2.id,
      role: CollectiviteRole.EDITION,
    });
    await db.db.insert(membreTable).values({
      userId: edition.id,
      collectiviteId: collectivite1.id,
      fonction: 'politique',
      detailsFonction: 'Politique YILI de cette collectivité',
      champIntervention: ['eci', 'cae'],
    });
    editionUser = getAuthUserFromUserCredentials(edition);
    allCleanup.push(async () => {
      await db.db
        .delete(membreTable)
        .where(
          and(
            eq(membreTable.userId, edition.id),
            eq(membreTable.collectiviteId, collectivite1.id)
          )
        );
      await deleteUserCollectiviteRole(db, {
        userId: edition.id,
        collectiviteId: collectivite2.id,
      });
      await editionCleanup();
    });

    // Lecture sur collectivité 1
    const { user: lecture, cleanup: lectureCleanup } = await addTestUser(db, {
      collectiviteId: collectivite1.id,
      role: CollectiviteRole.LECTURE,
    });
    lectureUser = getAuthUserFromUserCredentials(lecture);
    allCleanup.push(lectureCleanup);

    // Admin uniquement sur collectivité 3 (sans accès à 1 et 2)
    const { user: external, cleanup: externalCleanup } = await addTestUser(db, {
      collectiviteId: collectivite3.id,
      role: CollectiviteRole.ADMIN,
    });
    externalUser = getAuthUserFromUserCredentials(external);
    allCleanup.push(externalCleanup);

    // Nettoyer les collectivités en dernier (après les users/droits)
    allCleanup.push(c1Cleanup, c2Cleanup, c3Cleanup);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('join (rejoindre une collectivité)', () => {
    test('premier membre actif reçoit le rôle admin', async () => {
      const { collectivite, cleanup: collCleanup } = await addTestCollectivite(
        db
      );
      const { user: joiner, cleanup: userCleanup } = await addTestUser(db, {
        collectiviteId: null,
      });
      const caller = router.createCaller({
        user: getAuthUserFromUserCredentials(joiner),
      });

      await caller.collectivites.membres.join({
        collectiviteId: collectivite.id,
        fonction: MembreFonctionEnum.TECHNIQUE,
        detailsFonction: 'Chef de projet',
        champIntervention: ['cae'],
        estReferent: false,
      });

      const [access] = await db.db
        .select()
        .from(utilisateurCollectiviteAccessTable)
        .where(
          and(
            eq(utilisateurCollectiviteAccessTable.userId, joiner.id),
            eq(
              utilisateurCollectiviteAccessTable.collectiviteId,
              collectivite.id
            )
          )
        )
        .limit(1);
      expect(access?.role).toBe(CollectiviteRole.ADMIN);
      expect(access?.isActive).toBe(true);

      await userCleanup();
      await collCleanup();
    });

    test('un seul premier membre devient admin lors de deux rattachements concurrents', async () => {
      const { collectivite, cleanup } = await addTestCollectivite(db);
      onTestFinished(async () => {
        await db.db
          .delete(membreTable)
          .where(eq(membreTable.collectiviteId, collectivite.id));
        await db.db
          .delete(utilisateurCollectiviteAccessTable)
          .where(
            eq(
              utilisateurCollectiviteAccessTable.collectiviteId,
              collectivite.id
            )
          );
        await cleanup();
      });
      const users = [adminUser, editionUser];
      let attempts: Promise<PromiseSettledResult<unknown>[]> = Promise.resolve(
        []
      );

      try {
        await db.db.transaction(async (tx) => {
          await tx
            .select({ id: collectiviteTable.id })
            .from(collectiviteTable)
            .where(eq(collectiviteTable.id, collectivite.id))
            .for('update');
          const { rows } = await tx.execute<{ pid: number }>(
            sql`SELECT pg_backend_pid() AS pid`
          );

          attempts = Promise.allSettled(
            users.map((user) =>
              router.createCaller({ user }).collectivites.membres.join({
                collectiviteId: collectivite.id,
                fonction: MembreFonctionEnum.TECHNIQUE,
              })
            )
          );

          // Attend les deux requêtes dans la file du verrou avant de le libérer.
          // Sans le verrou de join, elles attendent la clé étrangère après avoir
          // toutes deux lu zéro membre actif, ce que les assertions détectent.
          await vi.waitFor(
            async () => {
              const { rows: blocked } = await db.db.execute<{
                count: number;
              }>(sql`
              WITH RECURSIVE waiting AS (
                SELECT pid FROM pg_stat_activity
                WHERE ${rows[0].pid} = ANY(pg_blocking_pids(pid))
                UNION
                SELECT activity.pid FROM pg_stat_activity activity
                JOIN waiting ON waiting.pid = ANY(pg_blocking_pids(activity.pid))
              )
              SELECT count(*)::integer AS count FROM waiting
            `);
              expect(blocked[0].count).toBe(2);
            },
            { timeout: 5000, interval: 20 }
          );
        });
      } finally {
        // La transaction libère le verrou même si l'attente échoue.
        await attempts;
      }

      const outcomes = await attempts;
      expect(
        outcomes.filter((outcome) => outcome.status === 'fulfilled')
      ).toHaveLength(1);
      expect(
        outcomes.filter((outcome) => outcome.status === 'rejected')
      ).toMatchObject([
        {
          reason: {
            code: 'CONFLICT',
            message: expect.stringContaining('inviter'),
          },
        },
      ]);
      const winner =
        users[outcomes.findIndex((outcome) => outcome.status === 'fulfilled')];

      const accesses = await db.db
        .select({
          userId: utilisateurCollectiviteAccessTable.userId,
          role: utilisateurCollectiviteAccessTable.role,
          isActive: utilisateurCollectiviteAccessTable.isActive,
        })
        .from(utilisateurCollectiviteAccessTable)
        .where(
          eq(utilisateurCollectiviteAccessTable.collectiviteId, collectivite.id)
        );
      expect(accesses).toEqual([
        { userId: winner.id, role: CollectiviteRole.ADMIN, isActive: true },
      ]);
      const membres = await db.db
        .select({ userId: membreTable.userId, fonction: membreTable.fonction })
        .from(membreTable)
        .where(eq(membreTable.collectiviteId, collectivite.id));
      expect(membres).toEqual([
        { userId: winner.id, fonction: MembreFonctionEnum.TECHNIQUE },
      ]);
    });

    test('refuse une collectivité de service déconcentré, même sans membre', async () => {
      const { collectivite: dreal, cleanup: drealCleanup } =
        await addTestCollectivite(db, {
          type: 'dreal',
          // Espace disjoint : codes réels à deux chiffres, `pickFreeRegionCode`
          // à deux lettres, les specs à une lettre puis un chiffre.
          regionCode: 'M1',
          nom: 'DREAL test join',
        });
      const { user: joiner, cleanup: userCleanup } = await addTestUser(db, {
        collectiviteId: null,
      });
      const caller = router.createCaller({
        user: getAuthUserFromUserCredentials(joiner),
      });

      await expect(
        caller.collectivites.membres.join({
          collectiviteId: dreal.id,
          fonction: MembreFonctionEnum.TECHNIQUE,
          detailsFonction: '',
          champIntervention: [],
          estReferent: false,
        })
      ).rejects.toThrow(/correspondants désignés/);

      const [access] = await db.db
        .select()
        .from(utilisateurCollectiviteAccessTable)
        .where(
          and(
            eq(utilisateurCollectiviteAccessTable.userId, joiner.id),
            eq(utilisateurCollectiviteAccessTable.collectiviteId, dreal.id)
          )
        )
        .limit(1);
      expect(access).toBeUndefined();

      await userCleanup();
      await drealCleanup();
    });

    test('refuse si la collectivité a déjà au moins un membre actif', async () => {
      const { user: joiner, cleanup: userCleanup } = await addTestUser(db, {
        collectiviteId: null,
      });
      const caller = router.createCaller({
        user: getAuthUserFromUserCredentials(joiner),
      });

      await expect(
        caller.collectivites.membres.join({
          collectiviteId: collectivite3.id,
          fonction: MembreFonctionEnum.POLITIQUE,
          detailsFonction: '',
          champIntervention: [],
          estReferent: false,
        })
      ).rejects.toThrow(/inviter/);

      await userCleanup();
    });

    test('refuse si déjà membre actif de la collectivité', async () => {
      const caller = router.createCaller({ user: adminUser });
      await expect(
        caller.collectivites.membres.join({
          collectiviteId: collectivite1.id,
          fonction: MembreFonctionEnum.TECHNIQUE,
        })
      ).rejects.toThrow(/déjà rattaché/);
    });

    test("refuse si la collectivité n'existe pas", async () => {
      const { user: joiner, cleanup: userCleanup } = await addTestUser(db, {
        collectiviteId: null,
      });
      const caller = router.createCaller({
        user: getAuthUserFromUserCredentials(joiner),
      });
      await expect(
        caller.collectivites.membres.join({
          collectiviteId: 2_147_483_647,
          fonction: MembreFonctionEnum.TECHNIQUE,
        })
      ).rejects.toThrow(/n'existe pas/);
      await userCleanup();
    });
  });

  test('admin peut mettre à jour un autre membre (fonction, detailsFonction, champIntervention)', async () => {
    const caller = router.createCaller({ user: adminUser });

    const input: ListInput = {
      collectiviteId: collectivite1.id,
    };

    // vérifie l'état avant de modifier
    const result = await caller.collectivites.membres.list(input);
    const editionMember = result.membres.find(
      (r) => r.userId === editionUser.id
    );
    assert(editionMember);
    expect(editionMember).toMatchObject({
      role: CollectiviteRole.EDITION,
      fonction: 'politique',
      detailsFonction: 'Politique YILI de cette collectivité',
      champIntervention: ['eci', 'cae'],
    });

    // met à jour la fonction et l'intitulé de poste
    await caller.collectivites.membres.update([
      {
        collectiviteId: collectivite1.id,
        userId: editionUser.id,
        fonction: MembreFonctionEnum.CONSEILLER,
        detailsFonction: 'Yili le conseiller',
      },
    ]);

    // vérifie le résultat
    const result3 = await caller.collectivites.membres.list(input);
    const editionMemberModified = result3.membres.find(
      (r) => r.userId === editionUser.id
    );
    expect(editionMemberModified).toMatchObject({
      role: CollectiviteRole.EDITION,
      fonction: 'conseiller',
      detailsFonction: 'Yili le conseiller',
      champIntervention: ['eci', 'cae'],
    });
  });

  test("admin peut mettre à jour le rôle (niveau_acces) d'un membre", async () => {
    const caller = router.createCaller({ user: adminUser });

    const input: ListInput = {
      collectiviteId: collectivite1.id,
    };

    const result = await caller.collectivites.membres.list(input);
    const editionMember = result.membres.find(
      (r) => r.userId === editionUser.id
    );
    assert(editionMember);
    expect(editionMember.role).toBe(CollectiviteRole.EDITION);

    await caller.collectivites.membres.update([
      {
        collectiviteId: collectivite1.id,
        userId: editionUser.id,
        role: CollectiviteRole.LECTURE,
      },
    ]);

    const resultAfter = await caller.collectivites.membres.list(input);
    const editionMemberAfterRoleChange = resultAfter.membres.find(
      (r) => r.userId === editionUser.id
    );
    expect(editionMemberAfterRoleChange?.role).toBe(CollectiviteRole.LECTURE);
  });

  test('edition peut mettre à jour ses propres infos membre (soi)', async () => {
    const caller = router.createCaller({ user: editionUser });

    await caller.collectivites.membres.update([
      {
        collectiviteId: collectivite1.id,
        userId: editionUser.id,
        detailsFonction: 'Yili conseiller mise à jour',
        fonction: MembreFonctionEnum.CONSEILLER,
      },
    ]);

    const result = await caller.collectivites.membres.list({
      collectiviteId: collectivite1.id,
    });
    const editionMember = result.membres.find(
      (r) => r.userId === editionUser.id
    );
    expect(editionMember).toMatchObject({
      detailsFonction: 'Yili conseiller mise à jour',
      fonction: 'conseiller',
    });
  });

  test('edition ne peut pas modifier un autre membre (matrice: soi)', async () => {
    const caller = router.createCaller({ user: editionUser });

    await expect(
      caller.collectivites.membres.update([
        {
          collectiviteId: collectivite1.id,
          userId: adminUser.id,
          detailsFonction: 'tentative non autorisée',
        },
      ])
    ).rejects.toThrow();
  });

  test('edition ne peut pas modifier le rôle (admin only)', async () => {
    const caller = router.createCaller({ user: editionUser });

    await expect(
      caller.collectivites.membres.update([
        {
          collectiviteId: collectivite1.id,
          userId: editionUser.id,
          role: CollectiviteRole.ADMIN,
        },
      ])
    ).rejects.toThrow();
  });

  describe('conseillers référents (TET-8000)', () => {
    // Collectivité et membres dédiés : aucun état partagé avec les autres tests
    let collectiviteId: number;
    let editeur: AuthenticatedUser;
    let lecteur: AuthenticatedUser;
    let conseillerA: string;
    let conseillerB: string;
    let nonConseiller: string;

    const addMembre = async (
      role: CollectiviteRole,
      fonction: 'conseiller' | 'politique'
    ) => {
      const { user } = await addTestUser(db, { collectiviteId, role });
      await db.db
        .insert(membreTable)
        .values({ userId: user.id, collectiviteId, fonction });
      return user;
    };

    beforeAll(async () => {
      collectiviteId = (await addTestCollectivite(db)).collectivite.id;
      editeur = getAuthUserFromUserCredentials(
        await addMembre(CollectiviteRole.EDITION, 'conseiller')
      );
      lecteur = getAuthUserFromUserCredentials(
        await addMembre(CollectiviteRole.LECTURE, 'conseiller')
      );
      conseillerA = editeur.id;
      conseillerB = lecteur.id;
      nonConseiller = (await addMembre(CollectiviteRole.LECTURE, 'politique'))
        .id;
    });

    const getReferents = async () => {
      const rows = await db.db
        .select({ userId: membreTable.userId })
        .from(membreTable)
        .where(
          and(
            eq(membreTable.collectiviteId, collectiviteId),
            eq(membreTable.estReferent, true)
          )
        );
      return rows.map((r) => r.userId).sort();
    };

    const update = (user: AuthenticatedUser, userIds: string[]) =>
      router
        .createCaller({ user })
        .collectivites.membres.updateConseillersReferents({
          collectiviteId,
          userIds,
        });

    test('edition remplace la liste, soi compris', async () => {
      await update(editeur, [conseillerA, conseillerB]);
      expect(await getReferents()).toEqual([conseillerA, conseillerB].sort());

      await update(editeur, [conseillerB]);
      expect(await getReferents()).toEqual([conseillerB]);

      await update(editeur, []);
      expect(await getReferents()).toEqual([]);
    });

    test('désigne un membre de toute fonction, même sans fiche membre', async () => {
      const { user: sansFiche } = await addTestUser(db, {
        collectiviteId,
        role: CollectiviteRole.LECTURE,
      });

      await update(editeur, [nonConseiller, sansFiche.id]);
      expect(await getReferents()).toEqual(
        [nonConseiller, sansFiche.id].sort()
      );
    });

    test('refuse un non-membre, sans écriture partielle', async () => {
      await update(editeur, [conseillerA]);

      await expect(
        update(editeur, [conseillerB, externalUser.id])
      ).rejects.toThrow();
      expect(await getReferents()).toEqual([conseillerA]);
    });

    test('lecture et utilisateur externe ne peuvent pas désigner', async () => {
      await update(editeur, [conseillerA]);

      await expect(update(lecteur, [lecteur.id])).rejects.toThrow();
      await expect(update(externalUser, [conseillerB])).rejects.toThrow();
      expect(await getReferents()).toEqual([conseillerA]);
    });

    test("auditeur d'un audit en cours ne peut pas désigner, bien qu'il ait referentiels.mutate", async () => {
      const { user } = await addTestUser(db);
      const auditeur = getAuthUserFromUserCredentials(user);
      const { audit } = await createAudit({
        databaseService: db,
        collectiviteId,
        referentielId: 'cae',
      });
      await addAuditeurPermission({
        databaseService: db,
        auditId: audit.id,
        userId: user.id,
      });

      // Garde-fou : c'est bien un auditeur actif, pas un simple externe
      const canMutateReferentiel = await app
        .get(PermissionService)
        .isAllowed(auditeur, 'referentiels.mutate', ResourceType.COLLECTIVITE, {
          collectiviteId,
        });
      expect(canMutateReferentiel.success).toBe(true);

      await update(editeur, [conseillerA]);
      await expect(update(auditeur, [conseillerB])).rejects.toThrow();
      expect(await getReferents()).toEqual([conseillerA]);
    });

    test('membres.update refuse estReferent au lieu de l’ignorer', async () => {
      await expect(
        router.createCaller({ user: editeur }).collectivites.membres.update([
          // @ts-expect-error champ retiré du schéma, envoyé par un ancien client
          { collectiviteId, userId: conseillerA, estReferent: true },
        ])
      ).rejects.toThrow();
    });

    test('userId non uuid : erreur de validation', async () => {
      await expect(update(editeur, ['abc'])).rejects.toThrow();
    });
  });

  test('lecture peut mettre à jour ses propres infos membre (soi)', async () => {
    const caller = router.createCaller({ user: lectureUser });

    await caller.collectivites.membres.update([
      {
        collectiviteId: collectivite1.id,
        userId: lectureUser.id,
        detailsFonction: 'Lecteur qui met à jour sa fiche',
        fonction: MembreFonctionEnum.CONSEILLER,
      },
    ]);

    const result = await router
      .createCaller({ user: adminUser })
      .collectivites.membres.list({ collectiviteId: collectivite1.id });
    const lectureMember = result.membres.find(
      (r) => r.userId === lectureUser.id
    );

    expect(lectureMember).toMatchObject({
      detailsFonction: 'Lecteur qui met à jour sa fiche',
      fonction: 'conseiller',
    });
  });

  test('utilisateur sans accès à la collectivité ne peut pas modifier', async () => {
    const caller = router.createCaller({ user: externalUser });

    await expect(
      caller.collectivites.membres.update([
        {
          collectiviteId: collectivite1.id,
          userId: editionUser.id,
          detailsFonction: 'tentative sans accès',
        },
      ])
    ).rejects.toThrow();
  });

  test('IDOR TET-7360 : un utilisateur ne peut pas créer un membre fantôme dans une collectivité dont il ne fait pas partie', async () => {
    // externalUser n'a accès qu'à collectivite3 — tente de s'insérer dans collectivite1
    const caller = router.createCaller({ user: externalUser });

    await expect(
      caller.collectivites.membres.update([
        {
          collectiviteId: collectivite1.id,
          userId: externalUser.id,
          detailsFonction: 'fantôme',
          fonction: MembreFonctionEnum.TECHNIQUE,
        },
      ])
    ).rejects.toThrow();

    // Vérifie qu'aucune ligne n'a été insérée dans membreTable
    const [ghostRow] = await db.db
      .select()
      .from(membreTable)
      .where(
        and(
          eq(membreTable.userId, externalUser.id),
          eq(membreTable.collectiviteId, collectivite1.id)
        )
      )
      .limit(1);

    expect(ghostRow).toBeUndefined();
  });

  describe('remove', () => {
    test('admin peut retirer un autre membre', async () => {
      const caller = router.createCaller({ user: adminUser });

      await caller.collectivites.membres.remove({
        collectiviteId: collectivite1.id,
        userId: editionUser.id,
      });

      const result = await router
        .createCaller({ user: adminUser })
        .collectivites.membres.list({ collectiviteId: collectivite1.id });
      const editionMember = result.membres.find(
        (r) => r.userId === editionUser.id
      );
      expect(editionMember).toBeUndefined();
    });

    test('edition ne peut pas retirer un autre membre', async () => {
      const caller = router.createCaller({ user: editionUser });

      await expect(
        caller.collectivites.membres.remove({
          collectiviteId: collectivite2.id,
          userId: adminUser.id,
        })
      ).rejects.toThrow();
    });

    test('edition peut se retirer lui-même', async () => {
      const caller = router.createCaller({ user: editionUser });

      await caller.collectivites.membres.remove({
        collectiviteId: collectivite2.id,
        userId: editionUser.id,
      });

      const result = await router
        .createCaller({ user: adminUser })
        .collectivites.membres.list({ collectiviteId: collectivite2.id });
      const editionMember = result.membres.find(
        (r) => r.userId === editionUser.id
      );
      expect(editionMember).toBeUndefined();
    });

    test('lecture peut se retirer lui-même', async () => {
      const caller = router.createCaller({ user: lectureUser });

      await caller.collectivites.membres.remove({
        collectiviteId: collectivite1.id,
        userId: lectureUser.id,
      });

      const result = await router
        .createCaller({ user: lectureUser })
        .collectivites.membres.list({ collectiviteId: collectivite1.id });

      const lectureMember = result.membres.find(
        (r) => r.userId === lectureUser.id
      );
      expect(lectureMember).toBeUndefined();
    });

    test('admin peut se retirer lui-même', async () => {
      const caller = router.createCaller({ user: adminUser });

      // Admin se retire de la collectivité 2 ; après cela il n'a plus accès pour vérifier
      await caller.collectivites.membres.remove({
        collectiviteId: collectivite2.id,
        userId: adminUser.id,
      });
      // L'opération a réussi si aucune exception n'a été levée
    });

    test('une clé API sans collectivites.membres.mutate ne peut pas retirer son propriétaire', async () => {
      const { user: membre, cleanup } = await addTestUser(db, {
        collectiviteId: collectivite3.id,
        role: CollectiviteRole.LECTURE,
      });
      allCleanup.push(cleanup);

      await expect(
        router
          .createCaller({
            user: restrictToApiKeyPermissions(
              getAuthUserFromUserCredentials(membre),
              ['collectivites.membres.read']
            ),
          })
          .collectivites.membres.remove({
            collectiviteId: collectivite3.id,
            userId: membre.id,
          })
      ).rejects.toThrow();

      const [acces] = await db.db
        .select()
        .from(utilisateurCollectiviteAccessTable)
        .where(
          and(
            eq(utilisateurCollectiviteAccessTable.userId, membre.id),
            eq(
              utilisateurCollectiviteAccessTable.collectiviteId,
              collectivite3.id
            )
          )
        );
      expect(acces.isActive).toBe(true);
    });

    test('une clé API sans collectivites.membres.mutate ne peut pas modifier la fiche de son propriétaire', async () => {
      const caller = router.createCaller({
        user: restrictToApiKeyPermissions(editionUser, [
          'collectivites.membres.read',
        ]),
      });

      await expect(
        caller.collectivites.membres.update([
          {
            collectiviteId: collectivite1.id,
            userId: editionUser.id,
            detailsFonction: 'via une clé restreinte',
          },
        ])
      ).rejects.toThrow();
    });

    test('une clé API sans collectivites.membres.mutate ne peut pas rejoindre une collectivité vide', async () => {
      const { collectivite, cleanup: collCleanup } = await addTestCollectivite(
        db
      );
      allCleanup.push(collCleanup);

      await expect(
        router
          .createCaller({
            user: restrictToApiKeyPermissions(externalUser, [
              'collectivites.read',
            ]),
          })
          .collectivites.membres.join({
            collectiviteId: collectivite.id,
            fonction: MembreFonctionEnum.TECHNIQUE,
            detailsFonction: 'via une clé restreinte',
            champIntervention: ['cae'],
            estReferent: false,
          })
      ).rejects.toThrow();
    });

    test('utilisateur sans accès à la collectivité ne peut pas retirer', async () => {
      const caller = router.createCaller({ user: externalUser });

      await expect(
        caller.collectivites.membres.remove({
          collectiviteId: collectivite1.id,
          userId: editionUser.id,
        })
      ).rejects.toThrow();
    });
  });
});
