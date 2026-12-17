import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { getTestApp, getTestDatabase } from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import type { CollectiviteNatureType } from '@tet/domain/collectivites';
import { sql } from 'drizzle-orm';
import { onTestFinished } from 'vitest';
import { buildContoursEpci } from './export-contours-epci';

describe('Export des contours des EPCI', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    app = await getTestApp();
    db = await getTestDatabase(app);

    return async () => {
      await app.close();
    };
  });

  const addEpciAvecContour = async (
    natureInsee: CollectiviteNatureType,
    geometry: unknown
  ) => {
    const siren = `8${Math.random().toString().substring(2, 10)}`;
    const { cleanup } = await addTestCollectivite(db, {
      nom: `Contour ${siren}`,
      siren,
      natureInsee,
    });
    onTestFinished(cleanup);
    await db.db.execute(sql`
      insert into stats.epci_geojson (siren, raison_sociale, nature_juridique, geojson)
      values (${siren}, 'EPCI de test', ${natureInsee}, ${JSON.stringify({
      type: 'Feature',
      properties: { nom: 'EPCI de test' },
      geometry,
    })}::jsonb)
    `);
    onTestFinished(async () => {
      await db.db.execute(
        sql`delete from stats.epci_geojson where siren = ${siren}`
      );
    });
    return siren;
  };

  test('garde la géométrie de l’EPCI, arrondie, sans ses propriétés, indexée par SIREN', async () => {
    const siren = await addEpciAvecContour('CC', {
      type: 'Polygon',
      coordinates: [
        [
          [-4.644805981, 48.410182732],
          [-4.591431921, 48.410413904],
          [-4.6, 48.32],
        ],
      ],
    });

    expect((await buildContoursEpci(db))[siren]).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [-4.6448, 48.4102],
          [-4.5914, 48.4104],
          [-4.6, 48.32],
        ],
      ],
    });
  });

  test('arrondit aussi un MultiPolygon', async () => {
    const siren = await addEpciAvecContour('CA', {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [1.123456, 2.987654],
            [1.5, 2.5],
            [1.2, 2.1],
          ],
        ],
      ],
    });

    expect((await buildContoursEpci(db))[siren]).toEqual({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [1.1235, 2.9877],
            [1.5, 2.5],
            [1.2, 2.1],
          ],
        ],
      ],
    });
  });

  test('écarte une collectivité qui ne porte pas de PCAET', async () => {
    const siren = await addEpciAvecContour('PETR', {
      type: 'Polygon',
      coordinates: [
        [
          [1, 2],
          [3, 4],
          [5, 6],
        ],
      ],
    });

    expect((await buildContoursEpci(db))[siren]).toBeUndefined();
  });

  test('chaque contour n’a que son type et ses coordonnées', async () => {
    const contours = Object.values(await buildContoursEpci(db));

    expect(contours.length).toBeGreaterThan(0);
    for (const contour of contours) {
      expect(Object.keys(contour).sort()).toEqual(['coordinates', 'type']);
    }
  });
});
