'use client';

import { useCorrigerStatutDemarchePcaet } from '@/app/demarches/pcaet/data/use-corriger-statut';
import { appLabels } from '@/app/labels/catalog';
import { Alert, Modal, ModalFooterOKCancel } from '@tet/ui';

export const CORRECTIONS_STATUT = {
  declarer_instruit_hors_plateforme: {
    label: appLabels.demarcheDeclarerInstruitHorsPlateforme,
    effets: appLabels.demarcheDeclarerInstruitHorsPlateformeEffets,
  },
  remettre_en_instruction: {
    label: appLabels.demarcheRemettreEnInstruction,
    effets: appLabels.demarcheRemettreEnInstructionEffets,
  },
} as const;

export type CorrectionStatut = keyof typeof CORRECTIONS_STATUT;

export const CORRECTIONS_STATUT_TRANSITIONS = [
  'declarer_instruit_hors_plateforme',
  'remettre_en_instruction',
] as const satisfies readonly CorrectionStatut[];

type Props = {
  correction: CorrectionStatut;
  demarche: { id: number; collectiviteId: number };
  onClose: () => void;
};

export const CorrigerStatutModal = ({
  correction,
  demarche,
  onClose,
}: Props) => {
  const { mutate, isPending } = useCorrigerStatutDemarchePcaet()[correction];
  const { label, effets } = CORRECTIONS_STATUT[correction];

  return (
    <Modal
      size="sm"
      dataTest="demarches.pcaet.corriger-statut"
      openState={{ isOpen: true, setIsOpen: onClose }}
      render={() => (
        <Alert
          title={label}
          description={
            <ul className="mb-0 list-disc pl-4">
              {effets.map((effet) => (
                <li key={effet}>{effet}</li>
              ))}
            </ul>
          }
          state="warning"
          className="mt-4 py-2"
        />
      )}
      renderFooter={() => (
        <ModalFooterOKCancel
          btnCancelProps={{
            dataTest: 'demarches.pcaet.corriger-statut.annuler-button',
            onClick: onClose,
          }}
          btnOKProps={{
            dataTest: 'demarches.pcaet.corriger-statut.confirmer-button',
            children: appLabels.confirmer,
            disabled: isPending,
            onClick: () =>
              mutate(
                {
                  collectiviteId: demarche.collectiviteId,
                  demarcheId: demarche.id,
                },
                { onSettled: onClose }
              ),
          }}
        />
      )}
    />
  );
};
