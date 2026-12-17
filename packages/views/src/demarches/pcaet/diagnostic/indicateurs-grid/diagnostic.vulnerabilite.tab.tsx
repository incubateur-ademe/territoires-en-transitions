'use client';

import { viewsLabels } from '../../../../labels/catalog';
import type { PcaetDiagnosticVulnerabilite } from '@tet/domain/demarches';
import { AutosaveBadge } from '@tet/ui';
import { JSX } from 'react';
import type { DiagnosticVulnerabiliteEdition } from '../diagnostic.edition';
import { VulnerabiliteTable } from '../vulnerabilite-table';

type Props = {
  edition?: DiagnosticVulnerabiliteEdition;
  showDescription: boolean;
  vulnerabilite: PcaetDiagnosticVulnerabilite;
};

export const DiagnosticVulnerabiliteTab = ({
  edition,
  showDescription,
  vulnerabilite,
}: Props): JSX.Element => {
  const isReadonly = edition === undefined;

  return (
    <div className="flex flex-col gap-4">
      {(showDescription || !isReadonly) && (
        <div className="flex items-start justify-between gap-4">
          {showDescription && (
            <p className="text-sm text-primary-9 m-0">
              {viewsLabels.demarcheVulnerabiliteDescription}
            </p>
          )}
          {edition && (
            <AutosaveBadge
              status={edition.autosaveStatus}
              dataTest="demarches.pcaet.diagnostic.vulnerabilite.autosave"
            />
          )}
        </div>
      )}
      <div className="max-xl:overflow-x-auto p-4 pt-2 lg:p-8 lg:pt-4 bg-white rounded-xl border border-grey-3">
        <VulnerabiliteTable
          vulnerabilite={{
            thematiques: vulnerabilite.thematiques,
            lignes: vulnerabilite.lignes,
          }}
          edition={edition}
        />
      </div>
    </div>
  );
};
