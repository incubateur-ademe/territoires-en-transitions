'use client';

import { RiUserStarLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import ReferentsDropdown from '@/app/referentiels/tableau-de-bord/referents/ReferentsDropdown';
import { MetadataItem } from '@/app/ui/metadata-line';
import { InlineEditWrapper } from '@tet/ui';
import { ReactElement, useState } from 'react';
import { useConseillerReferent } from './use-conseiller-referent';

export const ConseillerReferentItem = ({
  hideSeparator,
}: {
  hideSeparator?: boolean;
}): ReactElement => {
  const {
    membres,
    referents,
    areMembresLoading,
    isReadOnly,
    isMutating,
    saveConseillers,
  } = useConseillerReferent();

  const [isOpen, setIsOpen] = useState(false);

  const names = referents
    .map((membre) => [membre.prenom, membre.nom].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(', ');

  const isInteractive = !isReadOnly;

  return (
    <InlineEditWrapper
      disabled={!isInteractive || isMutating}
      openState={{ isOpen, setIsOpen }}
      renderOnEdit={({ openState }) => (
        <ReferentsDropdown
          buttonClassName="border-none"
          membres={membres}
          onChange={({ values }) => saveConseillers((values ?? []).map(String))}
          openState={openState}
        />
      )}
    >
      <MetadataItem
        interactive={isInteractive}
        hideSeparator={hideSeparator}
        icon={<RiUserStarLine />}
        label={appLabels.membreTeteFonctionConseiller}
        value={
          areMembresLoading
            ? appLabels.chargement
            : names || <i>{appLabels.nonRenseigne}</i>
        }
      />
    </InlineEditWrapper>
  );
};
