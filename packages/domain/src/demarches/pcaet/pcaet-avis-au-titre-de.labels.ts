import type { PcaetAvisAuTitreDe } from './pcaet-avis-au-titre-de.enum.schema';

export const PCAET_AVIS_AU_TITRE_DE_LABELS = {
  prefet_region: 'Préfet de région',
  president_region: 'Président du conseil régional',
} as const satisfies Record<PcaetAvisAuTitreDe, string>;
