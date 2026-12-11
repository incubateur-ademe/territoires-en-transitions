import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  signTestAuthToken,
} from '@tet/backend/test';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { CollectiviteRole } from '@tet/domain/users';
import { ESTIMATE_STATUSES } from '@incubateur-ademe/planet';
import { default as request } from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

describe('POST /planet/scenarios', () => {
  let app: INestApplication;
  let token: string;

  const scenarioDechets = {
    id: 'scenario_dechets',
    territory: { level: 'region', code: '84' },
    parameters: {
      modeDeTraitement: {
        fractionStockageVersIncineration: '0.3',
        fractionStockageVersValorisationMatiere: '0.1',
        fractionIncinerationVersValorisationMatiere: '0.05',
      },
      sobriete: { fractionReduction: '0.1' },
    },
  };

  const combine = (body: object) =>
    request(app.getHttpServer())
      .post('/planet/scenarios')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const httpError = ({
    statusCode,
    error,
  }: {
    statusCode: number;
    error: string;
  }) => ({
    status: statusCode,
    body: { statusCode, error, message: expect.any(String) },
  });

  beforeAll(async () => {
    app = await getTestApp();
    const db = await getTestDatabase(app);
    const { user } = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    const authUser = getAuthUserFromUserCredentials(user);
    token = signTestAuthToken(
      { ...authUser.jwtPayload, sub: authUser.id },
      app.get(ConfigurationService).get('SUPABASE_JWT_SECRET')
    );

    return async () => {
      await app.close();
    };
  });

  it('refuse une requête sans authentification', async () => {
    await request(app.getHttpServer())
      .post('/planet/scenarios')
      .send(scenarioDechets)
      .expect(401);
  });

  it('renvoie 400 quand le scénario est inconnu', async () => {
    const response = await combine({ id: 'scenario_inconnu', parameters: {} });

    expect({ status: response.status, body: response.body }).toEqual(
      httpError({ statusCode: 400, error: 'Bad Request' })
    );
  });

  it('renvoie 400 quand le territoire est absent', async () => {
    const response = await combine({
      ...scenarioDechets,
      territory: undefined,
    });

    expect({ status: response.status, body: response.body }).toEqual(
      httpError({ statusCode: 400, error: 'Bad Request' })
    );
  });

  it('renvoie 404 quand le territoire est inconnu du paquet', async () => {
    const response = await combine({
      ...scenarioDechets,
      territory: { level: 'region', code: '99' },
    });

    expect({ status: response.status, body: response.body }).toEqual(
      httpError({ statusCode: 404, error: 'Not Found' })
    );
  });

  it('renvoie 422 quand le scénario n’est pas calculé au niveau demandé', async () => {
    const response = await combine({
      id: 'scenario_marchandises',
      territory: { level: 'departement', code: '35' },
      parameters: {},
    });

    expect({ status: response.status, body: response.body }).toEqual(
      httpError({ statusCode: 422, error: 'Unprocessable Entity' })
    );
  });

  it('renvoie la réduction du scénario et le détail de chaque levier enchaîné', async () => {
    const response = await combine(scenarioDechets);

    expect({ status: response.status, body: response.body }).toEqual({
      status: 200,
      body: expect.objectContaining({
        reduction: expect.any(String),
        status: expect.stringMatching(
          new RegExp(`^(${ESTIMATE_STATUSES.join('|')})$`)
        ),
        steps: [
          expect.objectContaining({ lever: 'dechets_mode_de_traitement' }),
          expect.objectContaining({ lever: 'dechets_sobriete' }),
        ],
        appliedAssumptions: expect.any(Object),
        limits: expect.any(Array),
        datasets: expect.any(Array),
      }),
    });
  });
});
