import { appLabels } from '@/app/labels/catalog';
import { ENV } from '@tet/api/environmentVariables';
import { areAllFeatureFlagsEnabled } from '@tet/domain/utils';
import type { ApiSurvey } from '@tet/ui';
import { useState, useSyncExternalStore } from 'react';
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

const STORAGE_KEY = 'plans.suivi.indicateurs-objectifs.avis-repondu';

const hasRepondu = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return true;
  }
};

const markAsRepondu = () => {
  try {
    localStorage.setItem(STORAGE_KEY, new Date().toISOString());
  } catch {
    // stockage indisponible : la demande reviendra à la prochaine visite
  }
};

// une réponse donnée dans un autre onglet vaut aussi ici
const subscribeStorage = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

/**
 * La demande d'avis revient à chaque visite, jusqu'à une réponse ou une
 * fermeture. Le pouce suffit : une autre demande ferait un second avis.
 */
export function useIndicateursObjectifsAvis() {
  // sans localStorage, le rendu serveur ne montre pas la demande
  const isRepondu = useSyncExternalStore(
    subscribeStorage,
    hasRepondu,
    () => true
  );
  // une réponse en cours garde le formulaire ouvert jusqu'à sa fermeture
  const [etat, setEtat] = useState<'en-attente' | 'en-reponse' | 'ferme'>(
    'en-attente'
  );
  const isEligible =
    AVIS_SURVEY !== null || areAllFeatureFlagsEnabled(ENV.application_env);

  return {
    isOpen:
      isEligible && etat !== 'ferme' && (etat === 'en-reponse' || !isRepondu),
    onAnswered: () => {
      setEtat('en-reponse');
      markAsRepondu();
    },
    onClose: () => {
      markAsRepondu();
      setEtat('ferme');
    },
  };
}
