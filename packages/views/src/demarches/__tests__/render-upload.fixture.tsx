import { Button, SplitButton } from '@tet/ui';
import type { RenderDemarcheDocumentUpload } from '../document-upload.slot';

export const renderTestUpload: RenderDemarcheDocumentUpload = ({
  label,
  dataTest,
  menuActions,
  menuDataTest,
}) =>
  menuActions ? (
    <SplitButton
      variant="outlined"
      size="xs"
      dataTest={dataTest}
      menuDataTest={menuDataTest}
      menuActions={menuActions}
    >
      {label}
    </SplitButton>
  ) : (
    <Button variant="outlined" size="xs" data-test={dataTest}>
      {label}
    </Button>
  );
