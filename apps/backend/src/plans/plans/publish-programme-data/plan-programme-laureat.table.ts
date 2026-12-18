import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { PlanReferenceProgramme } from '@tet/domain/plans';
import {
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
} from 'drizzle-orm/pg-core';
import { planProgrammeListeLaureatsTable as listes } from './plan-programme-liste-laureats.table';

export const planProgrammeLaureatTable = pgTable(
  'plan_programme_laureat',
  {
    referenceProgramme: text('reference_programme')
      .$type<PlanReferenceProgramme>()
      .notNull(),
    version: text('version').notNull(),
    collectiviteId: integer('collectivite_id')
      .notNull()
      .references(() => collectiviteTable.id, { onDelete: 'restrict' }),
    reference: text('reference_externe').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({
      columns: [t.referenceProgramme, t.version, t.collectiviteId],
    }),
    unique().on(t.referenceProgramme, t.version, t.reference),
    unique().on(t.referenceProgramme, t.version, t.position),
    // Différée par Sqitch pour figer la liste après insertion des membres.
    foreignKey({
      columns: [t.referenceProgramme, t.version],
      foreignColumns: [listes.referenceProgramme, listes.version],
    }).onDelete('cascade'),
  ]
);
