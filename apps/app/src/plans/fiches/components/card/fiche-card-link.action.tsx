import { RiLink, RiLinkUnlink } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { Button } from '@tet/ui';
import { JSX } from 'react';

export const FicheCardLinkAction = ({
  isLinked,
  onToggle,
}: {
  isLinked: boolean;
  onToggle: () => void;
}): JSX.Element => (
  <Button
    icon={isLinked ? <RiLinkUnlink /> : <RiLink />}
    title={isLinked ? appLabels.dissocierAction : appLabels.lierLAction}
    variant="grey"
    size="xs"
    onClick={onToggle}
  />
);
