import { integer, pgTable, primaryKey } from 'drizzle-orm/pg-core';
import { ficheActionTable } from './fiche-action.table';

export const sousActionOrdreTable = pgTable(
  'sous_action_ordre',
  {
    parentId: integer('parent_id')
      .notNull()
      .references(() => ficheActionTable.id, { onDelete: 'cascade' }),
    sousActionId: integer('sous_action_id')
      .notNull()
      .references(() => ficheActionTable.id, { onDelete: 'cascade' }),
    ordre: integer('ordre').notNull(),
  },
  (table) => [primaryKey({ columns: [table.parentId, table.sousActionId] })]
);
