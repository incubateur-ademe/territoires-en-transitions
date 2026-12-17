'use client';

import { appLabels } from '@/app/labels/catalog';
import {
  pcaetAvancementStatusLabels,
  pcaetAvancementStatusValues,
  type PcaetAvancementStatus,
} from '@tet/domain/demarches';
import { Badge, Select, TableCell } from '@tet/ui';

type Props = {
  status: PcaetAvancementStatus | null;
  canEdit: boolean;
  onChange: (status: PcaetAvancementStatus) => void;
};

const options = pcaetAvancementStatusValues.map((value) => ({
  value,
  label: pcaetAvancementStatusLabels[value],
}));

export const CartographieStatutDeclareCell = ({
  status,
  canEdit,
  onChange,
}: Props) => (
  <TableCell
    canEdit={canEdit}
    placeholder={appLabels.cartographiePcaetChoisirStatut}
    edit={{
      renderOnEdit: ({ openState }) => (
        <div className="w-72">
          <Select
            dataTest="demarches.cartographie-pcaet.statut-declare"
            options={options}
            values={status ?? undefined}
            onChange={(value) => {
              if (value) onChange(value as PcaetAvancementStatus);
              openState.setIsOpen(false);
            }}
            openState={openState}
            inlineEdit
          />
        </div>
      ),
    }}
  >
    {status && (
      <Badge
        variant="info"
        size="sm"
        title={pcaetAvancementStatusLabels[status]}
      />
    )}
  </TableCell>
);
