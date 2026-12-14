'use client';

import type { PcaetDiagnostic } from '@tet/domain/demarches';
import {
  Tabs,
  TabsList,
  TabsPanel,
} from '@tet/ui/design-system/TabsNext/index';
import type { ReactNode } from 'react';
import type { DemarcheCompletionStatut } from '../../completion.badge';
import { DemarcheSection } from '../../section';
import type { DiagnosticEdition } from './diagnostic.edition';
import { DiagnosticTabContent } from './diagnostic.tab-content';
import {
  isVulnerabiliteTab,
  listDiagnosticTabs,
  type DiagnosticTab,
} from './diagnostic.tabs.utils';
import { TopicTab } from './topic-tab';

type Props = {
  diagnostic: PcaetDiagnostic | null;
  fallback: ReactNode;
  selectedTab: string | null;
  onSelectTab: (code: string) => void;
  getTopicStatut?: (tab: DiagnosticTab) => DemarcheCompletionStatut | null;
  showCompletion: boolean;
  title: string;
  description: string;
  action?: ReactNode;
  edition?: DiagnosticEdition;
};

export const DiagnosticTabs = ({
  diagnostic,
  fallback,
  selectedTab,
  onSelectTab,
  getTopicStatut,
  showCompletion,
  title,
  description,
  action,
  edition,
}: Props) => {
  const tabs = diagnostic ? listDiagnosticTabs(diagnostic) : [];

  const activeTab =
    tabs.find((tab) => tab.code === selectedTab) ?? tabs[0] ?? null;

  const activeConfig =
    diagnostic === null || activeTab === null
      ? null
      : diagnostic.indicateurParentConfigs.find(
          (config) => config.code === activeTab.code
        ) ?? null;

  const isVulnerabiliteActive =
    diagnostic !== null &&
    activeTab !== null &&
    isVulnerabiliteTab(activeTab, diagnostic.vulnerabilite.code);

  return (
    <DemarcheSection title={title} description={description} action={action}>
      {!activeTab || diagnostic === null ? (
        fallback
      ) : (
        <Tabs
          variant="card"
          size="sm"
          dataTest="demarches.pcaet.diagnostic.topics"
          className="[container-type:inline-size]"
        >
          {/* Les six volets tiennent sur une ligne dès que la colonne le permet
              (6 cartes de 7,5rem + 5 gouttières), sinon ils passent sur deux
              lignes de trois plutôt que de laisser une carte seule. */}
          <TabsList className="grid-cols-2 [@container(min-width:24.5rem)]:grid-cols-3 [@container(min-width:50rem)]:grid-cols-6">
            {tabs.map((tab) => (
              <TopicTab
                key={tab.code}
                tab={tab}
                isActive={activeTab.code === tab.code}
                statut={getTopicStatut?.(tab) ?? null}
                onSelect={() => onSelectTab(tab.code)}
              />
            ))}
          </TabsList>

          <TabsPanel className="mt-8">
            <DiagnosticTabContent
              key={activeTab.code}
              config={activeConfig}
              vulnerabilite={
                isVulnerabiliteActive ? diagnostic.vulnerabilite : null
              }
              indicateurs={diagnostic.indicateurDefinitions}
              valeurs={diagnostic.indicateurValeurs}
              edition={edition}
              showDescription={showCompletion}
            />
          </TabsPanel>
        </Tabs>
      )}
    </DemarcheSection>
  );
};
