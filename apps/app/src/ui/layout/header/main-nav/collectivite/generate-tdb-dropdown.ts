import { RiHome4Line } from '@remixicon/react';
import { createElement } from 'react';
import { makeUserTdbUrl } from '@/app/tableaux-de-bord/make-user-tdb-url';
import { UserWithRolesAndPermissions } from '@tet/domain/users';
import type { CollectiviteNavItem } from './make-collectivite-nav.contract';

export const generateTdbLink = ({
  user,
  collectiviteId,
  collectiviteAccesRestreint,
  isVisitor,
}: {
  user: UserWithRolesAndPermissions;
  collectiviteId: number;
  collectiviteAccesRestreint: boolean;
  isVisitor: boolean;
}): CollectiviteNavItem | null => {
  if (collectiviteAccesRestreint && isVisitor) {
    return null;
  }

  return {
    icon: createElement(RiHome4Line),
    href: makeUserTdbUrl({ user, collectiviteId }),
  };
};
