import { appLabels } from '@/app/labels/catalog';
import { ENV } from '@tet/api/environmentVariables';
import { areAllFeatureFlagsEnabled } from '@tet/domain/utils';
import type { ApiSurvey } from '@tet/ui';
import { useEffect, useState } from 'react';
import type { AvisQuestionIds } from './indicateurs-objectifs.avis';

/**
 * À remplir une fois le sondage « API » créé dans PostHog : son identifiant et
 * ceux de ses trois questions. D'ici là, il ne s'affiche qu'en dev et preview,
 * sans rien envoyer.
 */
const SURVEY_ID: string | null = null;
export const AVIS_QUESTION_IDS: AvisQuestionIds = {
  utile: 'utile',
  note: 'note',
  commentaire: 'commentaire',
};

export const AVIS_SURVEY: ApiSurvey | null = SURVEY_ID
  ? {
      id: SURVEY_ID,
      questions: [
        {
          id: AVIS_QUESTION_IDS.utile,
          question: appLabels.indicateursObjectifsAvisUtile,
        },
        {
          id: AVIS_QUESTION_IDS.note,
          question: appLabels.indicateursObjectifsAvisNote,
        },
        {
          id: AVIS_QUESTION_IDS.commentaire,
          question: appLabels.indicateursObjectifsAvisCommentaire,
        },
      ],
    }
  : null;

/** Le temps de lire les cartes avant d'en demander un avis. */
export const AVIS_DELAI_MS = 15_000;

const STORAGE_KEY = 'plans.suivi.indicateurs-objectifs.avis-vu';

const hasSeenAvis = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return true;
  }
};

const markAvisAsSeen = () => {
  try {
    localStorage.setItem(STORAGE_KEY, new Date().toISOString());
  } catch {
    // stockage indisponible : la demande ne s'est pas ouverte
  }
};

/**
 * Affiche la demande d'avis une seule fois par navigateur, après
 * `AVIS_DELAI_MS` passées sur le bloc. Sans carte affichée, il n'y a pas de
 * présentation à juger : la demande attend, ou se masque.
 */
export function useIndicateursObjectifsAvis({
  isVisible,
  hasCartes,
}: {
  isVisible: boolean;
  hasCartes: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isEligible =
    AVIS_SURVEY !== null || areAllFeatureFlagsEnabled(ENV.application_env);

  useEffect(() => {
    if (!isVisible || !hasCartes || !isEligible || hasSeenAvis()) {
      return;
    }
    const timer = setTimeout(() => setIsOpen(true), AVIS_DELAI_MS);
    return () => clearTimeout(timer);
  }, [isVisible, hasCartes, isEligible]);

  return {
    isOpen: isOpen && isEligible && hasCartes,
    onShown: markAvisAsSeen,
    onClose: () => {
      // refermée en bas d'écran, la demande n'a pas forcément compté comme vue
      markAvisAsSeen();
      setIsOpen(false);
    },
  };
}
