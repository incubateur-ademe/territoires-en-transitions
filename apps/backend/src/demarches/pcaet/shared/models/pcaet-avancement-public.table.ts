import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { createdAt, modifiedAt } from '@tet/backend/utils/column.utils';
import type { PcaetAvancementStatus } from '@tet/domain/demarches';
import { date, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';

export const pcaetAvancementPublicTable = pgTable('pcaet_avancement_public', {
  collectiviteId: integer('collectivite_id')
    .primaryKey()
    .references(() => collectiviteTable.id, { onDelete: 'cascade' }),
  status: text('status').notNull().$type<PcaetAvancementStatus>(),
  transmittedAt: date('transmitted_at', { mode: 'string' }),
  adoptedAt: date('adopted_at', { mode: 'string' }),
  serviceCollectiviteId: integer('service_collectivite_id').references(
    () => collectiviteTable.id,
    { onDelete: 'set null' }
  ),
  modifiedAt,
  modifiedBy: uuid('modified_by').references(() => authUsersTable.id, {
    onDelete: 'set null',
  }),
});

export const pcaetAvancementPublicHistoriqueTable = pgTable(
  'pcaet_avancement_public_historique',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    collectiviteId: integer('collectivite_id')
      .notNull()
      .references(() => collectiviteTable.id, { onDelete: 'cascade' }),
    status: text('status').$type<PcaetAvancementStatus>(),
    transmittedAt: date('transmitted_at', { mode: 'string' }),
    adoptedAt: date('adopted_at', { mode: 'string' }),
    serviceCollectiviteId: integer('service_collectivite_id').references(
      () => collectiviteTable.id,
      { onDelete: 'set null' }
    ),
    createdAt,
    createdBy: uuid('created_by').references(() => authUsersTable.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    index('pcaet_avancement_public_historique_collectivite_id_idx').on(
      table.collectiviteId
    ),
  ]
);
