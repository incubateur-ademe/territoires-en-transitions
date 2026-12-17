import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
} from '@tet/backend/test';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import {
  DGEC_SIREN,
  PcaetAvancementStatusEnum,
  PcaetStatutPublicEnum,
} from '@tet/domain/demarches';
import { CollectiviteRole, Dcp } from '@tet/domain/users';
import { and, eq } from 'drizzle-orm';
import { pickFreeRegionCode } from '../demarches-pcaet.test-fixture';

type TestUser = Dcp & { password: string };

const sirenAleatoire = () =>
  `9${Math.random().toString().substring(2, 10).padEnd(8, '0')}`;

describe('Cartographie PCAET', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  const cleanups: (() => Promise<void>)[] = [];

  let dgecId: number;
  let drealId: number;
  let ddtId: number;
  let epciId: number;
  let epciAilleursId: number;

  type Caller = ReturnType<TrpcRouter['createCaller']>;
  let dgecEditeur: Caller;
  let dgecLecteur: Caller;
  let drealEditeur: Caller;
  let ddtEditeur: Caller;
  let epciEditeur: Caller;

  const callerFor = (user: TestUser) =>
    router.createCaller({ user: getAuthUserFromUserCredentials(user) });

  const membreDe = async (collectiviteId: number, role: CollectiviteRole) => {
    const { user, cleanup } = await addTestUser(db, { collectiviteId, role });
    cleanups.push(cleanup);
    return user;
  };

  const collectivite = async (
    args: Parameters<typeof addTestCollectivite>[1]
  ) => {
    const { collectivite, cleanup } = await addTestCollectivite(db, args);
    cleanups.push(cleanup);
    return collectivite.id;
  };

  beforeAll(async () => {
    app = await getTestApp();
    router = await app.get(TrpcRouter);
    db = await getTestDatabase(app);

    const [dgec] = await db.db
      .select({ id: collectiviteTable.id })
      .from(collectiviteTable)
      .where(
        and(
          eq(collectiviteTable.type, collectiviteTypeEnum.SERVICE_NATIONAL),
          eq(collectiviteTable.siren, DGEC_SIREN)
        )
      )
      .limit(1);
    dgecId = dgec.id;
    dgecEditeur = callerFor(await membreDe(dgecId, CollectiviteRole.EDITION));
    dgecLecteur = callerFor(await membreDe(dgecId, CollectiviteRole.LECTURE));

    const regionCode = await pickFreeRegionCode(db, collectiviteTypeEnum.DREAL);
    drealId = await collectivite({
      type: collectiviteTypeEnum.DREAL,
      nom: 'DREAL test cartographie',
      regionCode,
    });
    drealEditeur = callerFor(await membreDe(drealId, CollectiviteRole.EDITION));
    ddtId = await collectivite({
      type: collectiviteTypeEnum.DDT,
      nom: 'DDT test cartographie',
      regionCode,
      departementCode: `${regionCode}A`,
    });
    ddtEditeur = callerFor(await membreDe(ddtId, CollectiviteRole.EDITION));

    epciId = await collectivite({
      type: collectiviteTypeEnum.EPCI,
      nom: 'EPCI test cartographie',
      siren: sirenAleatoire(),
      natureInsee: 'CA',
      regionCode,
      departementCode: `${regionCode}A`,
    });
    epciEditeur = callerFor(await membreDe(epciId, CollectiviteRole.ADMIN));
    epciAilleursId = await collectivite({
      type: collectiviteTypeEnum.EPCI,
      nom: 'EPCI test cartographie ailleurs',
      siren: sirenAleatoire(),
      natureInsee: 'CC',
      regionCode: await pickFreeRegionCode(db, collectiviteTypeEnum.DREAL),
    });

    return async () => {
      for (const cleanup of cleanups.reverse()) {
        await cleanup();
      }
      await app.close();
    };
  });

  describe('accès', () => {
    it('la DGEC en édition modifie, en lecture consulte seulement', async () => {
      expect(
        await dgecEditeur.demarches.pcaet.cartographie.getAccess({
          collectiviteId: dgecId,
        })
      ).toEqual({ canRead: true, canMutate: true });
      expect(
        await dgecLecteur.demarches.pcaet.cartographie.getAccess({
          collectiviteId: dgecId,
        })
      ).toEqual({ canRead: true, canMutate: false });
    });

    it('une DREAL en édition modifie', async () => {
      expect(
        await drealEditeur.demarches.pcaet.cartographie.getAccess({
          collectiviteId: drealId,
        })
      ).toEqual({ canRead: true, canMutate: true });
    });

    it('une DDT et une collectivité n’ont aucun accès', async () => {
      expect(
        await ddtEditeur.demarches.pcaet.cartographie.getAccess({
          collectiviteId: ddtId,
        })
      ).toEqual({ canRead: false, canMutate: false });
      await expect(
        epciEditeur.demarches.pcaet.cartographie.listLignes({
          collectiviteId: epciId,
        })
      ).rejects.toThrow();
    });
  });

  describe('lignes', () => {
    it('la DGEC voit toute la France, la DREAL sa seule région', async () => {
      const dgec = await dgecEditeur.demarches.pcaet.cartographie.listLignes({
        collectiviteId: dgecId,
      });
      const idsDgec = dgec.lignes.map(({ collectiviteId }) => collectiviteId);
      expect(idsDgec).toContain(epciId);
      expect(idsDgec).toContain(epciAilleursId);

      const dreal = await drealEditeur.demarches.pcaet.cartographie.listLignes({
        collectiviteId: drealId,
      });
      const idsDreal = dreal.lignes.map(({ collectiviteId }) => collectiviteId);
      expect(idsDreal).toContain(epciId);
      expect(idsDreal).not.toContain(epciAilleursId);
    });
  });

  describe('écriture', () => {
    it('refuse un statut sans sa date obligatoire', async () => {
      await expect(
        dgecEditeur.demarches.pcaet.cartographie.upsertAvancement({
          collectiviteId: dgecId,
          collectiviteCibleId: epciId,
          status: PcaetAvancementStatusEnum.ADOPTE,
          date: null,
        })
      ).rejects.toThrow('date');
    });

    it('refuse la lecture seule et le hors périmètre', async () => {
      await expect(
        dgecLecteur.demarches.pcaet.cartographie.upsertAvancement({
          collectiviteId: dgecId,
          collectiviteCibleId: epciId,
          status: PcaetAvancementStatusEnum.EN_ELABORATION,
          date: null,
        })
      ).rejects.toThrow();
      await expect(
        drealEditeur.demarches.pcaet.cartographie.upsertAvancement({
          collectiviteId: drealId,
          collectiviteCibleId: epciAilleursId,
          status: PcaetAvancementStatusEnum.EN_ELABORATION,
          date: null,
        })
      ).rejects.toThrow('périmètre');
    });

    it('enregistre, publie, journalise puis efface', async () => {
      await drealEditeur.demarches.pcaet.cartographie.upsertAvancement({
        collectiviteId: drealId,
        collectiviteCibleId: epciId,
        status: PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS,
        date: '2026-06-02',
      });

      const { lignes } =
        await dgecEditeur.demarches.pcaet.cartographie.listLignes({
          collectiviteId: dgecId,
        });
      const ligne = lignes.find(
        ({ collectiviteId }) => collectiviteId === epciId
      );
      expect(ligne?.avancement).toEqual({
        status: PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS,
        transmittedAt: '2026-06-02',
        adoptedAt: null,
      });
      expect(ligne?.plateforme.statut).toBe(
        PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE
      );
      expect(ligne?.publie).toMatchObject({
        statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
        etapeDemarche: 'transmis_pour_avis',
        dateTransmission: '2026-06-02',
      });
      expect(ligne?.modifiePar).toBeTruthy();

      await dgecEditeur.demarches.pcaet.cartographie.deleteAvancement({
        collectiviteId: dgecId,
        collectiviteCibleId: epciId,
      });

      const historique =
        await drealEditeur.demarches.pcaet.cartographie.listHistorique({
          collectiviteId: drealId,
          collectiviteCibleId: epciId,
        });
      expect(historique.map(({ status }) => status)).toEqual([
        null,
        PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS,
      ]);

      await expect(
        dgecEditeur.demarches.pcaet.cartographie.deleteAvancement({
          collectiviteId: dgecId,
          collectiviteCibleId: epciId,
        })
      ).rejects.toThrow();
    });
  });
});
