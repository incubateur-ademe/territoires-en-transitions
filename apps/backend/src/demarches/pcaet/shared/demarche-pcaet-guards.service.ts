import { Injectable, Logger } from '@nestjs/common';
import { DemarcheDocumentsRepository } from '@tet/backend/demarches/shared/demarche-documents.repository';
import { DemarchePlanActionsRepository } from '@tet/backend/demarches/shared/demarche-plan-actions.repository';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { TrackingService } from '@tet/backend/utils/tracking/tracking.service';
import {
  DemarcheTypeEnum,
  evaluateTransitions,
  getRequiredGuards,
  isDemarcheDocumentsAvalComplet,
  isDemarcheDossierDocumentsComplet,
  isDemarchePcaetAmontModifiable,
  isDemarchePcaetAvalModifiable,
  isDemarchePcaetAvisTousRendus,
  isDemarchePcaetContenuModifiable,
  isDemarchePcaetDiagnosticComplet,
  isDemarchePcaetPilote,
  type DemandeAvisAchevement,
  type DemarchePcaet,
  type DemarchePcaetGuardId,
  type DemarchePcaetGuardResults,
  type DemarchePcaetStatus,
  type PcaetDiagnostic,
} from '@tet/domain/demarches';
import { DemarchePcaetDemoService } from '../demo/demarche-pcaet-demo.service';
import { DemarchePcaetDiagnosticService } from './demarche-pcaet-diagnostic.service';
import { DemarchePcaetPilotesRepository } from './demarche-pcaet-pilotes.repository';
import { DemarchePcaetSuivantRepository } from './demarche-pcaet-suivant.repository';
import { PcaetAvisRepository } from './pcaet-avis.repository';

/** Démarche dont les guards doivent être évalués. */
export type DemarchePcaetGuardTarget = {
  id: number;
  collectiviteId: number;
  status: DemarchePcaetStatus;
  /** Échéance de remise des avis, figée à la transmission. */
  avisDeadlineAt: string | null;
  /** Dernière transmission pour avis (null = jamais transmise). */
  transmittedAt: string | null;
};

/**
 * Tout ce dont les guards ont besoin, lu en une fois. Un champ laissé à
 * `undefined` est une information non lue : le guard qui en dépend reste sans
 * résultat, donc la transition est refusée (fail-closed).
 */
export type DemarchePcaetGuardContext = DemarchePcaetGuardTarget & {
  pilotes: readonly { userId?: string | null }[];
  /** Plans rattachés au programme d'actions de la démarche. */
  planActionIds?: readonly number[];
  /** Parmi eux, les plans importés par IA pas encore vérifiés. */
  unverifiedPlanActionIds?: readonly number[];
  /**
   * Parmi eux, les plans dont des actions ont encore leurs secteurs
   * réglementaires à renseigner. Vide quand le feature flag
   * `is-fiche-secteurs-enabled` est inactif : on n'exige pas ce que
   * l'utilisateur ne peut ni voir ni corriger.
   */
  secteursARenseignerPlanActionIds?: readonly number[];
  /**
   * Environnements de démonstration : le dossier se passe d'un diagnostic
   * complet (cf. feature flag PostHog `is-demarche-pcaet-bypass-diagnostic-enabled`).
   * Faux partout ailleurs.
   */
  isDiagnosticBypassed?: boolean;
  /**
   * Mode démo (collectivité de test et super admin) : le super admin qui
   * présente le parcours n'a pas à se nommer pilote pour transmettre ou publier.
   */
  isDemo?: boolean;
  isSuperAdmin?: boolean;
  /** Pièces amont requises couvertes, au sens de la règle documentaire. */
  documentsComplets?: boolean;
  /** Diagnostic tel qu'il est en base ; sert aussi aux photos figées. */
  diagnostic?: PcaetDiagnostic;
  /** Pièces aval requises (délibération d'adoption…) déposées. */
  documentsAvalComplets?: boolean;
  /** Demandes d'avis du dossier et titres déjà validés sur chacune. */
  demandesAvis?: readonly DemandeAvisAchevement[];
  /** Un PCAET de la collectivité, adopté après celui-ci, est publié. */
  pcaetSuivantAdopte?: boolean;
};

