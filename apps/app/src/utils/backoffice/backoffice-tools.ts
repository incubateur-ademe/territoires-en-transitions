import { IconValue } from '@tet/ui';
import {
  RiAwardLine,
  RiBookOpenLine,
  RiCommunityLine,
  RiEditLine,
  RiEyeLine,
  RiFileExcel2Line,
  RiMegaphoneLine,
} from '@remixicon/react';
import { createElement } from 'react';
import {
  ajouterCollectiviteUrl,
  bannerInfoUrl,
  importerPlanUrl,
  labellisationsAdminUrl,
  makeCollectiviteActionsDeReferenceUrl,
  makeCollectiviteAffichageReferentielsUrl,
  makeCollectiviteModifierUrl,
} from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import type { CollectiviteCurrent } from '@tet/api/collectivites';
import { isServiceDeconcentre } from '@tet/domain/collectivites';
import {
  hasPermission,
  PermissionOperation,
  UserRolesAndPermissions,
} from '@tet/domain/users';

export type BackofficeToolId =
  | 'importer-plan'
  | 'ajouter-collectivite'
  | 'modifier-collectivite'
  | 'affichage-referentiels'
  | 'banniere'
  | 'actions-de-reference'
  | 'labellisations';

export type BackofficeTool = {
  id: BackofficeToolId;
  label: string;
  description: string;
  icon: IconValue;
  href: string;
  permission: PermissionOperation;
  /** `collectivite` : l'outil agit sur la collectivité en cours. */
  scope: 'plateforme' | 'collectivite';
};

type BackofficeCollectivite = Pick<
  CollectiviteCurrent,
  'collectiviteId' | 'nom' | 'collectiviteType' | 'isSimplifiedView'
>;

type PlateformeBackofficeTool = Omit<BackofficeTool, 'scope'>;

/** Outil qui agit sur la collectivité en cours. */
type CollectiviteBackofficeTool = Omit<BackofficeTool, 'href' | 'scope'> & {
  makeHref: (collectiviteId: number) => string;
};

const backofficeTools: (
  | PlateformeBackofficeTool
  | CollectiviteBackofficeTool
)[] = [
  {
    id: 'importer-plan',
    label: appLabels.importerUnPlan,
    description: appLabels.administrationImporterPlanDescription,
    icon: createElement(RiFileExcel2Line),
    href: importerPlanUrl,
    permission: 'plans.import.mutate',
  },
  {
    id: 'ajouter-collectivite',
    label: appLabels.ajouterCollectivite,
    description: appLabels.administrationAjouterCollectiviteDescription,
    icon: createElement(RiCommunityLine),
    href: ajouterCollectiviteUrl,
    permission: 'collectivites.mutate',
  },
  {
    id: 'modifier-collectivite',
    label: appLabels.modifierCollectivite,
    description: appLabels.administrationModifierCollectiviteDescription,
    icon: createElement(RiEditLine),
    makeHref: (collectiviteId) =>
      makeCollectiviteModifierUrl({ collectiviteId }),
    permission: 'collectivites.mutate',
  },
  {
    id: 'affichage-referentiels',
    label: appLabels.affichageDesReferentiels,
    description: appLabels.administrationAffichageReferentielsDescription,
    icon: createElement(RiEyeLine),
    makeHref: (collectiviteId) =>
      makeCollectiviteAffichageReferentielsUrl({ collectiviteId }),
    // La page n'a pas de permission propre : elle est réservée au mode
    // super-admin, comme `collectivites.mutate`.
    permission: 'collectivites.mutate',
  },
  {
    id: 'banniere',
    label: appLabels.banniere,
    description: appLabels.administrationBanniereDescription,
    icon: createElement(RiMegaphoneLine),
    href: bannerInfoUrl,
    permission: 'utils.banner.mutate',
  },
  {
    id: 'actions-de-reference',
    label: appLabels.actionsDeReference,
    description: appLabels.administrationActionsDeReferenceDescription,
    icon: createElement(RiBookOpenLine),
    makeHref: (collectiviteId) =>
      makeCollectiviteActionsDeReferenceUrl({ collectiviteId }),
    permission: 'shared.actions-de-reference.mutate',
  },
  {
    id: 'labellisations',
    label: appLabels.administrationGestionLabellisations,
    description: appLabels.administrationGestionLabellisationsDescription,
    icon: createElement(RiAwardLine),
    href: labellisationsAdminUrl,
    permission: 'labellisations.admin',
  },
];

/**
 * Les outils d'une collectivité n'existent que pour une collectivité standard,
 * hors vue simplifiée : leurs pages refusent les services déconcentrés.
 */
const isCollectiviteStandard = (
  collectivite: BackofficeCollectivite | null
): collectivite is BackofficeCollectivite =>
  collectivite !== null &&
  !isServiceDeconcentre(collectivite.collectiviteType) &&
  !collectivite.isSimplifiedView;

export const listAllowedBackofficeTools = (
  user: UserRolesAndPermissions | null,
  collectivite: BackofficeCollectivite | null = null
): BackofficeTool[] =>
  backofficeTools
    .filter((tool) => hasPermission(user, tool.permission))
    .flatMap((tool): BackofficeTool[] => {
      if (!('makeHref' in tool)) {
        return [{ ...tool, scope: 'plateforme' }];
      }
      if (!isCollectiviteStandard(collectivite)) {
        return [];
      }
      const { makeHref, ...rest } = tool;
      return [
        {
          ...rest,
          href: makeHref(collectivite.collectiviteId),
          scope: 'collectivite',
        },
      ];
    });

/** L'outil est-il ouvert à cet utilisateur ? Garde les routes de chaque outil. */
export const isBackofficeToolAllowed = (
  user: UserRolesAndPermissions | null,
  id: BackofficeToolId
): boolean =>
  backofficeTools.some(
    (tool) => tool.id === id && hasPermission(user, tool.permission)
  );
