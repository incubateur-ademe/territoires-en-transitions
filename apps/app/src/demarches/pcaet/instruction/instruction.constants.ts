import { appLabels } from '@/app/labels/catalog';
import type { ColorVariant } from '@tet/design-tokens';
import {
  COLLECTIVITE_PCAET_OBLIGATION_LABELS,
  type CollectivitePcaetObligation,
  type PcaetDemandeAvisEtat,
  type PcaetStatutInstruction,
} from '@tet/domain/demarches';

/**
 * Le libellé d'un statut, celui du domaine : le classeur multi-dépôts le
 * partage, un dossier s'y lit comme à l'écran.
 */
export { statutInstructionLabel } from '@tet/domain/demarches';

/**
 * Les couleurs suivent le sens et non le cycle : ce qui appelle une action est
 * en `warning`, ce qui est acquis en `success`. Les dépôts encore en chantier
 * sont en `info` — ils informent sans rien réclamer — et les lignes qui ne
 * demandent plus rien restent grises, un avis non déposé compris.
 */
export const STATUT_INSTRUCTION_VARIANTS: Record<
  PcaetStatutInstruction,
  ColorVariant
> = {
  aucun_depot: 'grey',
  en_elaboration: 'info',
  // Vert comme « instruit » : l'avis a été rendu, hors plateforme.
  depot_hors_plateforme: 'success',
  en_instruction: 'warning',
  pas_d_avis_depose: 'grey',
  instruit: 'success',
  adopte: 'success',
  archive: 'grey',
};

export const OBLIGATION_LABELS: Record<CollectivitePcaetObligation, string> =
  COLLECTIVITE_PCAET_OBLIGATION_LABELS;

/**
 * Seule l'obligation ressort, en `info` et non en `error` : une exigence
 * réglementaire n'est pas une anomalie.
 */
export const OBLIGATION_VARIANTS: Record<
  CollectivitePcaetObligation,
  ColorVariant
> = {
  obligatoire: 'info',
  volontaire: 'grey',
  non_oblige: 'grey',
};

/**
 * L'état d'une saisine, pour l'écran d'un dossier.
 *
 * Coexiste volontairement avec le statut de la liste, et ne s'y substitue pas :
 * un dossier ouvert a forcément été transmis, si bien que « Aucun dépôt », « En
 * élaboration » et « En révision » n'y veulent rien dire. La liste parle du
 * territoire d'un service, cet écran d'une saisine.
 */
const DEMANDE_AVIS_ETAT_LABELS: Record<PcaetDemandeAvisEtat, string> = {
  a_traiter: appLabels.instructionEtatATraiter,
  brouillon_en_cours: appLabels.instructionEtatBrouillonEnCours,
  avis_rendu: appLabels.instructionEtatAvisRendu,
  delai_ecoule: appLabels.instructionEtatDelaiEcoule,
  clos: appLabels.instructionEtatClos,
};

export const demandeAvisEtatLabel = (
  etat: PcaetDemandeAvisEtat,
  { deposeAvis }: { deposeAvis: boolean }
): string =>
  etat === 'a_traiter' && !deposeAvis
    ? appLabels.instructionEtatInstructionEnCours
    : DEMANDE_AVIS_ETAT_LABELS[etat];

export const DEMANDE_AVIS_ETAT_VARIANTS: Record<
  PcaetDemandeAvisEtat,
  ColorVariant
> = {
  a_traiter: 'warning',
  brouillon_en_cours: 'info',
  avis_rendu: 'success',
  delai_ecoule: 'grey',
  clos: 'grey',
};