/**
 * `user` est nul quand c'est le système qui applique une transition : aucun
 * guard d'acteur ne peut alors se prononcer, et répondre `undefined` bloque
 * comme il faut les transitions qui en dépendent.
 */
type GuardEvaluator = (
  context: DemarchePcaetGuardContext,
  user: AuthenticatedUser | null
) => boolean | undefined;

/**
 * Un évaluateur par guard du workflow — le `Record` est exhaustif, donc
 * déclarer un guard sans savoir le calculer ne compile pas. Renvoyer
 * `undefined` signifie « je ne sais pas », ce qui bloque la transition.
 */
const GUARD_EVALUATORS: Record<DemarchePcaetGuardId, GuardEvaluator> = {
  estPilote: (context, user) =>
    user
      ? context.isDemo === true ||
        isDemarchePcaetPilote(user.id, context.pilotes)
      : undefined,

  estSuperAdmin: (context) => context.isSuperAdmin,

  // Un dossier complet, c'est l'ensemble des pièces requises couvertes, le
  // diagnostic renseigné ET un programme d'actions rattaché, vérifié, dont
  // chaque action a ses secteurs réglementaires.
  //
  // Les pièces amont d'un dossier transmis ne se recalculent pas : la
  // transmission les a fait attester, l'amont est fermé depuis, et ce dont
  // dépend le calcul continue de bouger sous la collectivité (une pièce devenue
  // requise au catalogue). Recalculer rendrait le dossier impubliable et sans
  // issue.
  //
  // Le diagnostic et le programme d'actions, eux, se rouvrent après les avis :
  // ce qu'on peut défaire, on doit le revérifier avant la publication. Et ce
  // qui bouge sous eux (un plan supprimé depuis le module plans, le
  // contournement de démonstration retiré) se corrige depuis le dossier.
  dossierComplet: (context) => {
    const documentsAttestes = context.transmittedAt !== null;
    if (
      (!documentsAttestes && context.documentsComplets === undefined) ||
      context.diagnostic === undefined ||
      context.planActionIds === undefined ||
      context.unverifiedPlanActionIds === undefined ||
      context.secteursARenseignerPlanActionIds === undefined
    ) {
      return undefined;
    }
    return (
      (documentsAttestes || context.documentsComplets === true) &&
      (context.isDiagnosticBypassed === true ||
        isDemarchePcaetDiagnosticComplet(context.diagnostic)) &&
      context.planActionIds.length > 0 &&
      context.unverifiedPlanActionIds.length === 0 &&
      context.secteursARenseignerPlanActionIds.length === 0
    );
  },

  avisTousRendus: (context) =>
    context.demandesAvis === undefined
      ? undefined
      : isDemarchePcaetAvisTousRendus(context.demandesAvis),

  // Le délai d'avis n'a de sens qu'une fois la démarche transmise ; son
  // échéance est figée en base à ce moment-là.
  delaiAvisEcoule: (context) =>
    context.avisDeadlineAt === null
      ? undefined
      : new Date(context.avisDeadlineAt).getTime() <= Date.now(),

  pcaetSuivantAdopte: (context) => context.pcaetSuivantAdopte,

  documentsAvalComplets: (context) => context.documentsAvalComplets,
};

/**
 * Évaluateur unique des guards du workflow, côté serveur : le front ne
 * recalcule rien, il lit l'état des transitions renvoyé dans les réponses tRPC.
 */
@Injectable()
export class DemarchePcaetGuardsService {
  private readonly logger = new Logger(DemarchePcaetGuardsService.name);

  constructor(
    private readonly pilotesRepository: DemarchePcaetPilotesRepository,
    private readonly diagnosticService: DemarchePcaetDiagnosticService,
    private readonly documentsRepository: DemarcheDocumentsRepository,
    private readonly planActionsRepository: DemarchePlanActionsRepository,
    private readonly avisRepository: PcaetAvisRepository,
    private readonly suivantRepository: DemarchePcaetSuivantRepository,
    private readonly trackingService: TrackingService,
    private readonly configurationService: ConfigurationService,
    private readonly demoService: DemarchePcaetDemoService
  ) {}

