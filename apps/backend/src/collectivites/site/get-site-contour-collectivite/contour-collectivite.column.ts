import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import type { VueNationaleContour } from '@tet/domain/demarches';
import { sql } from 'drizzle-orm';

const CODES_REGIONS_OUTRE_MER = ['01', '02', '03', '04', '06'];

const { type, regionCode, departementCode, communeCode } = collectiviteTable;

const contourDepartement = sql`(select g.geojson -> 'geometry' from stats.departement_geojson g where g.insee = ${departementCode})`;
const contourRegion = sql`(select g.geojson -> 'geometry' from stats.region_geojson g where g.insee = ${regionCode})`;
const contourCommune = sql`(select g.geojson -> 'geometry' from stats.commune_geojson g where g.insee = ${communeCode})`;
const estOutreMer = sql`${regionCode} in (${sql.join(
  CODES_REGIONS_OUTRE_MER.map((code) => sql`${code}`),
  sql`, `
)})`;

export const contourCollectivite = sql<VueNationaleContour | null>`case
  when ${type} = 'departement' then ${contourDepartement}
  when ${estOutreMer} then null
  when ${type} = 'region' then ${contourRegion}
  when ${type} = 'commune' then ${contourCommune}
end`;
