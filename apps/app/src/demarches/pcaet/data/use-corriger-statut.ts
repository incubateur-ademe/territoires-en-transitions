'use client';

import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';

/**
 * Corrections de statut d'un super admin. Tout le dépôt PCAET se relit : le
 * statut change aussi ce que voient les services instructeurs.
 */
export const useCorrigerStatutDemarchePcaet = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: trpc.demarches.pcaet.pathKey() });

  const declarerInstruitHorsPlateforme = useMutation(
    trpc.demarches.pcaet.declarerInstruitHorsPlateforme.mutationOptions({
      onSuccess,
      meta: { success: appLabels.demarcheDeclarerInstruitHorsPlateformeSucces },
    })
  );
  const remettreEnInstruction = useMutation(
    trpc.demarches.pcaet.remettreEnInstruction.mutationOptions({
      onSuccess,
      meta: { success: appLabels.demarcheRemettreEnInstructionSucces },
    })
  );

  return {
    declarer_instruit_hors_plateforme: declarerInstruitHorsPlateforme,
    remettre_en_instruction: remettreEnInstruction,
  };
};
