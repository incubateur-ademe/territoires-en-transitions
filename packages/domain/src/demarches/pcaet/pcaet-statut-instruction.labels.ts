import type { PcaetStatutInstruction } from './pcaet-statut-instruction.rules';

/**
 * Les libellés du statut d'instruction, partagés par l'écran de suivi et le
 * classeur multi-dépôts : un même dossier se lit pareil des deux côtés.
 *
 * « Adopté » plutôt que « Publié » : côté service de l'État, ce qui compte est
 * l'acte de la collectivité, pas la mise en ligne.
 */
export const PCAET_STATUT_INSTRUCTION_LABELS = {
  aucun_depot: 'Aucune élaboration',
  en_elaboration: 'En élaboration',
  depot_hors_plateforme: 'Instruit hors plateforme',
  en_instruction: 'En instruction',
  pas_d_avis_depose: 'Pas d’avis déposé',
  instruit: 'Instruit',
  adopte: 'Adopté',
  archive: 'Archivé',
} as const satisfies Record<PcaetStatutInstruction, string>;

/** « En instruction » pour le service qui rend l'avis : c'est à lui d'agir. */
export const PCAET_STATUT_INSTRUCTION_A_INSTRUIRE_LABEL = 'Soumis pour avis';

/**
 * Le libellé d'un statut.
 *
 * Le même pour tous les services, à une exception près : un dossier en
 * instruction se dit « Soumis pour avis » au service qui rend l'avis, et reste
 * « En instruction » pour celui qui ne fait que le suivre — comme l'état de
 * saisine sur l'écran du dossier.
 */
export const statutInstructionLabel = (
  statut: PcaetStatutInstruction,
  { deposeAvis }: { deposeAvis: boolean }
): string =>
  statut === 'en_instruction' && deposeAvis
    ? PCAET_STATUT_INSTRUCTION_A_INSTRUIRE_LABEL
    : PCAET_STATUT_INSTRUCTION_LABELS[statut];
