import { skipToken, useQuery } from '@tanstack/react-query';
import { RouterOutput, useTRPC } from '@tet/api';

type GetUserAccountsOutput = RouterOutput['users']['users']['getUserAccounts'];
export type UserAccount = GetUserAccountsOutput['accounts'][number];
export type PendingInvitation =
  GetUserAccountsOutput['pendingInvitations'][number];

/** Comptes et invitations en attente d'un email, pour le support. */
export const useGetUserAccounts = (email: string | null) => {
  const trpc = useTRPC();
  return useQuery(
    trpc.users.users.getUserAccounts.queryOptions(email ? { email } : skipToken)
  );
};
