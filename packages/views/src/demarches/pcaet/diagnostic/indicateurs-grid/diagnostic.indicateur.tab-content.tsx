'use client';

import { viewsLabels } from '../../../../labels/catalog';
import {
  buildPcaetDiagnosticIndicateurTables,
  type PcaetDiagnostic,
  type PcaetDiagnosticIndicateurParentConfig,
} from '@tet/domain/demarches';
import { Fragment, JSX, ReactNode, useMemo } from 'react';
import {
  DiagnosticIndicateurValeursTable,
  type DiagnosticIndicateurValeursTableProps,
} from './diagnostic.indicateur-valeurs.table';
import { attachIndicateurDataToTables } from './indicateur-tab.layout';

type Props = {
  config: PcaetDiagnosticIndicateurParentConfig;
  indicateurs: PcaetDiagnostic['indicateurDefinitions'];
  valeurs: PcaetDiagnostic['indicateurValeurs'];
  showDescription: boolean;
  renderTable?: (
    props: Omit<DiagnosticIndicateurValeursTableProps, 'edition'>
  ) => ReactNode;
};

export const DiagnosticIndicateurTabContent = ({
  config,
  indicateurs,
  valeurs,
  showDescription,
  renderTable = (props) => <DiagnosticIndicateurValeursTable {...props} />,
}: Props): JSX.Element => {
  const tables = useMemo(
    () =>
      attachIndicateurDataToTables(
        buildPcaetDiagnosticIndicateurTables(config),
        {
          indicateurs,
          valeurs,
        }
      ),
    [config, indicateurs, valeurs]
  );

  const descriptions: Partial<Record<string, string>> =
    viewsLabels.demarcheDiagnosticIndicateurDescriptions;
  const description = descriptions[config.code];

  return (
    <div className="flex flex-col gap-8">
      {showDescription && description !== undefined && (
        <p className="text-sm text-primary-9 m-0">{description}</p>
      )}
      {tables.map((table, index) => (
        <Fragment key={table.id}>
          {table.section !== null &&
          table.section !== tables[index - 1]?.section ? (
            <h3 className="text-lg font-bold text-primary-9 m-0">
              {table.section}
            </h3>
          ) : null}
          {renderTable({
            table,
            maxHeight: tables.length === 1 ? 'viewport' : 'compact',
          })}
        </Fragment>
      ))}
    </div>
  );
};
