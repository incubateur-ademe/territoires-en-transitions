import type { StepStates } from '@tet/backend/plans/ai-plan-import/pipeline/pipeline-step-states';
import { ELECTRIFICATION_SOURCE_ID } from '@tet/domain/indicateurs';
import { electrificationFichesDocument } from './electrification-fiches-document.config';

/** Libellés du compte rendu ; les champs du canevas gardent leur définition d'origine. */
export const electrificationImportLabels = {
  entities: {
    action: 'Action',
    engagement: 'Engagement',
    indicateur: 'Indicateur',
    sousAction: 'Sous-action',
    axe: electrificationFichesDocument.fields.axe.label,
    sousAxe: 'Sous-axe',
  },
  fields: {
    reference: 'Code ou URL',
    periodicite: 'Périodicité',
  },
} as const;

/** Étapes réellement exécutées, dès l'admission et à chaque reprise. */
export const electrificationImportStepStates = {
  reading: 'pending',
  extraction: 'pending',
  scouting: 'skipped',
  hierarchy: 'skipped',
  scoring: 'skipped',
  consolidation: 'skipped',
  enrichment: 'skipped',
  secteurs: 'skipped',
  qualitativeReview: 'skipped',
} as const satisfies StepStates;

export const electrificationIndicateurSource = {
  id: ELECTRIFICATION_SOURCE_ID,
  libelle: '100 territoires d’électrification',
};

export const electrificationIndicateurMetadonnee = {
  nomDonnees: 'Engagement pris dans votre convention',
};