  /**
   * Le contournement s'annonce à chaque évaluation plutôt qu'une fois au
   * démarrage : un dossier transmis sans diagnostic complet doit être
   * explicable en lisant les logs de la transmission.
   *
   * Piloté par le feature flag PostHog `is-demarche-pcaet-bypass-diagnostic-enabled`,
   * activable par utilisateur ou collectivité depuis l'interface PostHog, ou
   * par `DEMARCHE_PCAET_BYPASS_DIAGNOSTIC` pour les instances où le flag n'est
   * pas évaluable — en local, PostHog n'a ni clé ni utilisateur connu.
   */
  private async isDiagnosticBypassed(
    user: AuthenticatedUser | null,
    collectiviteId: number
  ): Promise<boolean> {
    // L'instance entière contourne : pas d'utilisateur à identifier, donc
    // vérifié avant tout le reste.
    if (this.configurationService.get('DEMARCHE_PCAET_BYPASS_DIAGNOSTIC')) {
      this.logger.warn(
        `DEMARCHE_PCAET_BYPASS_DIAGNOSTIC actif : le diagnostic n'est pas exigé pour compléter le dossier PCAET de la collectivité ${collectiviteId} (démonstration)`
      );
      return true;
    }
    if (!user) {
      return false;
    }
    const isBypassed = await this.trackingService.isFeatureEnabled(
      'is-demarche-pcaet-bypass-diagnostic-enabled',
      user.id,
      collectiviteId,
      { requireExplicitActivation: true }
    );
    if (isBypassed) {
      this.logger.warn(
        `Feature flag is-demarche-pcaet-bypass-diagnostic-enabled actif pour user ${user.id} / collectivité ${collectiviteId} : le diagnostic n'est pas exigé pour compléter le dossier PCAET (démonstration)`
      );
    }
    return isBypassed;
  }

  private async listSecteursARenseignerPlanActionIds(
    collectiviteId: number,
    planActionIds: readonly number[],
    user: AuthenticatedUser | null,
    tx?: Transaction
  ): Promise<number[]> {
    const isEnabled = await this.trackingService.isFeatureEnabled(
      'is-fiche-secteurs-enabled',
      user?.id,
      collectiviteId
    );
    return isEnabled
      ? this.planActionsRepository.listSecteursARenseignerPlanActionIds(
          { collectiviteId, planActionIds },
          tx
        )
      : [];
  }

