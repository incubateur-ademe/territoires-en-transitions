import { makeCollectiviteActionUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { Spacer } from '@tet/ui';
import {
  TabsList,
  TabsPanel,
  TabsTab,
  Tabs as TabsUI,
} from '@tet/ui/design-system/TabsNext/index';
import { capitalize } from '@tet/ui/labels/plural';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useFicheContext } from '../context/fiche-context';
import { FicheSectionId, isFicheSectionId } from './type';

export const NavigationTabs = ({ children }: { children: React.ReactNode }) => {
  const rawActiveTab = useSelectedLayoutSegment();
  const activeTab =
    rawActiveTab && isFicheSectionId(rawActiveTab) ? rawActiveTab : 'details';
  const {
    fiche,
    planId,
    indicateurs,
    actionsLiees,
    documents,
    mesures,
    sousActions,
  } = useFicheContext();
  const { collectiviteId, hasCollectivitePermission, isSimplifiedView } =
    useCurrentCollectivite();

  const tabDescriptors: Array<{
    label: string;
    isVisible?: boolean;
    id: FicheSectionId;
  }> = [
    {
      label: 'Présentation',
      id: 'details',
    },
    {
      label: `${capitalize(appLabels.indicateur({ plural: true }))} ${
        indicateurs.list.length > 0 ? `(${indicateurs.list.length})` : ''
      }`,
      isVisible:
        hasCollectivitePermission(
          'indicateurs.indicateurs.read_confidentiel'
        ) || hasCollectivitePermission('indicateurs.indicateurs.read'),
      id: 'indicateurs',
    },
    {
      label:
        sousActions.count > 0
          ? `Sous-actions (${sousActions.count})`
          : 'Sous-actions',
      isVisible: true,
      id: 'sous-actions',
    },
    {
      label: `Notes ${
        Array.isArray(fiche.notes) && fiche.notes.length > 0
          ? `(${fiche.notes.length})`
          : ''
      }`,
      id: 'notes',
    },
    {
      label: 'Budget',
      id: 'budget',
    },
    {
      label: `${appLabels.actionsLiees} ${
        actionsLiees.count > 0 ? `(${actionsLiees.count})` : ''
      }`,
      isVisible:
        hasCollectivitePermission('plans.fiches.read_confidentiel') ||
        hasCollectivitePermission('plans.fiches.read'),
      id: 'actions-liees',
    },
    {
      label: `${appLabels.mesuresDesReferentiels} ${
        mesures.list.length > 0 ? `(${mesures.list.length})` : ''
      }`,
      isVisible:
        !isSimplifiedView &&
        (hasCollectivitePermission('referentiels.read_confidentiel') ||
          hasCollectivitePermission('referentiels.read')),
      id: 'mesures-liees',
    },
    {
      label: `Documents ${
        documents.list && documents.list.length > 0
          ? `(${documents.list.length})`
          : ''
      }`,
      id: 'documents',
    },
  ];

  const tabsToDisplay = tabDescriptors
    .filter((tab) => tab.isVisible ?? true)
    .map((tab) => (
      <TabsTab
        key={tab.id}
        label={tab.label}
        href={makeCollectiviteActionUrl({
          collectiviteId,
          ficheUid: fiche.id.toString(),
          content: tab.id,
          planId,
        })}
        isActive={activeTab === tab.id}
      />
    ));

  return (
    <TabsUI>
      <TabsList className="flex justify-start gap-2 md:gap-3 m-0 p-0">
        {tabsToDisplay}
      </TabsList>
      <Spacer height={1.5} />
      <TabsPanel className="border-none">{children}</TabsPanel>
    </TabsUI>
  );
};
