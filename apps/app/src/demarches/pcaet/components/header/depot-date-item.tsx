import { RiCalendarCheckLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { MetadataItem } from '@/app/ui/metadata-line';
import { JSX } from 'react';

export const DepotDateItem = ({
  dateCreation,
}: {
  dateCreation: string;
}): JSX.Element => (
  <MetadataItem
    icon={<RiCalendarCheckLine />}
    label={appLabels.demarcheHeaderDemarcheCreatedAt}
    value={new Date(dateCreation).toLocaleDateString('fr-FR')}
  />
);
