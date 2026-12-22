import { TIMESTAMP_OPTIONS } from '@tet/backend/utils/column.utils';
import { sql } from 'drizzle-orm';
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const impersonationSessionTable = pgTable('impersonation_session', {
  id: uuid('id').primaryKey().defaultRandom(),
  adminUserId: uuid('admin_user_id').notNull(),
  targetUserId: uuid('target_user_id').notNull(),
  adminSessionId: uuid('admin_session_id').notNull(),
  reason: text('reason').notNull(),
  clientIp: text('client_ip'),
  startedAt: timestamp('started_at', TIMESTAMP_OPTIONS)
    .notNull()
    .default(sql`now()`),
  expiresAt: timestamp('expires_at', TIMESTAMP_OPTIONS).notNull(),
  endedAt: timestamp('ended_at', TIMESTAMP_OPTIONS),
});
