import type { DemarcheDocumentDefinition } from '@tet/domain/demarches';
import type { MenuAction } from '@tet/ui';
import type { ReactNode } from 'react';

export type DemarcheDocumentFollowUpChoice = { followUp: boolean };

export type DemarcheDocumentUploadSlotProps = {
  definition: DemarcheDocumentDefinition | null;
  label: string;
  dataTest: string;
  menuActions?: MenuAction[];
  menuDataTest?: string;
  onAddFichier: (
    fichierId: number,
    choice?: DemarcheDocumentFollowUpChoice
  ) => void;
};

export type RenderDemarcheDocumentUpload = (
  props: DemarcheDocumentUploadSlotProps
) => ReactNode;
