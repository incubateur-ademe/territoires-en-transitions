import { INestApplication } from '@nestjs/common';
import {
  addTestCollectivite,
  addTestCollectiviteAndUser,
} from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { getAuthUserFromUserCredentials, getTestApp } from '@tet/backend/test';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import { indicateurSourceMetadonneeTable } from '@tet/backend/indicateurs/shared/models/indicateur-source-metadonnee.table';
import { indicateurSourceTable } from '@tet/backend/indicateurs/shared/models/indicateur-source.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { IndicateurPeriodiciteEnum } from '@tet/domain/indicateurs';
import { CollectiviteRole } from '@tet/domain/users';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { indicateurValeurTable } from '../indicateur-valeur.table';

describe('Moyennes des collectivités de même type pour plusieurs indicateurs', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let databaseService: DatabaseService;

  beforeAll(async () => {
    app = await getTestApp();
    router = app.get(TrpcRouter);
    databaseService = app.get<DatabaseService>(DatabaseService);
  });

  afterAll(async () => {
    await app.close();
  });

  const addIndicateur = async (titre: string) => {
    const [indicateur] = await databaseService.db
      .insert(indicateurDefinitionTable)
      .values({
        identifiantReferentiel: `test_${randomUUID()}`,
        titre,
        unite: 'MWh',
        periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      })
      .returning();
    onTestFinished(async () => {
      await databaseService.db
        .delete(indicateurDefinitionTable)
        .where(eq(indicateurDefinitionTable.id, indicateur.id));
    });
    return indicateur;
  };

  test('donne pour chaque indicateur la moyenne de ses valeurs, dans l’ordre demandé, avec un seuil de couverture propre à chaque indicateur, et une liste vide sans valeur', async () => {
    const fixture = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: { natureInsee: 'CA' },
    });
    const sameType = await addTestCollectivite(databaseService, {
      natureInsee: 'CA',
    });
    const otherType = await addTestCollectivite(databaseService, {
      natureInsee: 'CC',
    });
    const sourceId = `moyennes-${randomUUID()}`;
    const sourceLibelle = 'Source de moyennes de test';
    await databaseService.db.insert(indicateurSourceTable).values({
      id: sourceId,
      libelle: sourceLibelle,
      ordreAffichage: 0,
    });
    const [metadata] = await databaseService.db
      .insert(indicateurSourceMetadonneeTable)
      .values({ sourceId, dateVersion: '2026-01-01' })
      .returning();
    const firstIndicateur = await addIndicateur(
      'Premier indicateur de moyennes'
    );
    const secondIndicateur = await addIndicateur(
      'Second indicateur de moyennes'
    );
    const indicateurWithoutValeur = await addIndicateur(
      'Indicateur de moyennes sans valeur'
    );
    onTestFinished(async () => {
      await databaseService.db
        .delete(indicateurValeurTable)
        .where(eq(indicateurValeurTable.metadonneeId, metadata.id));
      await databaseService.db
        .delete(indicateurSourceMetadonneeTable)
        .where(eq(indicateurSourceMetadonneeTable.id, metadata.id));
      await databaseService.db
        .delete(indicateurSourceTable)
        .where(eq(indicateurSourceTable.id, sourceId));
      await fixture.cleanup();
      await sameType.cleanup();
      await otherType.cleanup();
    });
    const toValeurs = ({
      indicateurId,
      dateValeur,
      resultats,
    }: {
      indicateurId: number;
      dateValeur: string;
      resultats: readonly [number, number | null, number];
    }) =>
      [
        fixture.collectivite.id,
        sameType.collectivite.id,
        otherType.collectivite.id,
      ].flatMap((collectiviteId, index) => {
        const resultat = resultats[index];
        return resultat === null
          ? []
          : [
              {
                collectiviteId,
                indicateurId,
                dateValeur,
                resultat,
                metadonneeId: metadata.id,
                periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
              },
            ];
      });
    await databaseService.db.insert(indicateurValeurTable).values([
      ...toValeurs({
        indicateurId: firstIndicateur.id,
        dateValeur: '2014-01-01',
        resultats: [6.78, 8, 100],
      }),
      ...toValeurs({
        indicateurId: firstIndicateur.id,
        dateValeur: '2016-01-01',
        resultats: [6.94, 8, 100],
      }),
      ...toValeurs({
        indicateurId: secondIndicateur.id,
        dateValeur: '2020-01-01',
        resultats: [4, null, 100],
      }),
    ]);

    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(fixture.user),
    });
    const moyennes = await caller.indicateurs.valeurs.averages({
      collectiviteId: fixture.collectivite.id,
      indicateurIds: [
        secondIndicateur.id,
        indicateurWithoutValeur.id,
        firstIndicateur.id,
      ],
    });

    expect(moyennes).toStrictEqual([
      {
        indicateurId: secondIndicateur.id,
        typeCollectivite: 'CA',
        valeurs: [{ dateValeur: '2020-01-01', valeur: 4, sourceLibelle }],
      },
      {
        indicateurId: indicateurWithoutValeur.id,
        typeCollectivite: 'CA',
        valeurs: [],
      },
      {
        indicateurId: firstIndicateur.id,
        typeCollectivite: 'CA',
        valeurs: [
          { dateValeur: '2014-01-01', valeur: 7.39, sourceLibelle },
          { dateValeur: '2016-01-01', valeur: 7.47, sourceLibelle },
        ],
      },
    ]);
    expect(moyennes).toStrictEqual(
      await Promise.all(
        [
          secondIndicateur.id,
          indicateurWithoutValeur.id,
          firstIndicateur.id,
        ].map((indicateurId) =>
          caller.indicateurs.valeurs.average({
            collectiviteId: fixture.collectivite.id,
            indicateurId,
          })
        )
      )
    );
  });
});
