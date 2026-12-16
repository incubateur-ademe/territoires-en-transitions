import { sql } from 'drizzle-orm';
import {
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { programmePublicationColumns } from './programme-publication.column';

export const planProgrammeListeLaureatsTable = pgTable(
  'plan_programme_liste_laureats',
  {
    ...programmePublicationColumns,
    source: text('source').notNull(),
    validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
    validUntil: timestamp('valid_until', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.referenceProgramme, t.version] }),
    uniqueIndex('plan_programme_liste_laureats_active')
      .on(t.referenceProgramme)
      .where(sql`${t.active}`),
  ]
);
