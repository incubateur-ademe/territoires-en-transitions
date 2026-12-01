import { Injectable, Logger } from '@nestjs/common';
import {
  SetPersonnalisationReponseSavedEvent,
  SetPersonnalisationReponseService,
} from '@tet/backend/collectivites/personnalisations/set-personnalisation-reponse/set-personnalisation-reponse.service';
import ManageIndicateurValeursService, {
  IndicateurValeurDeletionListener,
  IndicateurValeurUpsertedEvent,
} from '@tet/backend/indicateurs/valeurs/manage-indicateur-valeurs/manage-indicateur-valeurs.service';
import { UpdateIndicateurService } from '@tet/backend/indicateurs/indicateurs/mutate-indicateur/update-indicateur.service';
import { ScoreIndicatifService } from '@tet/backend/referentiels/score-indicatif/score-indicatif.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { CommonErrorEnum } from '@tet/backend/utils/trpc/common-errors';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import {
  getReferentielIdFromActionId,
  isNewReferentiel,
  ReferentielId,
  ScoreSnapshot,
  StatutAvancementEnum,
} from '@tet/domain/referentiels';
import { ActionPersonnalisationsService } from '../action-personnalisations/action-personnalisations.service';
import { ScoreIndicatifErrorEnum } from '../score-indicatif/score-indicatif.errors';
import { mapSnapshotsError } from '../snapshots/snapshots.errors';
import { SnapshotsService } from '../snapshots/snapshots.service';
import { UpdateActionStatutErrorEnum } from '../update-action-statut/update-action-statut.errors';
import { UpdateActionStatutService } from '../update-action-statut/update-action-statut.service';
import { calculateAvancementFromScore } from './calculate-avancement-from-score.rules';
import { SetScoreFromIndicateurError } from './set-score-from-indicateur.errors';
import {
  SetIndicateurSuiviInput,
  SetScoreFromIndicateurInput,
} from './set-score-from-indicateur.input';

