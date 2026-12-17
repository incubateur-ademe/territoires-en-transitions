import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import {
  OrigineSecteursEnum,
  SANS_SECTEUR_REGLEMENTAIRE_LABEL,
  SecteurReglementaire,
} from '@tet/domain/plans';
import { CollectiviteRole } from '@tet/domain/users';
import { ficheActionSecteurAttributionTable } from '../fiche-secteurs/fiche-action-secteur-attribution.table';

describe('Secteurs réglementaires : filtre et répartition des fiches', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let admin: AuthenticatedUser;
  let visiteur: AuthenticatedUser;
  let collectiviteId: number;
  const fiches: Record<string, number> = {};

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    const db = await getTestDatabase(app);

    const { collectivite, user } = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    collectiviteId = collectivite.id;
    admin = getAuthUserFromUserCredentials(user);

    const { user: visiteurUser } = await addTestUser(db, {
      collectiviteId: null,
      role: CollectiviteRole.LECTURE,
    });
    visiteur = getAuthUserFromUserCredentials(visiteurUser);

    const caller = router.createCaller({ user: admin });
    const createFiche = async (
      titre: string,
      secteurs: SecteurReglementaire[] | null,
      restreint = false
    ) => {
      const { id } = await caller.plans.fiches.create({
        fiche: { titre, collectiviteId, restreint },
      });
      if (secteurs) {
        await db.db.insert(ficheActionSecteurAttributionTable).values({
          ficheId: id,
          secteurs,
          origine: OrigineSecteursEnum.MANUELLE,
        });
      }
      return id;
    };

    fiches.agricultureEtEau = await createFiche('A', ['agriculture', 'eau']);
    fiches.residentiel = await createFiche('B', ['residentiel']);
    fiches.sansSecteur = await createFiche('C', null);
    fiches.agriculturePrivee = await createFiche('D', ['agriculture'], true);

    return async () => {
      await app.close();
    };
  });

  const listFicheIds = async (user: AuthenticatedUser) => {
    const { data } = await router
      .createCaller({ user })
      .plans.fiches.listFiches({
        collectiviteId,
        filters: { secteursReglementaires: ['agriculture', 'tertiaire'] },
      });
    return data.map((fiche) => fiche.id).sort();
  };

  const countBySecteur = (user: AuthenticatedUser) =>
    router.createCaller({ user }).plans.fiches.countBy({
      collectiviteId,
      countByProperty: 'secteursReglementaires',
      filter: {},
    });

  it('filtre les fiches ayant au moins un des secteurs choisis', async () => {
    expect(await listFicheIds(admin)).toEqual(
      [fiches.agricultureEtEau, fiches.agriculturePrivee].sort()
    );
  });

  it('répartit les fiches par secteur avec les libellés et une part sans secteur', async () => {
    const { countByResult } = await countBySecteur(admin);

    expect(countByResult.agriculture).toMatchObject({
      label: 'Agriculture',
      count: 2,
    });
    expect(countByResult.eau).toMatchObject({ label: 'Eau', count: 1 });
    expect(countByResult.residentiel).toMatchObject({
      label: 'Résidentiel',
      count: 1,
    });
    expect(countByResult.tertiaire).toMatchObject({ count: 0 });
    expect(countByResult.null).toMatchObject({
      label: SANS_SECTEUR_REGLEMENTAIRE_LABEL,
      count: 1,
    });
  });

  it('exclut la fiche privée pour qui ne peut pas la voir', async () => {
    expect(await listFicheIds(visiteur)).toEqual([fiches.agricultureEtEau]);

    const { countByResult } = await countBySecteur(visiteur);
    expect(countByResult.agriculture).toMatchObject({ count: 1 });
  });
});
