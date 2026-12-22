import { UserDeletionOrigin } from '@tet/backend/users/models/user-deletion-log.table';
import {
  hasRole,
  PlatformRole,
  UserRolesAndPermissions,
} from '@tet/domain/users';
import { DeleteUserInput } from './delete-user.input';

export const DELETED_ACCOUNT_NAME = { prenom: 'Compte', nom: 'supprimé' };

type DeletionLogEntry = {
  origin: UserDeletionOrigin;
  requestedBy: string | null;
};

export function toDeletionLogEntry(input: DeleteUserInput): DeletionLogEntry {
  switch (input.origin) {
    case 'self':
      return { origin: 'self', requestedBy: input.userId };
    case 'support':
      return toSupportLogEntry(input);
    case 'inactivity':
      return { origin: 'inactivity', requestedBy: null };
  }
}

export function isSupportAccount(account: UserRolesAndPermissions): boolean {
  return (
    hasRole(account, PlatformRole.SUPPORT) ||
    hasRole(account, PlatformRole.SUPER_ADMIN)
  );
}

function toSupportLogEntry({
  userId,
  requestedBy,
}: Extract<DeleteUserInput, { origin: 'support' }>): DeletionLogEntry {
  const isErasingOwnAccount = requestedBy === userId;
  if (isErasingOwnAccount) {
    return { origin: 'self', requestedBy: userId };
  }
  return { origin: 'support', requestedBy };
}
