'use client';

import { RiDownloadLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { Button } from '@tet/ui';
import { ReactElement } from 'react';
import { useDownloadDocument } from '@/app/collectivites/documents/data/use-download-document';

export const DownloadPreuveButton = ({
  collectiviteId,
  fichierId,
}: {
  collectiviteId: number;
  fichierId: number;
}): ReactElement => {
  const { mutate: downloadDocument, isPending } = useDownloadDocument();

  return (
    <Button
      icon={<RiDownloadLine />}
      title={appLabels.telechargerFichier}
      onClick={() => downloadDocument({ collectiviteId, fichierId })}
      loading={isPending}
      disabled={isPending}
      size="xs"
      variant="grey"
    />
  );
};
