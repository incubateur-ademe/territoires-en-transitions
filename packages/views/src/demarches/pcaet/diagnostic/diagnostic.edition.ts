import type {
  DemarchePcaetVulnerabiliteHorizon,
  DemarchePcaetVulnerabiliteNiveau,
} from '@tet/domain/demarches';
import type { AutosaveStatus } from '@tet/ui';
import type { ReactNode } from 'react';
import type { DiagnosticIndicateurValeurInput } from './indicateurs-grid/diagnostic-indicateur-table.adapter';
import type { DiagnosticIndicateurValeursTableProps } from './indicateurs-grid/diagnostic.indicateur-valeurs.table';

export type DiagnosticIndicateurTableEdition = {
  autosaveStatus: AutosaveStatus;
  updateIndicateurValeurs: (input: {
    valeurs: DiagnosticIndicateurValeurInput[];
  }) => Promise<unknown>;
  setIndicateurApplicable: (input: {
    indicateurId: number;
    isApplicable: boolean;
  }) => Promise<unknown>;
  setReferenceYear: (input: {
    indicateurIds: number[];
    fromYear: number;
    toYear: number;
  }) => Promise<unknown>;
};

export type AddThematiqueFailure = 'THEMATIQUE_DEJA_EXISTANT' | 'AUTRE';

export type VulnerabiliteLigneInput = {
  thematiqueId: number;
  niveau?: {
    horizon: DemarchePcaetVulnerabiliteHorizon;
    valeur: DemarchePcaetVulnerabiliteNiveau | null;
  };
  objectifs2050?: string | null;
  objectifs2100?: string | null;
};

export type DiagnosticVulnerabiliteEdition = {
  autosaveStatus: AutosaveStatus;
  setLigne: (input: VulnerabiliteLigneInput) => void;
  addThematique: (
    label: string,
    parentId?: number
  ) => Promise<AddThematiqueFailure | null>;
  updateThematique: (thematiqueId: number, label: string) => void;
  removeThematique: (thematiqueId: number) => void;
};

export type DiagnosticEdition = {
  renderIndicateurTable: (
    props: Omit<DiagnosticIndicateurValeursTableProps, 'edition'>
  ) => ReactNode;
  vulnerabilite: DiagnosticVulnerabiliteEdition;
};
