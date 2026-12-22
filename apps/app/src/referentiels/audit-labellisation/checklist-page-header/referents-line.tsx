'use client';

import { RiGovernmentLine, RiUserLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { MetadataLine } from '@/app/ui/metadata-line';
import { RoleKey } from '@tet/domain/referentiels';
import { IconValue } from '@tet/ui';
import { ReactElement } from 'react';
import { RoleMesures } from '../checklist-view-model';
import { ConseillerReferentItem } from './conseiller-referent.item';
import { RoleMesureItem } from './role-mesure.item';

type RoleConfig = {
  key: RoleKey;
  icon: IconValue;
  label: (params: { count: number }) => string;
};

const ROLE_CONFIGS: RoleConfig[] = [
  {
    key: 'eluReferent',
    icon: <RiGovernmentLine />,
    label: ({ count }) =>
      count > 1 ? appLabels.personneElue({ count }) : appLabels.personneElue(),
  },
  {
    key: 'referentTechnique',
    icon: <RiUserLine />,
    label: ({ count }) =>
      count > 1
        ? appLabels.referentTechnique({ count })
        : appLabels.referentTechnique(),
  },
];

export const ReferentsLine = ({
  roleMesures,
}: {
  roleMesures: RoleMesures | null;
}): ReactElement => {
  const visibleRoles = ROLE_CONFIGS.map((config) => ({
    config,
    mesure: roleMesures?.[config.key],
  })).filter(
    (
      entry
    ): entry is {
      config: RoleConfig;
      mesure: NonNullable<typeof entry.mesure>;
    } => entry.mesure != null
  );

  return (
    <MetadataLine>
      {visibleRoles.map(({ config, mesure }) => (
        <RoleMesureItem
          key={config.key}
          actionId={mesure.actionId}
          icon={config.icon}
          label={config.label}
        />
      ))}
      <ConseillerReferentItem hideSeparator />
    </MetadataLine>
  );
};
