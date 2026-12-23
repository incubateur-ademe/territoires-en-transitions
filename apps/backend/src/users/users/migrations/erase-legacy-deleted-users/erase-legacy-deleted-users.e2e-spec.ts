import { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { authSessionsTable } from '@tet/backend/users/models/auth-user-records.table';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { userDeletionLogTable } from '@tet/backend/users/models/user-deletion-log.table';
import {
  addTestUser,
  addUserRoleSupport,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { success } from '@tet/backend/utils/result.type';
import { Dcp } from '@tet/domain/users';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, onTestFinished, test } from 'vitest';
import {
  EraseLegacyDeletedUsersModule,
  runEraseLegacyDeletedUsers,
} from './erase-legacy-deleted-users';
import { EraseLegacyDeletedUsersRepository } from './erase-legacy-deleted-users.repository';

describe("Rattrapage des comptes supprimés avant l'effacement", () => {
  let app: INestApplicationContext;
  let db: DatabaseService;
  let supportAgent: Dcp;
  const testUserIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [EraseLegacyDeletedUsersModule],
    })
      .overrideProvider(EraseLegacyDeletedUsersRepository)
      .useFactory({
        factory: (databaseService: DatabaseService) => {
          const repository = new EraseLegacyDeletedUsersRepository(
            databaseService
          );
          return {
            listDeletedUsers: async () => {
              const deletedUsersResult = await repository.listDeletedUsers();
              if (!deletedUsersResult.success) {
                return deletedUsersResult;
              }
              return success(
                deletedUsersResult.data.filter(({ userId }) =>
                  testUserIds.includes(userId)
                )
              );
            },
          };
        },
        inject: [DatabaseService],
      })
      .compile();
    app = await moduleRef.init();
    db = app.get(DatabaseService);

    const support = await addTestUser(db);
    supportAgent = support.user;
    await addUserRoleSupport({ databaseService: db, userId: supportAgent.id });

    return async () => {
      await support.cleanup();
      await app.close();
    };
  });

  async function addLegacyDeletedUser(): Promise<Dcp> {
    const { user, cleanup } = await addTestUser(db);
    testUserIds.push(user.id);
    onTestFinished(async () => {
      await db.db
        .delete(userDeletionLogTable)
        .where(eq(userDeletionLogTable.userId, user.id));
      await cleanup();
    });
    await db.db
      .update(authUsersTable)
      .set({ phone: '0600000000' })
      .where(eq(authUsersTable.id, user.id));
    await db.db
      .update(dcpTable)
      .set({ deleted: true, telephone: '0600000000' })
      .where(eq(dcpTable.id, user.id));
    await db.db
      .insert(authSessionsTable)
      .values({ id: randomUUID(), userId: user.id });
    return user;
  }

  async function readPersonalData(userId: string) {
    const [authUser] = await db.db
      .select({ email: authUsersTable.email, phone: authUsersTable.phone })
      .from(authUsersTable)
      .where(eq(authUsersTable.id, userId));
    const [dcp] = await db.db
      .select({
        email: dcpTable.email,
        prenom: dcpTable.prenom,
        nom: dcpTable.nom,
        telephone: dcpTable.telephone,
      })
      .from(dcpTable)
      .where(eq(dcpTable.id, userId));
    const sessions = await db.db.$count(
      authSessionsTable,
      eq(authSessionsTable.userId, userId)
    );
    return { authUser, dcp, sessions };
  }

  async function readDeletionLog(userId: string) {
    return db.db
      .select({
        origin: userDeletionLogTable.origin,
        requestedBy: userDeletionLogTable.requestedBy,
      })
      .from(userDeletionLogTable)
      .where(eq(userDeletionLogTable.userId, userId));
  }

  test("efface un compte supprimé à l'ancienne au nom du support, puis ne fait plus rien au second passage", async () => {
    const user = await addLegacyDeletedUser();
    const { user: activeUser, cleanup: cleanupActiveUser } = await addTestUser(
      db
    );
    onTestFinished(cleanupActiveUser);
    testUserIds.push(activeUser.id);
    const activeUserPersonalDataBefore = await readPersonalData(activeUser.id);

    const firstRun = await runEraseLegacyDeletedUsers(app, {
      confirm: true,
      requestedBy: supportAgent.id,
    });
    expect(firstRun).toEqual({
      success: true,
      data: { toEraseUserIds: [user.id], failedUserIds: [] },
    });

    const anonymizedEmail = `supprime-${user.id}@supprime.invalid`;
    expect(await readPersonalData(user.id)).toEqual({
      authUser: { email: anonymizedEmail, phone: null },
      dcp: {
        email: anonymizedEmail,
        prenom: 'Compte',
        nom: 'supprimé',
        telephone: null,
      },
      sessions: 0,
    });
    expect(await readDeletionLog(user.id)).toEqual([
      { origin: 'support', requestedBy: supportAgent.id },
    ]);
    expect(await readPersonalData(activeUser.id)).toEqual(
      activeUserPersonalDataBefore
    );

    const secondRun = await runEraseLegacyDeletedUsers(app, {
      confirm: true,
      requestedBy: supportAgent.id,
    });
    expect(secondRun).toEqual({
      success: true,
      data: { toEraseUserIds: [], failedUserIds: [] },
    });
    expect(await readDeletionLog(user.id)).toHaveLength(1);
  });

  test("liste les comptes à effacer sans rien écrire tant que l'écriture n'est pas confirmée", async () => {
    const user = await addLegacyDeletedUser();
    const personalDataBefore = await readPersonalData(user.id);

    const result = await runEraseLegacyDeletedUsers(app, {
      confirm: false,
      requestedBy: supportAgent.id,
    });

    expect(result).toEqual({
      success: true,
      data: { toEraseUserIds: [user.id], failedUserIds: [] },
    });
    expect(await readPersonalData(user.id)).toEqual(personalDataBefore);
    expect(await readDeletionLog(user.id)).toEqual([]);
  });

  test("refuse un demandeur qui n'est pas du support", async () => {
    const user = await addLegacyDeletedUser();
    const { user: notSupport, cleanup } = await addTestUser(db);
    onTestFinished(cleanup);
    const personalDataBefore = await readPersonalData(user.id);

    const result = await runEraseLegacyDeletedUsers(app, {
      confirm: true,
      requestedBy: notSupport.id,
    });

    expect(result).toEqual({
      success: false,
      error: 'REQUESTED_BY_NOT_SUPPORT',
    });
    expect(await readPersonalData(user.id)).toEqual(personalDataBefore);
  });
});
