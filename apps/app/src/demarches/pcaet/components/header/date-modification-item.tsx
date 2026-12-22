import { RiPencilLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { MetadataItem } from '@/app/ui/metadata-line';
import { JSX } from 'react';

export const DateModificationItem = ({
  dateModification,
}: {
  dateModification: string;
}): JSX.Element => (
  <MetadataItem
    icon={<RiPencilLine />}
    label={appLabels.demarcheHeaderModifieLe}
    value={new Date(dateModification).toLocaleDateString('fr-FR')}
  />
);
