import { appLabels } from '@/app/labels/catalog';
import { Alert, Modal, ModalFooterOKCancel, RadioButton } from '@tet/ui';
import { OpenState } from '@tet/ui/utils/types';
import { useState } from 'react';
import type { SousIndicateursOnDelete } from './use-delete-indicateur';

type SousIndicateursChoice = SousIndicateursOnDelete;

type Props = {
  titre: string;
  enfantsCount: number;
  openState: OpenState;
  onConfirm: (sousIndicateurs: SousIndicateursChoice) => void;
};

const CHOICES: ReadonlyArray<{
  value: SousIndicateursChoice;
  label: string;
}> = [
  {
    value: 'conserver',
    label: appLabels.indicateurSuppressionParentConserver,
  },
  {
    value: 'supprimer',
    label: appLabels.indicateurSuppressionParentSupprimer,
  },
];

export const DeleteIndicateurConfirmationModal = ({
  titre,
  enfantsCount,
  openState,
  onConfirm,
}: Props) => {
  const [choice, setChoice] = useState<SousIndicateursChoice>('conserver');

  return (
    <Modal
      openState={openState}
      title={appLabels.suppressionIndicateur}
      subTitle={titre}
      render={() =>
        enfantsCount > 0 ? (
          <div className="flex flex-col gap-4">
            <Alert
              state="warning"
              title={appLabels.indicateurSuppressionParentTitre}
              description={appLabels.indicateurSuppressionParentSousIndicateurs(
                { count: enfantsCount }
              )}
            />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-medium">
                {appLabels.indicateurSuppressionParentChoix}
              </legend>
              {CHOICES.map(({ value, label }) => (
                <RadioButton
                  key={value}
                  name="sous-indicateurs"
                  value={value}
                  label={label}
                  checked={choice === value}
                  onChange={() => setChoice(value)}
                />
              ))}
            </fieldset>
          </div>
        ) : (
          <p className="mb-0">{appLabels.suppressionIndicateurDescription}</p>
        )
      }
      renderFooter={({ close }) => (
        <ModalFooterOKCancel
          btnCancelProps={{
            onClick: () => close(),
          }}
          btnOKProps={{
            'aria-label': appLabels.supprimer,
            children: appLabels.supprimer,
            onClick: () => {
              onConfirm(choice);
              close();
            },
          }}
        />
      )}
    />
  );
};
