import {
  makeCartographiePcaetUrl,
  makeCollectiviteUsersUrl,
  makeDemandesAvisUrl,
  makeReferentsPcaetUrl,
} from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { CollectiviteCurrent } from '@tet/api/collectivites';
import { UserWithRolesAndPermissions } from '@tet/domain/users';
import { HeaderProps } from '@tet/ui';
import { generateCollectiviteNavItem } from './generate-collectivite-nav-item';
import { filterNavItems } from './make-collectivite-nav';

export const makeServiceDeconcentreNav = ({
  user,
  currentCollectivite,
  canReadReferentsPcaet,
  canReadCartographiePcaet,
}: {
  user: UserWithRolesAndPermissions;
  currentCollectivite: CollectiviteCurrent;
  canReadReferentsPcaet: boolean;
  canReadCartographiePcaet: boolean;
}): HeaderProps['mainNav'] => {
  const { collectiviteId } = currentCollectivite;

  return {
    startItems: [
      {
        children: appLabels.instructionTitre,
        className: 'self-stretch',
        href: makeDemandesAvisUrl({ collectiviteId }),
      },
      {
        children: appLabels.gestionDesUtilisateurs,
        className: 'self-stretch',
        dataTest: 'params-membres',
        href: makeCollectiviteUsersUrl({ collectiviteId }),
      },
    ],
    endItems: filterNavItems([
      {
        isVisible: canReadReferentsPcaet || canReadCartographiePcaet,
        children: appLabels.referentsPcaetMenuConfiguration,
        icon: 'settings-3-line',
        dataTest: 'nav-configuration',
        links: [
          {
            isVisible: canReadReferentsPcaet,
            children: appLabels.referentsPcaetTitre,
            dataTest: 'nav-referents-pcaet',
            href: makeReferentsPcaetUrl({ collectiviteId }),
          },
          {
            isVisible: canReadCartographiePcaet,
            children: appLabels.cartographiePcaetTitre,
            dataTest: 'nav-cartographie-pcaet',
            href: makeCartographiePcaetUrl({ collectiviteId }),
          },
        ],
      },
      generateCollectiviteNavItem({ user, currentCollectivite }),
    ]),
  };
};
