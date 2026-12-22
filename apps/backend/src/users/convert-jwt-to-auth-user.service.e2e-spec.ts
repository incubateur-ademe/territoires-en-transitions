import { INestApplication, UnauthorizedException } from '@nestjs/common';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  signTestAuthToken,
} from '@tet/backend/test';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, onTestFinished, test } from 'vitest';
import { ConvertJwtToAuthUserService } from './convert-jwt-to-auth-user.service';

describe('ConvertJwtToAuthUserService', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let convertJwtToAuthUserService: ConvertJwtToAuthUserService;

  beforeAll(async () => {
    app = await getTestApp();
    db = await getTestDatabase(app);
    convertJwtToAuthUserService = app.get(ConvertJwtToAuthUserService);
  });

  test('refuse un jeton émis avant la suppression du compte', async () => {
    const { user, cleanup } = await addTestUser(db);
    onTestFinished(cleanup);
    const authUser = getAuthUserFromUserCredentials(user);
    const jwt = signTestAuthToken(
      { ...authUser.jwtPayload, sub: authUser.id },
      app.get(ConfigurationService).get('SUPABASE_JWT_SECRET')
    );
    await expect(
      convertJwtToAuthUserService.convertJwtToAuthUser(jwt)
    ).resolves.toMatchObject({ id: user.id });

    await db.db
      .update(dcpTable)
      .set({ deleted: true })
      .where(eq(dcpTable.id, user.id));

    await expect(
      convertJwtToAuthUserService.convertJwtToAuthUser(jwt)
    ).rejects.toThrow(UnauthorizedException);
  });
});
