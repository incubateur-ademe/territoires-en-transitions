'use client';

import { JSX, useMemo } from 'react';
import { IndicateurValeursTable } from '../../../../indicateurs/valeurs-grid';
import { buildIndicateurPeriodeColumns } from '../../../../indicateurs/valeurs-grid/indicateur-periode.columns';
import type { GridMaxHeight } from '../../../../indicateurs/valeurs-grid/types';
import type { DiagnosticIndicateurTableEdition } from '../diagnostic.edition';
import { DiagnosticIndicateurStickyTitle } from './diagnostic-indicateur-sticky-title';
import type { DiagnosticIndicateurTable } from './indicateur-tab.layout';
import { useDiagnosticIndicateurValeursTable } from './use-diagnostic-indicateur-valeurs-table';

export type DiagnosticIndicateurValeursTableProps = {
  table: DiagnosticIndicateurTable;
  maxHeight: GridMaxHeight;
  edition?: DiagnosticIndicateurTableEdition;
};

export const DiagnosticIndicateurValeursTable = ({
  table,
  maxHeight,
  edition,
}: DiagnosticIndicateurValeursTableProps): JSX.Element => {
  const isReadonly = edition === undefined;
  const {
    rows,
    years,
    referenceYear,
    unit,
    onReferenceYearChange,
    updateIndicateurValeurs,
    setIndicateurApplicable,
  } = useDiagnosticIndicateurValeursTable({
    table,
    edition,
  });

  const currentYear = new Date().getFullYear();
  const periodeColumns = useMemo(
    () =>
      buildIndicateurPeriodeColumns({
        years,
        referenceYear,
        currentYear,
        onReferenceYearChange,
        isReadonly,
      }),
    [years, referenceYear, currentYear, onReferenceYearChange, isReadonly]
  );

  return (
    <DiagnosticIndicateurStickyTitle title={table.title} unit={unit}>
      <IndicateurValeursTable
        autosaveStatus={edition?.autosaveStatus}
        rows={rows}
        periodeColumns={periodeColumns}
        updateIndicateurValeurs={updateIndicateurValeurs}
        setIndicateurApplicable={setIndicateurApplicable}
        title={table.title}
        unit={unit}
        isReadonly={isReadonly}
        isRequired={!table.isOptional}
        maxHeight={maxHeight}
        displayFractionDigits={1}
      />
    </DiagnosticIndicateurStickyTitle>
  );
};
