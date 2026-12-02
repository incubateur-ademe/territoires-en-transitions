import { addTestCollectiviteAndUsers } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getDisposableTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { OrigineSecteursEnum } from '@tet/domain/plans';
import { CollectiviteRole } from '@tet/domain/users';
import { eq } from 'drizzle-orm';
import { createFiche } from '../fiches.test-fixture';
import { ficheActionSecteurAttributionTable } from './fiche-action-secteur-attribution.table';
import {
  FicheSecteursAttributionRepository,
  IMPORT_IA_METHODE,
} from './fiche-secteurs-attribution.repository';

describe('FicheSecteursAttributionRepository.setFromImportIaIfUnset', () => {
  let db: DatabaseService;
  let repository: FicheSecteursAttributionRepository;
  let userId: string;
  let createFicheForTest: () => Promise<number>;

  beforeAll(async () => {
    const app = await getDisposableTestApp({});
    const router = await getTestRouter(app);
    db = await getTestDatabase(app);
    repository = app.get(FicheSecteursAttributionRepository);
    const { collectivite, users } = await addTestCollectiviteAndUsers(db, {
      users: [{ role: CollectiviteRole.EDITION }],
    });
    const user = getAuthUserFromUserCredentials(users[0]);
    userId = user.id;
    createFicheForTest = () =>
      createFiche({
        caller: router.createCaller({ user }),
        ficheInput: {
          titre: 'Fiche secteurs',
          collectiviteId: collectivite.id,
        },
      });
    return async () => {
      await app.close();
    };
  });

  const input = (ficheId: number) => ({
    ficheId,
    secteurs: ['transport_routier' as const],
    justification: 'Mobilité',
    modifiedBy: userId,
  });

  const getAttribution = async (ficheId: number) => {
    const [row] = await db.db
      .select()
      .from(ficheActionSecteurAttributionTable)
      .where(eq(ficheActionSecteurAttributionTable.ficheId, ficheId));
    return row;
  };

  const seed = (ficheId: number, origine: string) =>
    db.db.insert(ficheActionSecteurAttributionTable).values({
      ficheId,
      secteurs:
        origine === OrigineSecteursEnum.INDISPONIBLE ? [] : ['agriculture'],
      origine: origine as 'manuelle',
      modifiedBy: userId,
    });

  test('écrit sur une fiche sans attribution', async () => {
    const ficheId = await createFicheForTest();

    expect(await repository.setFromImportIaIfUnset(input(ficheId))).toBe(true);

    expect(await getAttribution(ficheId)).toMatchObject({
      secteurs: ['transport_routier'],
      origine: OrigineSecteursEnum.IMPORT_IA,
      methode: IMPORT_IA_METHODE,
      justification: 'Mobilité',
      modifiedBy: userId,
    });
  });

  test('remplace une attribution indisponible', async () => {
    const ficheId = await createFicheForTest();
    await seed(ficheId, OrigineSecteursEnum.INDISPONIBLE);

    expect(await repository.setFromImportIaIfUnset(input(ficheId))).toBe(true);

    expect(await getAttribution(ficheId)).toMatchObject({
      secteurs: ['transport_routier'],
      origine: OrigineSecteursEnum.IMPORT_IA,
      methode: IMPORT_IA_METHODE,
    });
  });

  test.each([OrigineSecteursEnum.MANUELLE, OrigineSecteursEnum.AUTOMATIQUE])(
    'ne touche pas une attribution %s',
    async (origine) => {
      const ficheId = await createFicheForTest();
      await seed(ficheId, origine);

      expect(await repository.setFromImportIaIfUnset(input(ficheId))).toBe(
        false
      );

      expect(await getAttribution(ficheId)).toMatchObject({
        secteurs: ['agriculture'],
        origine,
      });
    }
  );
});
