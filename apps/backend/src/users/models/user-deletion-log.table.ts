import { utilisateurSchema } from '@tet/backend/collectivites/membres/invitation.table';
import { TIMESTAMP_OPTIONS } from '@tet/backend/utils/column.utils';
import { integer, timestamp, uuid } from 'drizzle-orm/pg-core';

export const userDeletionOriginValues = [
  'self',
  'support',
  'inactivity',
] as const;

export type UserDeletionOrigin = (typeof userDeletionOriginValues)[number];

export const userDeletionOriginPgEnum = utilisateurSchema.enum(
  'user_deletion_origin',
  userDeletionOriginValues
);

export const userDeletionLogTable = utilisateurSchema.table(
  'user_deletion_log',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid('user_id').notNull(),
    origin: userDeletionOriginPgEnum('origin').notNull(),
    requestedBy: uuid('requested_by'),
    deletedAt: timestamp('deleted_at', TIMESTAMP_OPTIONS)
      .notNull()
      .defaultNow(),
  }
);
