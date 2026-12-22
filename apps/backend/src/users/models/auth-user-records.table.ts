import { json, jsonb, text, uuid, varchar } from 'drizzle-orm/pg-core';
import { authSchemaDB } from './auth-users.table';

export const authIdentitiesTable = authSchemaDB.table('identities', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  providerId: text('provider_id').notNull(),
  provider: text('provider').notNull(),
  identityData: jsonb('identity_data').notNull(),
});

export const authRefreshTokensTable = authSchemaDB.table('refresh_tokens', {
  userId: varchar('user_id', { length: 255 }),
});

export const authSessionsTable = authSchemaDB.table('sessions', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
});

export const authOneTimeTokensTable = authSchemaDB.table('one_time_tokens', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
});

export const authMfaFactorsTable = authSchemaDB.table('mfa_factors', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
});

export const authFlowStateTable = authSchemaDB.table('flow_state', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id'),
});

export const authAuditLogEntriesTable = authSchemaDB.table(
  'audit_log_entries',
  {
    id: uuid('id').primaryKey(),
    payload: json('payload'),
  }
);
