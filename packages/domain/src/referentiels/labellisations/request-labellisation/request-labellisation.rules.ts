import { LabellisationAudit } from '../labellisation-audit.schema';
import {
  LabellisationDemande,
  SujetDemande,
} from '../labellisation-demande.schema';
import {
  areExpectedDocumentsDeposited,
  getExpectedDocuments,
} from '../expected-documents/expected-documents.rule';
import { Etoile, EtoileEnum } from '../labellisation-etoile.enum.schema';
import { ParcoursLabellisationStatus } from '../parcours-labellisation-status.enum';
import {
  ConditionFichiers,
  ParcoursLabellisation,
} from '../parcours-labellisation.schema';
import { isReferentRoleDefined } from '../role-mesures/role-mesures';
import { getMaxRequestableStar } from '../requestable-star';
import {
  RequestLabellisationRulesErrors,
  RequestLabellisationRulesErrorsEnum,
} from './request-labellisation.rules-errors';

// détermine l'état consolidé du cycle
type DemandeEtOuAudit = {
  demande: Pick<LabellisationDemande, 'enCours'> | null;
  audit: Pick<LabellisationAudit, 'valide' | 'dateDebut' | 'dateFin'> | null;
};

export const getParcoursLabellisationStatus = (
  demandeEtOuAudit: DemandeEtOuAudit | null
): ParcoursLabellisationStatus => {
  if (!demandeEtOuAudit) {
    return 'non_demandee';
  }
  const { demande, audit } = demandeEtOuAudit;
  if (audit?.valide) {
    return 'audit_valide';
  }
  if (audit?.dateDebut && !audit?.valide) {
    return 'audit_en_cours';
  }
  if (demande && !demande.enCours) {
    return 'demande_envoyee';
  }
  return 'non_demandee';
};

export type ParcoursLabellisationForRequest = Pick<
  ParcoursLabellisation,
  | 'status'
  | 'completudeOk'
  | 'critereScore'
  | 'isCot'
  | 'etoiles'
  | 'labellisation'
  | 'preuvesObjets'
  | 'referentiel'
  | 'referentRolesDefined'
> & {
  conditionFichiers: Pick<ConditionFichiers, 'preuveNombre'>;
  criteresAction: Pick<
    ParcoursLabellisation['criteresAction'][number],
    'atteint' | 'actionId'
  >[];
};

export function canRequestAuditOrLabellisation(
  parcours: ParcoursLabellisationForRequest,
  sujet: SujetDemande,
  etoiles: Etoile | null,
  { allowLegacyDocuments = false }: { allowLegacyDocuments?: boolean } = {}
):
  | {
      canRequest: false;
      reason: RequestLabellisationRulesErrors;
    }
  | {
      canRequest: true;
      reason: null;
    } {
  if (sujet === 'cot' && etoiles !== null) {
    return {
      canRequest: false,
      reason:
        RequestLabellisationRulesErrorsEnum.ETOILE_NOT_ALLOWED_FOR_AUDIT_ONLY,
    };
  }

  if ((sujet === 'cot' || sujet === 'labellisation_cot') && !parcours.isCot) {
    return {
      canRequest: false,
      reason:
        RequestLabellisationRulesErrorsEnum.AUDIT_COT_NOT_ALLOWED_FOR_COLLECTIVITE_NOT_COT,
    };
  }

  if (sujet !== 'cot' && etoiles === null) {
    return {
      canRequest: false,
      reason:
        RequestLabellisationRulesErrorsEnum.MISSING_ETOILE_FOR_LABELLISATION,
    };
  }

  // La 1ère étoile s'obtient sans audit : elle ne peut pas accompagner un audit COT
  if (sujet === 'labellisation_cot' && etoiles === EtoileEnum.PREMIERE_ETOILE) {
    return {
      canRequest: false,
      reason:
        RequestLabellisationRulesErrorsEnum.PREMIERE_ETOILE_NOT_ALLOWED_WITH_COT,
    };
  }

  if (parcours.status !== 'non_demandee') {
    return {
      canRequest: false,
      reason: RequestLabellisationRulesErrorsEnum.AUDIT_ALREADY_REQUESTED,
    };
  }

  const prerequisites = areAuditPrerequisitesMet(parcours, sujet, etoiles, {
    allowLegacyDocuments,
  });
  if (!prerequisites.met) {
    return {
      canRequest: false,
      reason: prerequisites.reason,
    };
  }

  return {
    canRequest: true,
    reason: null,
  };
}

