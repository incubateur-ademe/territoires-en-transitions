'use client';

import { toFileConstraints } from '@/app/collectivites/documents/upload/constants';
import {
  resolveDemarcheDocumentFilesConfig,
  type DemarcheDocumentDefinition,
  type DemarcheDocumentsConfig,
  type DemarcheType,
} from '@tet/domain/demarches';
import type { RenderDemarcheDocumentUpload } from '@tet/views';
import {
  DemarcheDocumentUploadButton,
  DemarcheDocumentUploadSplitButton,
  type DemarcheDocumentUploadOptions,
} from './document-upload.button';

export const makeRenderDemarcheDocumentUpload = ({
  demarcheType,
  config,
  uploadOptionsByDocumentId,
}: {
  demarcheType: DemarcheType;
  config: DemarcheDocumentsConfig;
  uploadOptionsByDocumentId?: Partial<
    Record<string, DemarcheDocumentUploadOptions>
  >;
}): RenderDemarcheDocumentUpload => {
  const fileConstraintsOf = (definition: DemarcheDocumentDefinition | null) =>
    definition && (definition.formatsAutorises || definition.mimeTypesAutorises)
      ? toFileConstraints(
          resolveDemarcheDocumentFilesConfig(config, definition)
        )
      : toFileConstraints(config);

  const renderUpload: RenderDemarcheDocumentUpload = ({
    definition,
    label,
    dataTest,
    menuActions,
    menuDataTest,
    onAddFichier,
  }) => {
    const uploadProps = {
      demarcheType,
      fileConstraints: fileConstraintsOf(definition),
      uploadOptions: definition
        ? uploadOptionsByDocumentId?.[definition.id]
        : undefined,
      label,
      dataTest,
      onAddFichier,
    };
    return menuActions ? (
      <DemarcheDocumentUploadSplitButton
        {...uploadProps}
        menuActions={menuActions}
        menuDataTest={menuDataTest}
      />
    ) : (
      <DemarcheDocumentUploadButton {...uploadProps} variant="outlined" />
    );
  };

  return renderUpload;
};
