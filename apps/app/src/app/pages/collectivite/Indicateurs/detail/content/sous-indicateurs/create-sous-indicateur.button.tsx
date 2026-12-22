'use client';

import { RiAddLine } from '@remixicon/react';
import { findFreeProvisionalNumero } from '@/app/indicateurs/sous-indicateurs/sous-indicateur-provisional-numero.rules';
import { appLabels } from '@/app/labels/catalog';
import { Button } from '@tet/ui';
import type { JSX } from 'react';
import { useIndicateurSousIndicateursTable } from '../../context/indicateur-sous-indicateurs-table.context';

type Props = {
  parentId: number;
  siblingLabels: readonly string[];
  onCreated?: (indicateurId: number) => void;
  variant?: 'primary' | 'outlined';
  size?: 'xs' | 'sm';
};

const toProvisionalLabel = (numero: number): string =>
  appLabels.indicateurSousIndicateurNomProvisoire({ numero });

const toCreateInput = ({
  parentId,
  siblingLabels,
}: Pick<Props, 'parentId' | 'siblingLabels'>) => {
  const numero = findFreeProvisionalNumero({
    siblingLabels,
    toProvisionalLabel,
  });
  const isFirstSousIndicateur = siblingLabels.length === 0;
  return {
    parentId,
    titre: toProvisionalLabel(numero),
    ...(isFirstSousIndicateur && {
      titreSecondSousIndicateur: toProvisionalLabel(numero + 1),
    }),
  };
};

export const CreateSousIndicateurButton = ({
  parentId,
  siblingLabels,
  onCreated,
  variant = 'outlined',
  size = 'sm',
}: Props): JSX.Element => {
  const { useCreateSousIndicateur } = useIndicateurSousIndicateursTable();
  const createSousIndicateur = useCreateSousIndicateur();

  return (
    <Button
      variant={variant}
      size={size}
      icon={<RiAddLine />}
      onClick={() =>
        createSousIndicateur(
          toCreateInput({ parentId, siblingLabels }),
          onCreated ? { onCreated } : undefined
        )
      }
    >
      {appLabels.indicateurCreerSousIndicateur}
    </Button>
  );
};