  /**
   * Lit ce dont dépendent les guards du statut courant, et rien de plus : le
   * workflow dit quels guards comptent ici, donc quelles requêtes valent la
   * peine d'être faites.
   */
  async loadContext(
    demarche: DemarchePcaetGuardTarget,
    user: AuthenticatedUser | null,
    tx?: Transaction
  ): Promise<DemarchePcaetGuardContext> {
    const requiredGuards = getRequiredGuards(demarche.status);
    const needsPilotes = requiredGuards.includes('estPilote');
    const needsDossier = requiredGuards.includes('dossierComplet');
    // Miroir de `dossierComplet` : les pièces amont d'un dossier transmis ne se
    // relisent pas.
    const needsDocumentsAmont = needsDossier && demarche.transmittedAt === null;
    const needsDocumentsAval = requiredGuards.includes('documentsAvalComplets');
    const needsAvisRendus = requiredGuards.includes('avisTousRendus');
    const needsSuperAdmin = requiredGuards.includes('estSuperAdmin');
    const needsSuivant = requiredGuards.includes('pcaetSuivantAdopte');

    const [
      pilotes,
      documentsSnapshot,
      diagnostic,
      planActionIds,
      unverifiedPlanActionIds,
      demandesAvis,
      pcaetSuivantAdopte,
    ] = await Promise.all([
      needsPilotes
        ? this.pilotesRepository.listPiloteUserIds(demarche.id, tx)
        : Promise.resolve([]),
      needsDocumentsAmont || needsDocumentsAval
        ? this.documentsRepository.loadSnapshot(
            {
              demarcheId: demarche.id,
              demarcheType: DemarcheTypeEnum.PCAET,
              collectiviteId: demarche.collectiviteId,
            },
            tx
          )
        : Promise.resolve(undefined),
      needsDossier
        ? this.diagnosticService.loadPayload(
            {
              demarcheId: demarche.id,
              collectiviteId: demarche.collectiviteId,
            },
            tx
          )
        : Promise.resolve(undefined),
      needsDossier
        ? this.planActionsRepository.listPlanActionIds(demarche.id, tx)
        : Promise.resolve(undefined),
      needsDossier
        ? this.planActionsRepository.listUnverifiedPlanActionIds(
            demarche.id,
            tx
          )
        : Promise.resolve(undefined),
      needsAvisRendus
        ? this.avisRepository.listAchevementDemandes(demarche.id, tx)
        : Promise.resolve(undefined),
      needsSuivant
        ? this.suivantRepository.isSuivantAdopte(
            { demarcheId: demarche.id },
            tx
          )
        : Promise.resolve(undefined),
    ]);

    const secteursARenseignerPlanActionIds = planActionIds
      ? await this.listSecteursARenseignerPlanActionIds(
          demarche.collectiviteId,
          planActionIds,
          user,
          tx
        )
      : undefined;

    return {
      ...demarche,
      pilotes,
      planActionIds,
      unverifiedPlanActionIds,
      secteursARenseignerPlanActionIds,
      demandesAvis,
      pcaetSuivantAdopte,
      isDiagnosticBypassed: needsDossier
        ? await this.isDiagnosticBypassed(user, demarche.collectiviteId)
        : false,
      isDemo: await this.demoService.isDemo(user, demarche.collectiviteId, tx),
      isSuperAdmin: needsSuperAdmin
        ? await this.demoService.isSuperAdmin(user, tx)
        : undefined,
      diagnostic,
      documentsComplets:
        needsDocumentsAmont && documentsSnapshot
          ? isDemarcheDossierDocumentsComplet(documentsSnapshot)
          : undefined,
      documentsAvalComplets:
        needsDocumentsAval && documentsSnapshot
          ? isDemarcheDocumentsAvalComplet(documentsSnapshot)
          : undefined,
    };
  }

  computeGuardResults(
    context: DemarchePcaetGuardContext,
    user: AuthenticatedUser | null
  ): DemarchePcaetGuardResults {
    const guardResults: DemarchePcaetGuardResults = {};
    for (const guard of getRequiredGuards(context.status)) {
      guardResults[guard] = GUARD_EVALUATORS[guard](context, user);
    }
    return guardResults;
  }

  /**
   * L'état des transitions pour cet utilisateur, et ce que le dossier accepte
   * encore comme écriture — qui ne dépend, lui, que du statut.
   */
  computeAvailableActions(
    context: DemarchePcaetGuardContext,
    user: AuthenticatedUser | null
  ): Pick<
    DemarchePcaet,
    | 'transitions'
    | 'amontModifiable'
    | 'avalModifiable'
    | 'contenuModifiable'
    | 'demo'
  > {
    return {
      transitions: evaluateTransitions(
        context.status,
        this.computeGuardResults(context, user)
      ),
      amontModifiable: isDemarchePcaetAmontModifiable(context.status),
      avalModifiable: isDemarchePcaetAvalModifiable(context.status),
      contenuModifiable: isDemarchePcaetContenuModifiable(context.status),
      demo: context.isDemo === true,
    };
  }

  /** Complète un DTO avec ce que l'utilisateur peut y faire. */
  async enrich(
    demarche: DemarchePcaet,
    user: AuthenticatedUser | null,
    tx?: Transaction
  ): Promise<DemarchePcaet> {
    const context = await this.loadContext(demarche, user, tx);
    return {
      ...demarche,
      ...this.computeAvailableActions(context, user),
    };
  }

  async enrichAll(
    demarches: DemarchePcaet[],
    user: AuthenticatedUser,
    tx?: Transaction
  ): Promise<DemarchePcaet[]> {
    return Promise.all(
      demarches.map((demarche) => this.enrich(demarche, user, tx))
    );
  }
}
