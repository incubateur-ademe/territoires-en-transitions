// Usage (après build du backend, depuis la racine du dépôt) : node apps/backend/dist/demarches/pcaet/export-contours-epci/export-contours-epci.js
import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigurationModule } from '@tet/backend/utils/config/configuration.module';
import { DatabaseModule } from '@tet/backend/utils/database/database.module';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import {
  CONTOURS_EPCI_FICHIER,
  type VueNationaleContour,
  type VueNationaleContoursEpci,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import { sql } from 'drizzle-orm';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NATURES_PORTEUSES_PCAET } from '../list-dossiers-instruction/list-dossiers-instruction.repository';

const SCRIPT_NAME = 'export-contours-epci';
const DOSSIER_PUBLIC_SITE = join('apps', 'site', 'public');
const PRECISION_CONTOUR = 10_000;

const logger = new Logger(SCRIPT_NAME);

@Module({
  imports: [ConfigurationModule, DatabaseModule],
})
export class ExportContoursEpciModule {}

type GeometrieRow = {
  code: string;
  geometrie: { type: string; coordinates: unknown } | null;
};

const arrondir = (valeur: number) =>
  Math.round(valeur * PRECISION_CONTOUR) / PRECISION_CONTOUR;

const arrondirPositions = (positions: number[][]): [number, number][] =>
  positions.map(([longitude, latitude]) => [
    arrondir(longitude),
    arrondir(latitude),
  ]);

const toContour = (
  geometrie: GeometrieRow['geometrie']
): VueNationaleContour | null => {
  if (geometrie?.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: (geometrie.coordinates as number[][][]).map(
        arrondirPositions
      ),
    };
  }
  if (geometrie?.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: (geometrie.coordinates as number[][][][]).map((polygone) =>
        polygone.map(arrondirPositions)
      ),
    };
  }
  return null;
};

export const buildContoursEpci = async (
  databaseService: DatabaseService
): Promise<VueNationaleContoursEpci> => {
  const natures = sql.join(
    NATURES_PORTEUSES_PCAET.map((nature) => sql`${nature}`),
    sql`, `
  );
  const { rows } = await databaseService.db.execute<GeometrieRow>(sql`
    select eg.siren as code, eg.geojson -> 'geometry' as geometrie
    from stats.epci_geojson eg
    where eg.siren in (
      select c.siren from collectivite c where c.nature_insee in (${natures})
    )
    order by eg.siren
  `);
  return Object.fromEntries(
    rows.flatMap(({ code, geometrie }) => {
      const contour = toContour(geometrie);
      return contour ? [[code, contour] as const] : [];
    })
  );
};

async function main() {
  const dossier = join(process.cwd(), DOSSIER_PUBLIC_SITE);
  if (!existsSync(dossier)) {
    throw new Error(
      `${DOSSIER_PUBLIC_SITE} introuvable : lancer depuis la racine du dépôt`
    );
  }
  const app = await NestFactory.createApplicationContext(
    ExportContoursEpciModule
  );
  try {
    const contours = await buildContoursEpci(app.get(DatabaseService));
    const fichier = join(dossier, CONTOURS_EPCI_FICHIER);
    const contenu = JSON.stringify(contours);
    await writeFile(fichier, contenu);
    logger.log(
      `${Object.keys(contours).length} contours écrits dans ${fichier} (${
        Buffer.byteLength(contenu) / 1_000
      } ko)`
    );
  } finally {
    await app.close();
  }
}

if (process.argv[1]?.includes(SCRIPT_NAME)) {
  main().catch((error: unknown) => {
    logger.error(`Échec : ${getErrorMessage(error)}`);
    process.exitCode = 1;
  });
}
