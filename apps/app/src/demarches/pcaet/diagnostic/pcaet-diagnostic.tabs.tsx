'use client';

import {
  getDiagnosticIndicateurTopicStatut,
  getDiagnosticVulnerabiliteTopicStatut,
} from '@/app/demarches/completion';
import { appLabels } from '@/app/labels/catalog';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import { ErrorCard } from '@/app/utils/error/error.card';
import {
  DiagnosticTabs,
  type DiagnosticEdition,
  type DiagnosticTab,
} from '@tet/views';
import type { ReactNode } from 'react';
import type { PcaetDiagnostic } from './data/use-get-pcaet-diagnostic';
import { usePcaetDiagnosticTabQueryState } from './use-pcaet-diagnostic-tab-query-state';

type Props = {
  diagnostic: PcaetDiagnostic | null;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  showCompletion: boolean;
  title: string;
  description: string;
  action?: ReactNode;
  edition?: DiagnosticEdition;
};

export const PcaetDiagnosticTabs = ({
  diagnostic,
  isLoading,
  isError,
  onRetry,
  showCompletion,
  title,
  description,
  action,
  edition,
}: Props) => {
  const [selectedTab, setSelectedTab] = usePcaetDiagnosticTabQueryState();

  const getTopicStatut =
    showCompletion && diagnostic !== null
      ? (tab: DiagnosticTab) => {
          const config = diagnostic.indicateurParentConfigs.find(
            (topic) => topic.code === tab.code
          );
          return config
            ? getDiagnosticIndicateurTopicStatut(
                config,
                diagnostic.indicateurValeurs,
                diagnostic.indicateurDefinitions
              )
            : getDiagnosticVulnerabiliteTopicStatut(diagnostic.vulnerabilite);
        }
      : undefined;

  return (
    <DiagnosticTabs
      diagnostic={isLoading || isError ? null : diagnostic}
      fallback={
        isError ? (
          <ErrorCard
            title={appLabels.demarcheDiagnosticErreurChargement}
            retry={onRetry}
          />
        ) : (
          <SpinnerLoader className="m-auto" />
        )
      }
      selectedTab={selectedTab}
      onSelectTab={(code) => setSelectedTab(code)}
      getTopicStatut={getTopicStatut}
      showCompletion={showCompletion}
      title={title}
      description={description}
      action={action}
      edition={edition}
    />
  );
};
