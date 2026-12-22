import { RiAddLine, RiCheckboxCircleFill } from '@remixicon/react';
import {
  makeCollectiviteRootUrl,
  makeCollectiviteUsersUrl,
  makeMaCollectiviteUrl,
  makeRejoindreCollectiviteUrl,
} from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { BadgeNiveauAcces } from '@/app/users/BadgeNiveauAcces';
import {
  CollectiviteCurrent,
  toCollectiviteCurrent,
} from '@tet/api/collectivites';
import { isUserVisitor, UserWithRolesAndPermissions } from '@tet/domain/users';
import { NavItem, NavLink, Tooltip } from '@tet/ui';
import { cn } from '@tet/ui/utils/cn';
import { filterNavItems } from './make-collectivite-nav';

type Props = {
  user: UserWithRolesAndPermissions;
  currentCollectivite: CollectiviteCurrent;
};

export const generateCollectiviteNavItem = ({
  user,
  currentCollectivite,
}: Props): NavItem => {
  const isSimplifiedView = currentCollectivite.isSimplifiedView;

  const isVisitor = isUserVisitor(user, {
    collectiviteId: currentCollectivite.collectiviteId,
  });

  const isCollectiviteAccesRestreint =
    currentCollectivite.collectiviteAccesRestreint;

  const isCollectiviteAccesRestreintAndVisitor =
    isCollectiviteAccesRestreint && isVisitor;

  const isVisible = !isCollectiviteAccesRestreintAndVisitor || isSimplifiedView;

  const otherCollectivites = user.collectivites.filter(
    ({ collectiviteId }) =>
      collectiviteId !== currentCollectivite.collectiviteId
  );

  if (isSimplifiedView && otherCollectivites.length === 0) {
    return {
      children: <CollectiviteWithBadge collectivite={currentCollectivite} />,
      href: makeCollectiviteRootUrl({
        user,
        collectiviteId: currentCollectivite.collectiviteId,
        collectiviteType: currentCollectivite.collectiviteType,
      }),
    };
  }

  const links = [
    {
      isVisible,
      children: appLabels.gestionDesUtilisateurs,
      dataTest: 'params-membres',
      href: makeCollectiviteUsersUrl({
        collectiviteId: currentCollectivite.collectiviteId,
      }),
    },
    {
      isVisible,
      children: appLabels.identiteEtPersonnalisation,
      dataTest: 'params-collectivite',
      href: makeMaCollectiviteUrl({
        collectiviteId: currentCollectivite.collectiviteId,
      }),
      urlPrefix: ['/ma-collectivite'],
    },
    ...user.collectivites.map((collectivite) => ({
      children: (
        <CollectiviteWithBadge
          collectivite={toCollectiviteCurrent(
            // Le sélecteur ne liste que les collectivités dont on est membre :
            // aucune n'y est consultée au titre d'un service.
            { ...collectivite, contexteInstruction: null },
            user
          )}
        />
      ),
      href: makeCollectiviteRootUrl({
        user,
        collectiviteId: collectivite.collectiviteId,
        collectiviteType: collectivite.collectiviteType,
      }),
      icon:
        collectivite.collectiviteId === currentCollectivite.collectiviteId ? (
          <RiCheckboxCircleFill />
        ) : undefined,
    })),
    {
      isVisible: !isSimplifiedView,
      children: appLabels.rejoindreUneCollectiviteDescription,
      href: makeRejoindreCollectiviteUrl(document.location.origin),
      icon: <RiAddLine />,
    },
  ];

  return {
    children: <CollectiviteWithBadge collectivite={currentCollectivite} />,
    links: filterNavItems(links) as NavLink[],
  };
};

const CollectiviteWithBadge = ({
  collectivite,
}: {
  collectivite: CollectiviteCurrent;
}) => {
  return (
    <div className="w-full flex items-center gap-4">
      <Tooltip label={collectivite.collectiviteNom} withArrow={false}>
        <span
          className={cn(
            'flex-grow lg:max-w-[8rem] xl:max-w-[16rem] 2xl:max-w-[20rem] font-bold line-clamp-1'
          )}
        >
          {collectivite.collectiviteNom}
        </span>
      </Tooltip>
      <BadgeNiveauAcces collectivite={collectivite} />
    </div>
  );
};
