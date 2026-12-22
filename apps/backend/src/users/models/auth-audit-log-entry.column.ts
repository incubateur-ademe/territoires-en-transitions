import { or, sql, SQL } from 'drizzle-orm';
import { authAuditLogEntriesTable } from './auth-user-records.table';

export function isAuditLogEntryAbout(userId: string): SQL | undefined {
  return or(
    sql`${authAuditLogEntriesTable.payload}->>'actor_id' = ${userId}`,
    sql`${authAuditLogEntriesTable.payload}->'traits'->>'user_id' = ${userId}`
  );
}
