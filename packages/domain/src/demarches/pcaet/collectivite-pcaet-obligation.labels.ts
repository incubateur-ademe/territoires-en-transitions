import type { CollectivitePcaetObligation } from './collectivite-pcaet-obligation.enum.schema';

/**
 * Les libellés de l'obligation PCAET, partagés par l'écran et le classeur
 * multi-dépôts.
 */
export const COLLECTIVITE_PCAET_OBLIGATION_LABELS = {
  obligatoire: 'Obligatoire',
  volontaire: 'Volontaire',
  non_oblige: 'Non obligé',
} as const satisfies Record<CollectivitePcaetObligation, string>;
