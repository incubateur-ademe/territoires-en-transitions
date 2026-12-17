import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';
import type {
  ApplyTransitionResult,
  DemarchePcaetGuardId,
} from '@tet/domain/demarches';

/**
 * Erreurs communes aux opérations de transition. Chacune les reprend dans son
 * propre enum : le contrat d'erreur reste lisible route par route.
 */
export const demarchePcaetTransitionErrors = [
  'DEMARCHE_PCAET_NOT_FOUND',
  'TRANSITION_NOT_ALLOWED',
  'NON_PILOTE',
  'NON_SUPER_ADMIN',
  'DOSSIER_INCOMPLET',
  'AVIS_NON_TOUS_RENDUS',
  'DELAI_AVIS_NON_ECOULE',
  'PCAET_SUIVANT_NON_ADOPTE',
  'DOCUMENTS_AVAL_INCOMPLETS',
] as const;

export type DemarchePcaetTransitionError =
  (typeof demarchePcaetTransitionErrors)[number];

/**
 * Le code HTTP de chaque cause, et rien de plus : le libellé affiché est celui
 * du catalogue de l'app, qui reçoit ce code dans `data.errorKey`.
 *
 * `NonNullable` parce que les opérations le **composent** avec leurs propres
 * causes : sans lui, le champ étant optionnel dans la config, chaque clé
 * reprise par diffusion redeviendrait facultative et le `Record` complet ne
 * serait plus satisfait.
 */
export const demarchePcaetTransitionErrorConfig: NonNullable<
  TrpcErrorHandlerConfig<DemarchePcaetTransitionError>['specificErrors']
> =
  {
    DEMARCHE_PCAET_NOT_FOUND: { code: 'NOT_FOUND' },
    // La transition ne part pas du statut courant : un conflit d'état, pas une
    // condition non remplie.
    TRANSITION_NOT_ALLOWED: { code: 'CONFLICT' },
    NON_PILOTE: { code: 'FORBIDDEN' },
    NON_SUPER_ADMIN: { code: 'FORBIDDEN' },
    DOSSIER_INCOMPLET: { code: 'PRECONDITION_FAILED' },
    AVIS_NON_TOUS_RENDUS: { code: 'PRECONDITION_FAILED' },
    DELAI_AVIS_NON_ECOULE: { code: 'PRECONDITION_FAILED' },
    PCAET_SUIVANT_NON_ADOPTE: { code: 'PRECONDITION_FAILED' },
    DOCUMENTS_AVAL_INCOMPLETS: { code: 'PRECONDITION_FAILED' },
  };

export const DemarchePcaetTransitionErrorEnum = createErrorsEnum(
  demarchePcaetTransitionErrors
);

/** Un refus, une cause : chaque guard porte le message qui l'explique. */
const GUARD_ERRORS = {
  estPilote: 'NON_PILOTE',
  estSuperAdmin: 'NON_SUPER_ADMIN',
  dossierComplet: 'DOSSIER_INCOMPLET',
  avisTousRendus: 'AVIS_NON_TOUS_RENDUS',
  delaiAvisEcoule: 'DELAI_AVIS_NON_ECOULE',
  pcaetSuivantAdopte: 'PCAET_SUIVANT_NON_ADOPTE',
  documentsAvalComplets: 'DOCUMENTS_AVAL_INCOMPLETS',
} as const satisfies Record<DemarchePcaetGuardId, DemarchePcaetTransitionError>;

/**
 * Traduit le refus du workflow en code d'erreur. L'ordre des guards dans la
 * définition de la transition fixe la priorité du message : « vous n'êtes pas
 * pilote » passe avant « le dossier est incomplet ».
 */
export const toDemarchePcaetTransitionError = (
  result: Extract<ApplyTransitionResult, { success: false }>
): DemarchePcaetTransitionError | 'SERVER_ERROR' => {
  if (result.error === 'TRANSITION_NOT_ALLOWED') {
    return 'TRANSITION_NOT_ALLOWED';
  }
  const [firstBlocking] = result.blockedBy;
  return firstBlocking ? GUARD_ERRORS[firstBlocking] : 'SERVER_ERROR';
};
