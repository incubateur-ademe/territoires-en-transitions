import { RiFileTextLine } from '@remixicon/react';
import { MissingFileBadge } from '@/app/collectivites/documents/bibliotheque/missing-file.badge';
import { Icon } from '@tet/ui';
import { ReactElement, ReactNode } from 'react';

type DocumentLineProps = {
  documentTitle: string | null;
  isMissing: boolean;
  children: ReactNode;
};

export const DocumentLine = ({
  documentTitle,
  isMissing,
  children,
}: DocumentLineProps): ReactElement => (
  <div className="flex items-center gap-2 text-sm text-grey-9">
    {isMissing ? (
      <MissingFileBadge />
    ) : (
      <Icon
        icon={<RiFileTextLine />}
        size="sm"
        className="shrink-0 text-grey-7"
      />
    )}
    <span
      className="min-w-0 flex-1 truncate font-medium"
      title={documentTitle ?? undefined}
    >
      {documentTitle}
    </span>
    <div className="flex shrink-0 items-center gap-1">{children}</div>
  </div>
);
