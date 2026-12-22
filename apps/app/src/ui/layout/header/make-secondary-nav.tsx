import {
  RiCustomerServiceLine,
  RiQuestionLine,
  RiUserLine,
} from '@remixicon/react';
import {
  adminPath,
  getRechercheViewUrl,
  profilAssistantPath,
  profilPath,
} from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { canUseAssistant } from '@/app/users/assistant/can-use-assistant';
import { listAllowedBackofficeTools } from '@/app/utils/backoffice/backoffice-tools';
import { CollectiviteCurrent } from '@tet/api/collectivites';
import { Badge } from '@tet/ui';
import {
  hasRole,
  PlatformRole,
  UserWithRolesAndPermissions,
} from '@tet/domain/users';
import type { MouseEvent } from 'react';
import IconFrance from '../../icons/IconFrance';

type Args = {
  user: UserWithRolesAndPermissions;
  currentCollectivite: CollectiviteCurrent | null;
  onLogout: (event?: MouseEvent<HTMLAnchorElement>) => void | Promise<void>;
};

export const makeSecondaryNav = ({
  user,
  currentCollectivite,
  onLogout,
}: Args) => {
  return [
    {
      children: appLabels.collectivites,
      dataTest: 'nav-collectivites',
      className: 'font-medium',
      icon: () => <IconFrance className="h-4 w-4 fill-none" />,
      href: getRechercheViewUrl({
        collectiviteId: currentCollectivite?.collectiviteId ?? undefined,
        view: 'collectivites',
      }),
    },
    {
      className: 'font-medium [&>span]:text-base',
      children: appLabels.aide,
      href: 'https://aide.territoiresentransitions.fr/fr/',
      icon: <RiQuestionLine />,
      external: true,
    },
    {
      dataTest: 'nav-user',
      className: 'max-w-80 font-medium [&>span]:text-base',
      children: user.prenom,
      icon: hasRole(user, PlatformRole.SUPPORT) ? (
        <RiCustomerServiceLine />
      ) : (
        <RiUserLine />
      ),
      links: [
        {
          dataTest: 'user-profile',
          href: profilPath,
          children: appLabels.preferences,
        },
        ...(canUseAssistant(user)
          ? [
              {
                dataTest: 'user-assistant',
                href: profilAssistantPath,
                children: (
                  <span className="flex items-center gap-2">
                    {appLabels.assistantTitre}
                    <Badge
                      size="xs"
                      variant="info"
                      title={appLabels.assistantBadgeSupport}
                    />
                  </span>
                ),
              },
            ]
          : []),
        ...(listAllowedBackofficeTools(user).length > 0
          ? [
              {
                dataTest: 'user-admin',
                href: adminPath,
                children: appLabels.administration,
              },
            ]
          : []),
        {
          dataTest: 'user-logout',
          children: appLabels.deconnexion,
          href: '/',
          onClick: onLogout,
        },
      ],
    },
  ];
};
