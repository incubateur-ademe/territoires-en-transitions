import { appLabels } from '@/app/labels/catalog';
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

/** Affiche la demande d'avis une seule fois par navigateur. */
export function useIndicateursObjectifsAvis({
  isVisible,
  isInExperiment,
  isLectureForcee,
}: {
  isVisible: boolean;
  isInExperiment: boolean;
  isLectureForcee: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isEligible =
    isInExperiment && (AVIS_SURVEY !== null || isLectureForcee);

  useEffect(() => {
    if (!isVisible || !isEligible || hasSeenAvis()) {
      return;
    }
    const timer = setTimeout(() => setIsOpen(true), AVIS_DELAI_MS);
    return () => clearTimeout(timer);
  }, [isVisible, isEligible]);

  return {
    isOpen: isOpen && isEligible,
    onShown: markAvisAsSeen,
    onClose: () => {
      // refermée en bas d'écran, la demande n'a pas forcément compté comme vue
      markAvisAsSeen();
      setIsOpen(false);
    },
  };
}
