import { z } from 'zod';

const rowCountSchema = z.number().int().nonnegative();

export const deleteUserDatabaseReportSchema = z.object({
  authUsers: rowCountSchema,
  authIdentities: rowCountSchema,
  authRefreshTokens: rowCountSchema,
  authSessions: rowCountSchema,
  authOneTimeTokens: rowCountSchema,
  authMfaFactors: rowCountSchema,
  authFlowStates: rowCountSchema,
  authAuditLogEntries: rowCountSchema,
  dcp: rowCountSchema,
  collectiviteAccesses: rowCountSchema,
  membres: rowCountSchema,
  deletedInvitations: rowCountSchema,
  anonymizedInvitations: rowCountSchema,
  apiKeys: rowCountSchema,
  oidcInvitations: rowCountSchema,
  oidcIdentities: rowCountSchema,
  supportRoles: rowCountSchema,
  verifications: rowCountSchema,
  deletedNotifications: rowCountSchema,
  anonymizedNotifications: rowCountSchema,
  deletionLogs: rowCountSchema,
});

export type DeleteUserDatabaseReport = z.output<
  typeof deleteUserDatabaseReportSchema
>;

export const authRecordsReportSchema = deleteUserDatabaseReportSchema.pick({
  authIdentities: true,
  authRefreshTokens: true,
  authSessions: true,
  authOneTimeTokens: true,
  authMfaFactors: true,
  authFlowStates: true,
  authAuditLogEntries: true,
});

export type AuthRecordsReport = z.output<typeof authRecordsReportSchema>;

export const invitationsReportSchema = deleteUserDatabaseReportSchema.pick({
  deletedInvitations: true,
  anonymizedInvitations: true,
});

export type InvitationsReport = z.output<typeof invitationsReportSchema>;

export const oidcRecordsReportSchema = deleteUserDatabaseReportSchema.pick({
  oidcInvitations: true,
  oidcIdentities: true,
});

export type OidcRecordsReport = z.output<typeof oidcRecordsReportSchema>;

export const platformRolesReportSchema = deleteUserDatabaseReportSchema.pick({
  supportRoles: true,
  verifications: true,
});

export type PlatformRolesReport = z.output<typeof platformRolesReportSchema>;

export const notificationsReportSchema = deleteUserDatabaseReportSchema.pick({
  deletedNotifications: true,
  anonymizedNotifications: true,
});

export type NotificationsReport = z.output<typeof notificationsReportSchema>;

export const deleteUserOutputSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('already-erased') }),
  z.object({
    status: z.enum(['erased', 'dry-run']),
    database: deleteUserDatabaseReportSchema,
  }),
]);

export type DeleteUserOutput = z.output<typeof deleteUserOutputSchema>;
