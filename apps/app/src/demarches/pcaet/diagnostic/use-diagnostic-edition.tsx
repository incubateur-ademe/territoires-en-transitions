'use client';

import { useAutosaveStatus } from '@/app/utils/react-query/autosave-status/use-autosave-status';
import {
  DiagnosticIndicateurValeursTable,
  type DiagnosticEdition,
  type DiagnosticIndicateurValeursTableProps,
} from '@tet/views';
import { useCallback, useMemo, type JSX } from 'react';
import { demarchePcaetAutosaveKeys } from '../data/autosave-keys';
import { useSetDiagnosticReferenceYear } from './data/use-set-diagnostic-reference-year';
import { useSetIndicateurApplicable } from './data/use-set-indicateur-applicable';
import { useUpdateDiagnosticIndicateursValeurs } from './data/use-update-diagnostic-indicateurs-valeurs';
import { useDemarchePcaetVulnerabilite } from './data/use-vulnerabilite';

type EditableTableProps = Omit<
  DiagnosticIndicateurValeursTableProps,
  'edition'
> & {
  demarcheId: number;
};

const EditableDiagnosticIndicateurValeursTable = ({
  demarcheId,
  ...props
}: EditableTableProps): JSX.Element => {
  const autosaveKey = demarchePcaetAutosaveKeys.diagnosticIndicateurTable(
    demarcheId,
    props.table.id
  );
  const autosaveStatus = useAutosaveStatus(autosaveKey);
  const { updateIndicateurValeurs } = useUpdateDiagnosticIndicateursValeurs(
    demarcheId,
    autosaveKey
  );
  const { setIndicateurApplicable } = useSetIndicateurApplicable(
    demarcheId,
    autosaveKey
  );
  const { setReferenceYear } = useSetDiagnosticReferenceYear(
    demarcheId,
    autosaveKey
  );

  return (
    <DiagnosticIndicateurValeursTable
      {...props}
      edition={{
        autosaveStatus,
        updateIndicateurValeurs,
        setIndicateurApplicable,
        setReferenceYear,
      }}
    />
  );
};

export const useDiagnosticEdition = (demarcheId: number): DiagnosticEdition => {
  const { setLigne, addThematique, updateThematique, removeThematique } =
    useDemarchePcaetVulnerabilite(demarcheId);
  const vulnerabiliteAutosaveStatus = useAutosaveStatus(
    demarchePcaetAutosaveKeys.diagnosticVulnerabilite(demarcheId)
  );

  const renderIndicateurTable = useCallback<
    DiagnosticEdition['renderIndicateurTable']
  >(
    (props) => (
      <EditableDiagnosticIndicateurValeursTable
        demarcheId={demarcheId}
        {...props}
      />
    ),
    [demarcheId]
  );

  return useMemo(
    () => ({
      renderIndicateurTable,
      vulnerabilite: {
        autosaveStatus: vulnerabiliteAutosaveStatus,
        setLigne,
        addThematique,
        updateThematique,
        removeThematique,
      },
    }),
    [
      renderIndicateurTable,
      vulnerabiliteAutosaveStatus,
      setLigne,
      addThematique,
      updateThematique,
      removeThematique,
    ]
  );
};