export type AuditPrerequisitesError = Extract<
  RequestLabellisationRulesErrors,
  | 'REFERENTIEL_NOT_COMPLETED'
  | 'SCORE_GLOBAL_CRITERIA_NOT_SATISFIED'
  | 'SCORE_ACTIONS_CRITERIA_NOT_SATISFIED'
  | 'REFERENT_ROLES_NOT_DEFINED'
  | 'MISSING_FILE'
>;

export type ParcoursForAuditPrerequisites = Omit<
  ParcoursLabellisationForRequest,
  'status'
>;

const areAllReferentRolesDefined = (
  parcours: Pick<
    ParcoursForAuditPrerequisites,
    'criteresAction' | 'referentiel' | 'referentRolesDefined'
  >
): boolean =>
  parcours.criteresAction.every((critere) =>
    isReferentRoleDefined(
      critere,
      parcours.referentiel,
      parcours.referentRolesDefined
    )
  );

export function areAuditPrerequisitesMet(
  parcours: ParcoursForAuditPrerequisites,
  sujet: SujetDemande,
  etoiles: Etoile | null,
  { allowLegacyDocuments = false }: { allowLegacyDocuments?: boolean } = {}
):
  | { met: true; reason: null }
  | { met: false; reason: AuditPrerequisitesError } {
  if (!parcours.completudeOk) {
    return {
      met: false,
      reason: RequestLabellisationRulesErrorsEnum.REFERENTIEL_NOT_COMPLETED,
    };
  }

  if (sujet === 'cot') {
    // Pour un audit seul sans labellisation, il suffit d'avoir le référentiel complet pour pouvoir demander un audit
    // il n'y a pas de critères de score
    return { met: true, reason: null };
  }

  if (!areAllReferentRolesDefined(parcours)) {
    return {
      met: false,
      reason: RequestLabellisationRulesErrorsEnum.REFERENT_ROLES_NOT_DEFINED,
    };
  }

  // Pour les autres, il faut vérifier les critères de score
  if ((etoiles ?? 0) > getMaxRequestableStar(parcours.critereScore.scoreFait)) {
    return {
      met: false,
      reason:
        RequestLabellisationRulesErrorsEnum.SCORE_GLOBAL_CRITERIA_NOT_SATISFIED,
    };
  }

  if (!parcours.criteresAction.every((c) => c.atteint)) {
    return {
      met: false,
      reason:
        RequestLabellisationRulesErrorsEnum.SCORE_ACTIONS_CRITERIA_NOT_SATISFIED,
    };
  }

  // Pour la première étoile, si on est un COT, on a pas besoin de déposer un fichier
  if (sujet === 'labellisation' && parcours.isCot && etoiles === 1) {
    return { met: true, reason: null };
  }

  // Pour les autres cas, il faut vérifier le fichier déposé
  const expectedDocuments = getExpectedDocuments({
    sujet,
    isCot: parcours.isCot,
    premiereEtoileObtenue: parcours.labellisation !== null,
    etoile: etoiles ?? EtoileEnum.PREMIERE_ETOILE,
  });
  const expectedDocumentsDeposited =
    areExpectedDocumentsDeposited({
      preuves: parcours.preuvesObjets,
      expectedDocuments,
    }) ||
    (allowLegacyDocuments && parcours.conditionFichiers.preuveNombre > 0);

  if (!expectedDocumentsDeposited) {
    return {
      met: false,
      reason: RequestLabellisationRulesErrorsEnum.MISSING_FILE,
    };
  }

  return { met: true, reason: null };
}

export function isPremiereEtoileDemande(
  demande: Pick<LabellisationDemande, 'etoiles' | 'sujet'> | null | undefined
): boolean {
  if (!demande) {
    return false;
  }
  return (
    demande.etoiles === '1' &&
    (demande.sujet === 'labellisation' || demande.sujet === 'labellisation_cot')
  );
}
