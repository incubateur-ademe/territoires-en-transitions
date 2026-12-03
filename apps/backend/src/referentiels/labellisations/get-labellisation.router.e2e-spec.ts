import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { Collectivite } from '@tet/domain/collectivites';
import { EtoileEnum, ReferentielIdEnum } from '@tet/domain/referentiels';
import { CollectiviteRole } from '@tet/domain/users';
import { eq } from 'drizzle-orm';
import { auditTable } from './audit.table';
import { GetLabellisationService } from './get-labellisation.service';
import { labellisationDemandeTable } from './labellisation-demande.table';
import { seedLabellisationObtenue } from './labellisations.test-fixture';
import { cleanupReferentielActionStatutsAndLabellisations } from '../update-action-statut/referentiel-action-statut.test-fixture';

describe('getParcours : étoile visée', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let collectivite: Collectivite;
  let adminUser: AuthenticatedUser;

  beforeAll(async () => {
    app = await getTestApp();
    router = await app.get(TrpcRouter);
    db = await getTestDatabase(app);

    const testCollectiviteAndUser = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    collectivite = testCollectiviteAndUser.collectivite;
    adminUser = getAuthUserFromUserCredentials(testCollectiviteAndUser.user);

    await seedLabellisationObtenue({
      databaseService: db,
      collectiviteId: collectivite.id,
      referentielId: ReferentielIdEnum.ECI,
      etoiles: EtoileEnum.TROISIEME_ETOILE,
    });

    return async () => {
      await app.close();
    };
  });

  test('sans étoile visée, une collectivité labellisée 3 étoiles est évaluée sur les critères de la 4e : la mesure réglementaire eci_2.1.0 doit être Faite', async () => {
    const caller = router.createCaller({ user: adminUser });

    const parcours = await caller.referentiels.labellisations.getParcours({
      collectiviteId: collectivite.id,
      referentielId: ReferentielIdEnum.ECI,
    });

    expect({
      etoiles: parcours.etoiles,
      scoreARealiser: parcours.critereScore.scoreARealiser,
      critereReglementaire: parcours.criteresAction.find(
        (critere) => critere.actionId === 'eci_2.1.0'
      ),
    }).toMatchObject({
      etoiles: EtoileEnum.QUATRIEME_ETOILE,
      scoreARealiser: 0.65,
      critereReglementaire: {
        etoile: EtoileEnum.QUATRIEME_ETOILE,
        minRealisePercentage: 100,
        minProgrammePercentage: null,
        reponseAttendue: { kind: 'statut-fait' },
      },
    });
  });

  test('en visant la 3e étoile, la même collectivité est évaluée sur les critères de la 3e : eci_2.1.0 accepte le statut Programmé', async () => {
    const caller = router.createCaller({ user: adminUser });

    const parcours = await caller.referentiels.labellisations.getParcours({
      collectiviteId: collectivite.id,
      referentielId: ReferentielIdEnum.ECI,
      etoileVisee: EtoileEnum.TROISIEME_ETOILE,
    });

    expect({
      etoiles: parcours.etoiles,
      scoreARealiser: parcours.critereScore.scoreARealiser,
      critereReglementaire: parcours.criteresAction.find(
        (critere) => critere.actionId === 'eci_2.1.0'
      ),
    }).toMatchObject({
      etoiles: EtoileEnum.TROISIEME_ETOILE,
      scoreARealiser: 0.5,
      critereReglementaire: {
        etoile: EtoileEnum.PREMIERE_ETOILE,
        minRealisePercentage: 100,
        minProgrammePercentage: 100,
        reponseAttendue: { kind: 'statut-fait-ou-programme' },
      },
    });
  });

  test.each([false, true])(
    'les accès concurrents partagent un audit et une demande (audit déjà présent : %s)',
    async (auditExistant) => {
      const fixture = await addTestCollectiviteAndUser(db);
      const collectiviteId = fixture.collectivite.id;
      try {
        if (auditExistant) {
          await db.db.insert(auditTable).values({
            collectiviteId,
            referentielId: 'cae',
          });
        }

        const service = app.get(GetLabellisationService);
        const parcours = await Promise.allSettled(
          Array.from({ length: 4 }, () =>
            service.getOrCreateCurrentAuditAndDemande(collectiviteId, 'cae')
          )
        );

        const audits = await db.db
          .select()
          .from(auditTable)
          .where(eq(auditTable.collectiviteId, collectiviteId));
        const demandes = await db.db
          .select()
          .from(labellisationDemandeTable)
          .where(eq(labellisationDemandeTable.collectiviteId, collectiviteId));
        expect(audits).toHaveLength(1);
        expect(demandes).toHaveLength(1);
        for (const result of parcours) {
          expect(result.status).toBe('fulfilled');
          if (result.status === 'fulfilled') {
            expect(result.value.audit.id).toBe(audits[0].id);
            expect(result.value.demande.id).toBe(demandes[0].id);
            expect(result.value.audit.demandeId).toBe(demandes[0].id);
          }
        }
      } finally {
        await cleanupReferentielActionStatutsAndLabellisations(
          db,
          collectiviteId
        );
        await fixture.cleanup();
      }
    }
  );
});
