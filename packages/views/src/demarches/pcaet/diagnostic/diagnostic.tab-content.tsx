'use client';

import type {
  PcaetDiagnostic,
  PcaetDiagnosticIndicateurParentConfig,
  PcaetDiagnosticVulnerabilite,
} from '@tet/domain/demarches';
import type { DiagnosticEdition } from './diagnostic.edition';
import { DiagnosticIndicateurTabContent } from './indicateurs-grid/diagnostic.indicateur.tab-content';
import { DiagnosticVulnerabiliteTab } from './indicateurs-grid/diagnostic.vulnerabilite.tab';

type Props = {
  config: PcaetDiagnosticIndicateurParentConfig | null;
  vulnerabilite: PcaetDiagnosticVulnerabilite | null;
  indicateurs: PcaetDiagnostic['indicateurDefinitions'];
  valeurs: PcaetDiagnostic['indicateurValeurs'];
  edition?: DiagnosticEdition;
  showDescription: boolean;
};

export const DiagnosticTabContent = ({
  config,
  vulnerabilite,
  indicateurs,
  valeurs,
  edition,
  showDescription,
}: Props) => {
  if (vulnerabilite !== null) {
    return (
      <DiagnosticVulnerabiliteTab
        edition={edition?.vulnerabilite}
        showDescription={showDescription}
        vulnerabilite={vulnerabilite}
      />
    );
  }

  if (config === null) {
    return null;
  }

  return (
    <DiagnosticIndicateurTabContent
      config={config}
      indicateurs={indicateurs}
      valeurs={valeurs}
      showDescription={showDescription}
      renderTable={edition?.renderIndicateurTable}
    />
  );
};
