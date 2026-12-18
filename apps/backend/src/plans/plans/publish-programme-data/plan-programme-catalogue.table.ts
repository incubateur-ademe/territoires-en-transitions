import { sql } from 'drizzle-orm';
import {
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { programmePublicationColumns } from './programme-publication.column';

export const planProgrammeCatalogueTable = pgTable(
  'plan_programme_catalogue',
  {
    ...programmePublicationColumns,
    source: text('source'),
    data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.referenceProgramme, t.version] }),
    uniqueIndex('plan_programme_catalogue_actif')
      .on(t.referenceProgramme)
      .where(sql`${t.active}`),
  ]
);