@Injectable()
export class SetScoreFromIndicateurService {
  private readonly logger = new Logger(SetScoreFromIndicateurService.name);

  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly scoreIndicatifService: ScoreIndicatifService,
    private readonly updateActionStatutService: UpdateActionStatutService,
    private readonly snapshotsService: SnapshotsService,
    private readonly indicateurValeursService: ManageIndicateurValeursService,
    private readonly updateIndicateurService: UpdateIndicateurService,
    private readonly setPersonnalisationReponseService: SetPersonnalisationReponseService,
    private readonly actionPersonnalisationsService: ActionPersonnalisationsService
  ) {
    // Une valeur d'indicateur peut être corrigée après coup (sans changer la
    // sélection) : le score et l'avancement qui en dérivent doivent alors être
    // réactualisés. Ce n'est pas forcément la valeur retenue : le résultat de
    // l'année de départ de `reduction(...)` pèse aussi sur le score.
    this.indicateurValeursService.registerValeurUpsertedListener((event) =>
      this.onIndicateurValeurUpserted(event)
    );

    // Même chose à la suppression. Si la valeur supprimée était retenue, la
    // sélection est perdue (ON DELETE CASCADE) : les actions concernées sont
    // donc recherchées avant la suppression.
    const deletionListener: IndicateurValeurDeletionListener<
      { collectiviteId: number; actionId: string }[]
    > = {
      onWillDelete: (event) => this.getActionsUsingIndicateur(event),
      onDeleted: (actions, event) =>
        this.refreshActionsAvancementAndSnapshots(actions, event.user),
    };
    this.indicateurValeursService.registerValeurDeletionListener(
      deletionListener
    );

    // Une réponse de personnalisation peut faire varier la cible ou la limite
    // d'un indicateur, et donc le score qui en dépend.
    this.setPersonnalisationReponseService.registerResponseListener((event) =>
      this.onPersonnalisationReponseSaved(event)
    );
  }

  /** Actions de la collectivité dont le score retient une valeur de l'indicateur */
  private async getActionsUsingIndicateur({
    collectiviteId,
    indicateurId,
  }: {
    collectiviteId: number;
    indicateurId: number;
  }): Promise<{ collectiviteId: number; actionId: string }[]> {
    const actionsResult =
      await this.scoreIndicatifService.getActionsUsingIndicateur({
        collectiviteId,
        indicateurId,
      });
    if (!actionsResult.success) {
      this.logger.error(
        `Impossible de retrouver les actions utilisant l'indicateur ${indicateurId} de la collectivité ${collectiviteId}`,
        actionsResult.cause?.stack
      );
      return [];
    }
    return actionsResult.data;
  }

  private async onIndicateurValeurUpserted(
    event: IndicateurValeurUpsertedEvent
  ): Promise<void> {
    const actions = await this.getActionsUsingIndicateur(event);
    if (!actions.length) {
      return;
    }
    await this.refreshActionsAvancementAndSnapshots(actions, event.user);
  }

  private async onPersonnalisationReponseSaved({
    collectiviteId,
    questionId,
    user,
    reponseChanged,
  }: SetPersonnalisationReponseSavedEvent): Promise<void> {
    // une justification seule ne modifie pas le score : ne pas réécrire le
    // statut, ce qui ajouterait une ligne à l'historique
    if (!reponseChanged) {
      return;
    }

    const actionIds =
      await this.actionPersonnalisationsService.getActionIdsForQuestion(
        questionId
      );
    if (!actionIds.length) {
      return;
    }

    // Seules les actions ayant une valeur retenue ont un statut dérivé du
    // score : celui des autres ne doit pas être touché.
    const valeursResult =
      await this.scoreIndicatifService.getValeursUtiliseesParActionId({
        collectiviteId,
        actionIds,
      });
    if (!valeursResult.success) {
      this.logger.error(
        `Impossible de retrouver les valeurs retenues par les actions liées à la question ${questionId} pour la collectivité ${collectiviteId}`,
        valeursResult.cause?.stack
      );
      return;
    }

    await this.refreshActionsAvancementAndSnapshots(
      Object.keys(valeursResult.data).map((actionId) => ({
        collectiviteId,
        actionId,
      })),
      user
    );
  }

  /**
   * Recalcule et écrit le statut d'avancement dérivé de chaque action
   * fournie, puis recalcule le snapshot de chaque référentiel impacté.
   */
  private async refreshActionsAvancementAndSnapshots(
    actions: { collectiviteId: number; actionId: string }[],
    user: AuthenticatedUser
  ): Promise<void> {
    // collectiviteId + referentielId impactés, dédupliqués : une même valeur
    // d'indicateur peut être utilisée par plusieurs actions d'un référentiel.
    const impactedReferentiels = new Map<
      string,
      { collectiviteId: number; referentielId: ReferentielId }
    >();

    for (const { collectiviteId, actionId } of actions) {
      let referentielId: ReferentielId;
      try {
        referentielId = getReferentielIdFromActionId(actionId);
      } catch {
        continue;
      }
      // Le score dérivé ne s'applique qu'au référentiel TE, voir setScoreFromIndicateur.
      if (!isNewReferentiel(referentielId)) {
        continue;
      }

      const refreshResult = await this.refreshAvancementForAction(
        collectiviteId,
        actionId,
        { user }
      );
      if (!refreshResult.success) {
        this.logger.error(
          `Échec du recalcul de l'avancement de l'action ${actionId}`,
          refreshResult.cause?.stack
        );
        continue;
      }

      impactedReferentiels.set(`${collectiviteId}:${referentielId}`, {
        collectiviteId,
        referentielId,
      });
    }

    // Après le commit de chaque statut : le calcul du snapshot lit la base
    // hors transaction et ne verrait pas les statuts non encore committés.
    await Promise.all(
      [...impactedReferentiels.values()].map(
        async ({ collectiviteId, referentielId }) => {
          const result = await this.snapshotsService.computeAndUpsert(
            { collectiviteId, referentielId },
            { user }
          );
          if (!result.success) {
            this.logger.error(
              `Échec du recalcul du snapshot pour la collectivité ${collectiviteId} et le référentiel ${referentielId}`,
              result.cause?.stack
            );
          }
        }
      )
    );
  }

  /**
   * Recalcule le score indicatif d'une action à partir des valeurs
   * actuellement retenues, puis en dérive et écrit le statut d'avancement.
   *
   * `hasValeurSelectionnee` (tous indicateurs de l'action confondus, dérivé
   * du score qui vient d'être recalculé — pas de requête supplémentaire)
   * prime sur le résultat du calcul, SAUF quand un indicateur associé est
   * marqué "non suivi" : certains tokens optionnels (`est_suivi(...)`,
   * `opt_val(...)`) ne bloquent jamais le calcul et produisent un score
   * défini (souvent 0) même sans aucune sélection — sans cette priorité, une
   * action jamais renseignée par la collectivité afficherait "pas fait" au
   * lieu de "non renseignée". Le marquage "non suivi" est en revanche
   * une décision explicite de la collectivité : le score à 0 qui en résulte
   * doit rester écrit même sans aucune sélection (contrairement à une
   * absence de sélection "par défaut", qui redevient "non renseignée").
   */
  private async refreshAvancementForAction(
    collectiviteId: number,
    actionId: string,
    {
      user,
      tx,
    }: {
      user: AuthenticatedUser;
      tx?: Transaction;
    }
  ): Promise<Result<void, SetScoreFromIndicateurError>> {
    const scoreResult = await this.scoreIndicatifService.getScoreIndicatif(
      { collectiviteId, actionIds: [actionId] },
      { tx }
    );
    if (!scoreResult.success) {
      return failure(scoreResult.error, scoreResult.cause);
    }
    const actionScore = scoreResult.data[actionId];
    const indicateurNonSuivi =
      actionScore?.indicateurs?.some((indicateur) => !indicateur.isSuivi) ??
      false;
    // `actionScore` est `undefined` quand le score n'est pas calculable du
    // tout pour cette action (formule ou indicateurs manquants) : dans ce cas
    // on ne peut rien déduire de la sélection, donc on ne force pas de reset
    // (le calcul d'`avancement` ci-dessous laissera de toute façon le statut
    // inchangé).
    const hasValeurSelectionnee = actionScore
      ? (actionScore.fait?.valeursUtilisees.length ?? 0) > 0 ||
        (actionScore.programme?.valeursUtilisees.length ?? 0) > 0
      : true;

    if (!hasValeurSelectionnee && !indicateurNonSuivi) {
      const resetResult =
        await this.updateActionStatutService.upsertActionStatutsWithoutSnapshot(
          [
            {
              collectiviteId,
              actionId,
              statut: StatutAvancementEnum.NON_RENSEIGNE,
              statutDetailleAuPourcentage: null,
            },
          ],
          { user, tx }
        );
      if (!resetResult.success) {
        return failure(resetResult.error, resetResult.cause);
      }
      return success(undefined);
    }

    const avancement = calculateAvancementFromScore(actionScore?.fait?.score);
    if (!avancement) {
      this.logger.log(
        `Score indicatif non calculable pour l'action ${actionId} : statut inchangé`
      );
      return success(undefined);
    }

    const statutResult =
      await this.updateActionStatutService.upsertActionStatutsWithoutSnapshot(
        [
          {
            collectiviteId,
            actionId,
            statut: StatutAvancementEnum.DETAILLE_AU_POURCENTAGE,
            statutDetailleAuPourcentage: avancement,
          },
        ],
        { user, tx }
      );
    if (!statutResult.success) {
      return failure(statutResult.error, statutResult.cause);
    }

    return success(undefined);
  }

  /**
   * Enregistre la valeur d'indicateur retenue pour une action et en dérive son
   * statut d'avancement, puis renvoie le snapshot de score recalculé.
   *
   * Les deux écritures sont indissociables : si le statut ne peut pas être
   * appliqué, la valeur n'est pas enregistrée non plus. Le score ne devient
   * jamais incohérent avec la valeur qui l'a produit.
   */
  async setScoreFromIndicateur(
    input: SetScoreFromIndicateurInput,
    { user }: ServiceSecondArg
  ): Promise<Result<ScoreSnapshot, SetScoreFromIndicateurError>> {
    return this.writeAndRefreshScore(input, user, (tx) =>
      this.scoreIndicatifService.setValeursUtilisees(input, { user, tx })
    );
  }

  /**
   * Marque un indicateur associé à une action comme suivi ou non suivi par la
   * collectivité, puis recalcule le statut d'avancement de l'action et renvoie
   * le snapshot de score recalculé.
   *
   * Marquer l'indicateur "non suivi" désélectionne la valeur retenue pour
   * l'action (comme une désélection manuelle) afin que le score se recalcule
   * sans elle. Le redevenir laisse la sélection telle quelle.
   *
   * Le flag, la sélection et le statut sont écrits dans une même transaction.
   */
  async setIndicateurSuivi(
    input: SetIndicateurSuiviInput,
    { user }: ServiceSecondArg
  ): Promise<Result<ScoreSnapshot, SetScoreFromIndicateurError>> {
    const { collectiviteId, actionId, indicateurId, isSuivi } = input;

    const canUpdate = await this.updateIndicateurService.canUpdateIndicateur({
      user,
      collectiviteId,
      indicateurId,
    });
    if (!canUpdate) {
      return failure(CommonErrorEnum.UNAUTHORIZED);
    }

    return this.writeAndRefreshScore(input, user, async (tx) => {
      const updateResult = await this.updateIndicateurService.updateIndicateur(
        { collectiviteId, indicateurId, indicateurFields: { isSuivi } },
        { user, tx }
      );
      if (!updateResult.success) {
        return updateResult;
      }

      if (isSuivi) {
        return success(undefined);
      }
      return this.scoreIndicatifService.setValeursUtilisees(
        { collectiviteId, actionId, indicateurId, valeurs: [] },
        { user, tx }
      );
    });
  }

  /**
   * Applique `write` puis recalcule le statut d'avancement de l'action dans
   * une même transaction, et renvoie le snapshot de score recalculé après le
   * commit.
   */
  private async writeAndRefreshScore(
    { collectiviteId, actionId }: { collectiviteId: number; actionId: string },
    user: AuthenticatedUser,
    write: (
      tx: Transaction
    ) => Promise<Result<unknown, SetScoreFromIndicateurError>>
  ): Promise<Result<ScoreSnapshot, SetScoreFromIndicateurError>> {
    let referentielId: ReferentielId;
    try {
      referentielId = getReferentielIdFromActionId(actionId);
    } catch {
      return failure(ScoreIndicatifErrorEnum.INVALID_ACTION_ID);
    }
    // Le score dérivé ne s'applique qu'au référentiel TE : les référentiels
    // historiques (cae, eci) conservent `setValeursUtilisees` et le
    // caractère indicatif du score.
    if (!isNewReferentiel(referentielId)) {
      return failure(ScoreIndicatifErrorEnum.INVALID_ACTION_ID);
    }

    const writeResult = await this.transactionManager.executeSingle<
      void,
      SetScoreFromIndicateurError
    >(async (tx) => {
      const result = await write(tx);
      if (!result.success) {
        return failure(result.error, result.cause);
      }

      // recalcule le score dans la transaction, donc à partir de la sélection
      // de l'action entière (tous indicateurs confondus) après l'écriture
      return this.refreshAvancementForAction(collectiviteId, actionId, {
        user,
        tx,
      });
    });

    if (!writeResult.success) {
      return failure(writeResult.error, writeResult.cause);
    }

    // Après le commit : le calcul du score lit la base hors transaction et ne
    // verrait pas les statuts non encore committés.
    const snapshotResult = await this.snapshotsService.computeAndUpsert(
      { collectiviteId, referentielId },
      { user }
    );
    if (!snapshotResult.success) {
      return mapSnapshotsError(snapshotResult, {
        snapshotConflict: UpdateActionStatutErrorEnum.SNAPSHOT_UPDATE_FAILED,
        snapshotSaveFailed: UpdateActionStatutErrorEnum.SNAPSHOT_UPDATE_FAILED,
        defaultError: 'DATABASE_ERROR',
      });
    }

    return success(snapshotResult.data);
  }
}
