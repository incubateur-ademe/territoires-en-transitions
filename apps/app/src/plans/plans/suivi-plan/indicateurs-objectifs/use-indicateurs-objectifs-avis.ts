import { appLabels } from '@/app/labels/catalog';
import { ENV } from '@tet/api/environmentVariables';
import { areAllFeatureFlagsEnabled } from '@tet/domain/utils';
import type { ApiSurvey } from '@tet/ui';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type {
  AvisBrouillon,
  AvisQuestionIds,
} from './indicateurs-objectifs.avis';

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

// réponses en cours, pour les retrouver après un rechargement de la page
const BROUILLON_KEY = 'plans.suivi.indicateurs-objectifs.avis-brouillon';

const getBrouillonRaw = () => {
  try {
    return localStorage.getItem(BROUILLON_KEY);
  } catch {
    return null;
  }
};

const parseBrouillon = (raw: string | null): AvisBrouillon | null => {
  if (!raw) {
    return null;
  }
  try {
    const value = JSON.parse(raw);
    return typeof value?.submissionId === 'string' &&
      typeof value?.utile === 'string'
      ? {
          submissionId: value.submissionId,
          utile: value.utile,
          note: typeof value.note === 'number' ? value.note : null,
          commentaire:
            typeof value.commentaire === 'string' ? value.commentaire : '',
        }
      : null;
  } catch {
    return null;
  }
};

const saveBrouillon = (brouillon: AvisBrouillon) => {
  try {
    localStorage.setItem(BROUILLON_KEY, JSON.stringify(brouillon));
  } catch {
    // stockage indisponible : le brouillon sera perdu au rechargement
  }
};

const removeBrouillon = () => {
  try {
    localStorage.removeItem(BROUILLON_KEY);
  } catch {
    // rien à effacer
  }
};

// une réponse donnée dans un autre onglet vaut aussi ici
const subscribeStorage = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};

/**
 * La demande d'avis revient à chaque visite, jusqu'à une réponse ou une
 * fermeture. Le pouce suffit : une autre demande ferait un second avis. Une
 * réponse commencée puis interrompue revient avec son brouillon jusqu'à
 * l'envoi ou la fermeture.
 */
export function useIndicateursObjectifsAvis() {
  // sans localStorage, le rendu serveur ne montre pas la demande
  const isRepondu = useSyncExternalStore(
    subscribeStorage,
    hasRepondu,
    () => true
  );
  const brouillonRaw = useSyncExternalStore(
    subscribeStorage,
    getBrouillonRaw,
    () => null
  );
  const brouillon = useMemo(() => parseBrouillon(brouillonRaw), [brouillonRaw]);
  // une réponse en cours garde le formulaire ouvert jusqu'à sa fermeture
  const [etat, setEtat] = useState<'en-attente' | 'en-reponse' | 'ferme'>(
    'en-attente'
  );
  // ouvert sur un brouillon repris, et non sur la première question
  const isBrouillonRepris = useRef(false);
  useEffect(() => {
    isBrouillonRepris.current = isRepondu && brouillon !== null;
  });
  // une réponse donnée dans un autre onglet masque la demande restée à la
  // première question ici, même si son brouillon arrive ensuite ; un brouillon
  // repris reste ouvert
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === STORAGE_KEY &&
        event.newValue !== null &&
        !isBrouillonRepris.current
      ) {
        setEtat((current) => (current === 'en-attente' ? 'ferme' : current));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const isEligible =
    AVIS_SURVEY !== null || areAllFeatureFlagsEnabled(ENV.application_env);

  return {
    isOpen:
      isEligible &&
      etat !== 'ferme' &&
      (etat === 'en-reponse' || !isRepondu || brouillon !== null),
    brouillon,
    onChange: (brouillon: AvisBrouillon) => {
      setEtat('en-reponse');
      markAsRepondu();
      saveBrouillon(brouillon);
    },
    onSent: removeBrouillon,
    onClose: () => {
      markAsRepondu();
      removeBrouillon();
      setEtat('ferme');
    },
  };
}
