import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { justificationTable } from '@tet/backend/collectivites/personnalisations/models/justification.table';
import { questionTable } from '@tet/backend/collectivites/personnalisations/models/question.table';
import { reponseBinaireTable } from '@tet/backend/collectivites/personnalisations/models/reponse-binaire.table';
import { indicateurCollectiviteTable } from '@tet/backend/indicateurs/indicateur/indicateur-collectivite.table';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { defaultCollectivitePreferences } from '@tet/domain/collectivites';
import {
  flatMapActionsEnfants,
  ReferentielIdEnum,
} from '@tet/domain/referentiels';
import { CollectiviteRole } from '@tet/domain/users';
import { and, eq } from 'drizzle-orm';
import { actionScoreIndicateurValeurTable } from '../models/action-score-indicateur-valeur.table';
import { actionStatutTable } from '../models/action-statut.table';
import { questionActionTable } from '../models/question-action.table';
import { createAuditWithOnTestFinished } from '../referentiels.test-fixture';
import { SnapshotsService } from '../snapshots/snapshots.service';
import { cleanupReferentielActionStatutsAndLabellisations } from '../update-action-statut/referentiel-action-statut.test-fixture';
import { insertFixtureScoreFromIndicateur } from './set-score-from-indicateur.test-fixture';

/** Tâche TE qui porte la formule de score dans la fixture */
const ACTION_AVEC_FORMULE = 'te_2.2.3.1';
/** Tâche TE sans formule : le score n'y est pas calculable */
const ACTION_SANS_FORMULE = 'te_2.2.3.2';
/** Tâche TE dédiée aux tests d'une formule basée sur est_suivi(...) */
const ACTION_EST_SUIVI = 'te_2.2.3.3';
/** Tâche TE dédiée aux tests d'une formule basée sur reduction(...) */
const ACTION_REDUCTION = 'te_2.2.3.4';
/** Tâche TE dédiée aux tests d'une formule basée sur cible(...) */
const ACTION_CIBLE = 'te_2.2.3.4';

describe('SetScoreFromIndicateurRouter', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let databaseService: DatabaseService;
  let editorUser: AuthenticatedUser;
  let collectiviteId: number;
  let indicateurId: number;
  /** Résultat de 50 (score 0,5) puis de 100 (score 1) */
  let valeurIds: number[];
  let cleanupFixture: () => Promise<void>;
  let cleanupCollectivite: () => Promise<void>;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    databaseService = await getTestDatabase(app);

    const { collectivite, user, cleanup } = await addTestCollectiviteAndUser(
      databaseService,
      { user: { role: CollectiviteRole.EDITION } }
    );
    collectiviteId = collectivite.id;
    editorUser = getAuthUserFromUserCredentials(user);
    cleanupCollectivite = cleanup;

    // le référentiel TE est en lecture seule par défaut
    await databaseService.db
      .update(collectiviteTable)
      .set({
        preferences: {
          ...defaultCollectivitePreferences,
          referentiels: {
            ...defaultCollectivitePreferences.referentiels,
            te: { display: true, mode: 'write' },
          },
        },
      })
      .where(eq(collectiviteTable.id, collectiviteId));

    const fixture = await insertFixtureScoreFromIndicateur(databaseService, {
      collectiviteId,
      actionId: ACTION_AVEC_FORMULE,
      valeurs: [
        { dateValeur: '2024-01-01', resultat: 50 },
        { dateValeur: '2023-01-01', resultat: 100 },
      ],
    });
    indicateurId = fixture.indicateurId;
    valeurIds = fixture.valeurIds;
    cleanupFixture = fixture.cleanup;
  });

  afterAll(async () => {
    await cleanupFixture();
    await cleanupCollectivite();
    await app.close();
  });

  afterEach(async () => {
    await databaseService.db
      .delete(actionScoreIndicateurValeurTable)
      .where(
        eq(actionScoreIndicateurValeurTable.collectiviteId, collectiviteId)
      );
    await cleanupReferentielActionStatutsAndLabellisations(
      databaseService,
      collectiviteId
    );
  });

  const getStatut = (actionId: string) =>
    databaseService.db
      .select()
      .from(actionStatutTable)
      .where(
        and(
          eq(actionStatutTable.collectiviteId, collectiviteId),
          eq(actionStatutTable.actionId, actionId)
        )
      )
      .then((rows) => rows[0]);

  const getValeursUtilisees = (actionId: string) =>
    databaseService.db
      .select()
      .from(actionScoreIndicateurValeurTable)
      .where(
        and(
          eq(actionScoreIndicateurValeurTable.collectiviteId, collectiviteId),
          eq(actionScoreIndicateurValeurTable.actionId, actionId)
        )
      );

  test('La valeur retenue est enregistrée et le statut en est dérivé', async () => {
    const caller = router.createCaller({ user: editorUser });

    const snapshot = await caller.referentiels.actions.setScoreFromIndicateur({
      collectiviteId,
      actionId: ACTION_AVEC_FORMULE,
      indicateurId,
      valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
    });

    expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toMatchObject([
      { indicateurValeurId: valeurIds[0], typeScore: 'fait' },
    ]);

    expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
      avancement: 'detaille',
      avancementDetaille: [0.5, 0, 0.5],
      concerne: true,
    });

    expect(snapshot).toMatchObject({
      collectiviteId,
      referentielId: ReferentielIdEnum.TE,
    });
    // le front recharge les scores via `listActionsGroupedById` : la réponse
    // ne transporte pas les payloads du snapshot
    expect(snapshot).not.toHaveProperty('scoresPayload');
    expect(snapshot).not.toHaveProperty('personnalisationReponses');
  });

  test('Le statut correspond à la valeur qui vient d’être enregistrée', async () => {
    const caller = router.createCaller({ user: editorUser });

    await caller.referentiels.actions.setScoreFromIndicateur({
      collectiviteId,
      actionId: ACTION_AVEC_FORMULE,
      indicateurId,
      valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
    });

    await caller.referentiels.actions.setScoreFromIndicateur({
      collectiviteId,
      actionId: ACTION_AVEC_FORMULE,
      indicateurId,
      valeurs: [{ indicateurValeurId: valeurIds[1], typeScore: 'fait' }],
    });

    // le score de la seconde valeur (100 %) vaut 1 : l'action est faite
    expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
      avancement: 'fait',
      avancementDetaille: null,
    });
  });

  test('Un score non calculable laisse le statut inchangé, sans erreur', async () => {
    const caller = router.createCaller({ user: editorUser });

    await caller.referentiels.actions.setScoreFromIndicateur({
      collectiviteId,
      actionId: ACTION_SANS_FORMULE,
      indicateurId,
      valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
    });

    expect(await getValeursUtilisees(ACTION_SANS_FORMULE)).toMatchObject([
      { indicateurValeurId: valeurIds[0], typeScore: 'fait' },
    ]);
    expect(await getStatut(ACTION_SANS_FORMULE)).toBeUndefined();
  });

  test("Sans droit d'écriture sur les statuts, la valeur n'est pas enregistrée non plus", async () => {
    const caller = router.createCaller({ user: editorUser });

    // un audit en cours réserve l'écriture des statuts aux auditeurs
    await createAuditWithOnTestFinished({
      databaseService,
      collectiviteId,
      referentielId: ReferentielIdEnum.TE,
    });

    await expect(
      caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_AVEC_FORMULE,
        indicateurId,
        valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
      })
    ).rejects.toThrow(/audit est en cours/i);

    expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toEqual([]);
    expect(await getStatut(ACTION_AVEC_FORMULE)).toBeUndefined();
  });

  test('Non authentifié', async () => {
    const caller = router.createCaller({ user: null });

    await expect(
      caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_AVEC_FORMULE,
        indicateurId,
        valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
      })
    ).rejects.toThrow(/not authenticated/i);
  });

  describe('Désélection explicite de la valeur retenue', () => {
    test("Envoyer un tableau `valeurs` vide efface la sélection et remet l'action à non renseignée", async () => {
      const caller = router.createCaller({ user: editorUser });

      const snapshotAvecSelection =
        await caller.referentiels.actions.setScoreFromIndicateur({
          collectiviteId,
          actionId: ACTION_AVEC_FORMULE,
          indicateurId,
          valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
        });
      expect(snapshotAvecSelection).toMatchObject({
        collectiviteId,
        referentielId: ReferentielIdEnum.TE,
      });
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'detaille',
        avancementDetaille: [0.5, 0, 0.5],
      });

      const snapshotApresDeselection =
        await caller.referentiels.actions.setScoreFromIndicateur({
          collectiviteId,
          actionId: ACTION_AVEC_FORMULE,
          indicateurId,
          valeurs: [],
        });

      expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toEqual([]);
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'non_renseigne',
        avancementDetaille: null,
      });
      expect(snapshotApresDeselection).toMatchObject({
        collectiviteId,
        referentielId: ReferentielIdEnum.TE,
      });
    });
  });

  describe('Correction de la valeur retenue', () => {
    test("Corriger la valeur d'indicateur retenue réactualise le score et l'avancement dérivé", async () => {
      const caller = router.createCaller({ user: editorUser });

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_AVEC_FORMULE,
        indicateurId,
        valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
      });
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancementDetaille: [0.5, 0, 0.5],
      });

      // la sélection ne change pas, seule la donnée saisie est corrigée
      await caller.indicateurs.valeurs.upsert({
        collectiviteId,
        indicateurId,
        id: valeurIds[0],
        resultat: 80,
      });

      expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toMatchObject([
        { indicateurValeurId: valeurIds[0], typeScore: 'fait' },
      ]);
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'detaille',
        avancementDetaille: [0.8, 0, 0.2],
      });
    });

    test("Corriger une valeur d'indicateur qui n'est retenue par aucune action ne provoque pas d'erreur", async () => {
      const caller = router.createCaller({ user: editorUser });

      await expect(
        caller.indicateurs.valeurs.upsert({
          collectiviteId,
          indicateurId,
          id: valeurIds[1],
          resultat: 42,
        })
      ).resolves.toBeDefined();
    });
  });

  describe('Suppression de la valeur sélectionnée (deleteValeurIndicateur)', () => {
    test("Supprimer une valeur d'indicateur sélectionnée réactualise le score et le snapshot, sans erreur", async () => {
      const caller = router.createCaller({ user: editorUser });

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_AVEC_FORMULE,
        indicateurId,
        valeurs: [{ indicateurValeurId: valeurIds[0], typeScore: 'fait' }],
      });
      expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toMatchObject([
        { indicateurValeurId: valeurIds[0], typeScore: 'fait' },
      ]);
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'detaille',
      });

      const snapshotsService = app.get(SnapshotsService);
      const computeAndUpsertSpy = vi.spyOn(
        snapshotsService,
        'computeAndUpsert'
      );

      await expect(
        caller.indicateurs.valeurs.delete({
          collectiviteId,
          indicateurId,
          id: valeurIds[0],
        })
      ).resolves.toBeUndefined();

      // la sélection a été supprimée en cascade avec la valeur d'indicateur
      expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toEqual([]);

      // plus aucune valeur n'étant sélectionnée, l'action redevient non
      // renseignée (et non pas laissée à son ancien statut détaillé)
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'non_renseigne',
        avancementDetaille: null,
      });

      // le score/snapshot de l'action a bien été réactualisé suite à la
      // suppression (le score n'est alors plus calculable, faute de valeur
      // retenue, mais le recalcul a bien été tenté)
      expect(computeAndUpsertSpy).toHaveBeenCalledWith(
        { collectiviteId, referentielId: ReferentielIdEnum.TE },
        { user: editorUser }
      );

      computeAndUpsertSpy.mockRestore();
    });

    test("Supprimer une valeur d'indicateur qui n'est sélectionnée par aucune action ne provoque pas d'erreur", async () => {
      const caller = router.createCaller({ user: editorUser });

      await expect(
        caller.indicateurs.valeurs.delete({
          collectiviteId,
          indicateurId,
          id: valeurIds[1],
        })
      ).resolves.toBeUndefined();
    });
  });

  describe("Valeur de l'année de départ de reduction(...)", () => {
    const IDENTIFIANT_REDUCTION = 'test_score_from_indicateur_reduction';

    /**
     * Résultat de 100 en 2020 (année de départ) puis de 90 en 2025 : -50 %
     * visés en 2030 donnent 75 attendus en 2025, soit une progression de 0,4
     */
    const insertFixtureReduction = () =>
      insertFixtureScoreFromIndicateur(databaseService, {
        collectiviteId,
        actionId: ACTION_REDUCTION,
        identifiantReferentiel: IDENTIFIANT_REDUCTION,
        exprScore: `reduction(${IDENTIFIANT_REDUCTION}, 2020, 2030, 0.5)`,
        valeurs: [
          { dateValeur: '2020-01-01', resultat: 100 },
          { dateValeur: '2025-01-01', resultat: 90 },
        ],
      });

    test("Supprimer puis rajouter la valeur de l'année de départ recalcule le statut, sans toucher à la sélection", async () => {
      const caller = router.createCaller({ user: editorUser });
      const {
        indicateurId: reductionIndicateurId,
        valeurIds: [valeurDepartId, valeurRetenueId],
        cleanup,
      } = await insertFixtureReduction();
      onTestFinished(() => cleanup());

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_REDUCTION,
        indicateurId: reductionIndicateurId,
        valeurs: [{ indicateurValeurId: valeurRetenueId, typeScore: 'fait' }],
      });
      expect(await getStatut(ACTION_REDUCTION)).toMatchObject({
        avancement: 'detaille',
        avancementDetaille: [0.4, 0, 0.6],
      });

      await caller.indicateurs.valeurs.delete({
        collectiviteId,
        indicateurId: reductionIndicateurId,
        id: valeurDepartId,
      });

      // sans valeur de départ, le score n'est plus calculable : l'action
      // redevient non renseignée, mais la valeur retenue reste sélectionnée
      expect(await getStatut(ACTION_REDUCTION)).toMatchObject({
        avancement: 'non_renseigne',
        avancementDetaille: null,
      });
      expect(await getValeursUtilisees(ACTION_REDUCTION)).toMatchObject([
        { indicateurValeurId: valeurRetenueId, typeScore: 'fait' },
      ]);

      await caller.indicateurs.valeurs.upsert({
        collectiviteId,
        indicateurId: reductionIndicateurId,
        dateValeur: '2020-01-01',
        resultat: 100,
      });

      expect(await getStatut(ACTION_REDUCTION)).toMatchObject({
        avancement: 'detaille',
        avancementDetaille: [0.4, 0, 0.6],
      });
    });
  });

  describe('Cible dépendant d’une réponse de personnalisation', () => {
    const IDENTIFIANT_CIBLE = 'test_score_from_indicateur_cible';
    const QUESTION_ID = 'test_score_cible_question';

    /** Résultat de 10 : score de 0,25 si la réponse est oui, 0,5 sinon */
    const insertFixtureCible = async () => {
      const fixture = await insertFixtureScoreFromIndicateur(databaseService, {
        collectiviteId,
        actionId: ACTION_CIBLE,
        identifiantReferentiel: IDENTIFIANT_CIBLE,
        exprScore: `val(${IDENTIFIANT_CIBLE}) / cible(${IDENTIFIANT_CIBLE})`,
        valeurs: [{ dateValeur: '2024-01-01', resultat: 10 }],
      });
      onTestFinished(() => fixture.cleanup());

      await databaseService.db
        .update(indicateurDefinitionTable)
        .set({ exprCible: `si reponse(${QUESTION_ID}, OUI) alors 40 sinon 20` })
        .where(eq(indicateurDefinitionTable.id, fixture.indicateurId));

      await databaseService.db.insert(questionTable).values({
        id: QUESTION_ID,
        type: 'binaire',
        description: '',
        formulation: 'Question de test ?',
      });
      onTestFinished(async () => {
        await databaseService.db
          .delete(justificationTable)
          .where(eq(justificationTable.questionId, QUESTION_ID));
        await databaseService.db
          .delete(reponseBinaireTable)
          .where(eq(reponseBinaireTable.questionId, QUESTION_ID));
        await databaseService.db
          .delete(questionTable)
          .where(eq(questionTable.id, QUESTION_ID));
      });
      await databaseService.db
        .insert(questionActionTable)
        .values({ questionId: QUESTION_ID, actionId: ACTION_CIBLE });

      return fixture;
    };

    test('Changer la réponse recalcule le statut et le snapshot', async () => {
      const caller = router.createCaller({ user: editorUser });
      const {
        indicateurId: cibleIndicateurId,
        valeurIds: [valeurRetenueId],
      } = await insertFixtureCible();

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_CIBLE,
        indicateurId: cibleIndicateurId,
        valeurs: [{ indicateurValeurId: valeurRetenueId, typeScore: 'fait' }],
      });

      for (const { reponse, avancementDetaille } of [
        { reponse: true, avancementDetaille: [0.25, 0, 0.75] },
        { reponse: false, avancementDetaille: [0.5, 0, 0.5] },
        { reponse: true, avancementDetaille: [0.25, 0, 0.75] },
      ]) {
        await caller.collectivites.personnalisations.setReponse({
          collectiviteId,
          questionId: QUESTION_ID,
          reponse,
        });

        expect(await getStatut(ACTION_CIBLE)).toMatchObject({
          avancement: 'detaille',
          avancementDetaille,
        });

        const snapshot = await app
          .get(SnapshotsService)
          .get(collectiviteId, ReferentielIdEnum.TE, undefined, {
            user: editorUser,
          });
        assert(snapshot.success);
        const action = flatMapActionsEnfants(
          snapshot.data.scoresPayload.scores
        ).find(({ actionId }) => actionId === ACTION_CIBLE);
        const { pointFait = null, pointPotentiel = null } = action?.score ?? {};
        assert(pointFait !== null && pointPotentiel);
        expect(pointFait / pointPotentiel).toBeCloseTo(avancementDetaille[0]);
      }
    });

    test('Modifier seulement la justification ne recalcule ni le statut ni le snapshot', async () => {
      const caller = router.createCaller({ user: editorUser });
      const {
        indicateurId: cibleIndicateurId,
        valeurIds: [valeurRetenueId],
      } = await insertFixtureCible();

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_CIBLE,
        indicateurId: cibleIndicateurId,
        valeurs: [{ indicateurValeurId: valeurRetenueId, typeScore: 'fait' }],
      });
      await caller.collectivites.personnalisations.setReponse({
        collectiviteId,
        questionId: QUESTION_ID,
        reponse: true,
      });
      const statut = await getStatut(ACTION_CIBLE);
      const computeAndUpsert = vi.spyOn(
        app.get(SnapshotsService),
        'computeAndUpsert'
      );
      onTestFinished(() => computeAndUpsert.mockRestore());

      await caller.collectivites.personnalisations.setReponse({
        collectiviteId,
        questionId: QUESTION_ID,
        reponse: true,
        justification: 'justification de test',
      });

      // `modifiedAt` compris : le statut n'a pas été réécrit à l'identique
      expect(await getStatut(ACTION_CIBLE)).toEqual(statut);
      expect(computeAndUpsert).not.toHaveBeenCalled();
    });

    test('Le statut d’une action sans valeur retenue est conservé', async () => {
      const caller = router.createCaller({ user: editorUser });
      await insertFixtureCible();
      await databaseService.db.insert(actionStatutTable).values({
        collectiviteId,
        actionId: ACTION_CIBLE,
        avancement: 'fait',
        concerne: true,
        modifiedBy: editorUser.id,
      });

      await caller.collectivites.personnalisations.setReponse({
        collectiviteId,
        questionId: QUESTION_ID,
        reponse: true,
      });

      expect(await getStatut(ACTION_CIBLE)).toMatchObject({
        avancement: 'fait',
      });
    });
  });

  describe('Indicateur référencé uniquement via est_suivi(...)', () => {
    /** Identifiant dédié, distinct de celui du fixture partagé par les autres tests de ce fichier */
    const IDENTIFIANT_EST_SUIVI = 'test_score_from_indicateur_est_suivi';

    const insertFixtureEstSuivi = () =>
      insertFixtureScoreFromIndicateur(databaseService, {
        collectiviteId,
        actionId: ACTION_EST_SUIVI,
        identifiantReferentiel: IDENTIFIANT_EST_SUIVI,
        exprScore: `si est_suivi(${IDENTIFIANT_EST_SUIVI}) alors 1 sinon 0`,
        valeurs: [{ dateValeur: '2024-01-01', resultat: 100 }],
      });

    const getStatutEstSuivi = () =>
      databaseService.db
        .select()
        .from(actionStatutTable)
        .where(
          and(
            eq(actionStatutTable.collectiviteId, collectiviteId),
            eq(actionStatutTable.actionId, ACTION_EST_SUIVI)
          )
        )
        .then((rows) => rows[0]);

    test('Ajouter une valeur sans la sélectionner ne déclenche aucun recalcul', async () => {
      const { cleanup } = await insertFixtureEstSuivi();
      onTestFinished(() => cleanup());

      expect(await getStatutEstSuivi()).toBeUndefined();
    });

    test('Sélectionner la valeur active est_suivi(...) et calcule le statut à fait', async () => {
      const caller = router.createCaller({ user: editorUser });
      const {
        indicateurId: estSuiviIndicateurId,
        valeurIds: estSuiviValeurIds,
        cleanup,
      } = await insertFixtureEstSuivi();
      onTestFinished(() => cleanup());

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_EST_SUIVI,
        indicateurId: estSuiviIndicateurId,
        valeurs: [
          { indicateurValeurId: estSuiviValeurIds[0], typeScore: 'fait' },
        ],
      });

      expect(await getStatutEstSuivi()).toMatchObject({
        avancement: 'fait',
        avancementDetaille: null,
      });
    });

    test('Désélectionner la valeur retenue recalcule le statut, sans rester figé', async () => {
      const caller = router.createCaller({ user: editorUser });
      const {
        indicateurId: estSuiviIndicateurId,
        valeurIds: estSuiviValeurIds,
        cleanup,
      } = await insertFixtureEstSuivi();
      onTestFinished(() => cleanup());

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_EST_SUIVI,
        indicateurId: estSuiviIndicateurId,
        valeurs: [
          { indicateurValeurId: estSuiviValeurIds[0], typeScore: 'fait' },
        ],
      });
      expect(await getStatutEstSuivi()).toMatchObject({ avancement: 'fait' });

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_EST_SUIVI,
        indicateurId: estSuiviIndicateurId,
        valeurs: [],
      });

      // plus aucune valeur sélectionnée pour l'action : le statut redevient
      // non renseigné (et non l'ancien 100 %, ni un score "pas fait" auquel
      // est_suivi(...) résoudrait pourtant si on le laissait se calculer)
      expect(await getStatutEstSuivi()).toMatchObject({
        avancement: 'non_renseigne',
        avancementDetaille: null,
      });
    });

    test('Supprimer la valeur sélectionnée recalcule le statut, sans rester figé à son ancienne valeur', async () => {
      const caller = router.createCaller({ user: editorUser });
      const {
        indicateurId: estSuiviIndicateurId,
        valeurIds: estSuiviValeurIds,
        cleanup,
      } = await insertFixtureEstSuivi();
      onTestFinished(() => cleanup());

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_EST_SUIVI,
        indicateurId: estSuiviIndicateurId,
        valeurs: [
          { indicateurValeurId: estSuiviValeurIds[0], typeScore: 'fait' },
        ],
      });
      expect(await getStatutEstSuivi()).toMatchObject({ avancement: 'fait' });

      await caller.indicateurs.valeurs.delete({
        collectiviteId,
        indicateurId: estSuiviIndicateurId,
        id: estSuiviValeurIds[0],
      });

      // la sélection a été supprimée en cascade avec la valeur d'indicateur,
      // et le statut a bien été réactualisé à "non renseigné"
      expect(await getStatutEstSuivi()).toMatchObject({
        avancement: 'non_renseigne',
        avancementDetaille: null,
      });
    });

    test('Ajouter une nouvelle valeur sans la (re)sélectionner ne recalcule pas le statut, qui reste non renseigné', async () => {
      const caller = router.createCaller({ user: editorUser });
      const {
        indicateurId: estSuiviIndicateurId,
        valeurIds: estSuiviValeurIds,
        cleanup,
      } = await insertFixtureEstSuivi();
      onTestFinished(() => cleanup());

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_EST_SUIVI,
        indicateurId: estSuiviIndicateurId,
        valeurs: [
          { indicateurValeurId: estSuiviValeurIds[0], typeScore: 'fait' },
        ],
      });
      await caller.indicateurs.valeurs.delete({
        collectiviteId,
        indicateurId: estSuiviIndicateurId,
        id: estSuiviValeurIds[0],
      });
      expect(await getStatutEstSuivi()).toMatchObject({
        avancement: 'non_renseigne',
      });

      // une nouvelle valeur est ajoutée pour cet indicateur, mais jamais
      // sélectionnée pour le score de cette action
      await caller.indicateurs.valeurs.upsert({
        collectiviteId,
        indicateurId: estSuiviIndicateurId,
        dateValeur: '2021-12-31',
        resultat: 100,
      });

      expect(await getStatutEstSuivi()).toMatchObject({
        avancement: 'non_renseigne',
        avancementDetaille: null,
      });
    });
  });

  describe('Indicateur marqué non suivi (setIndicateurSuivi)', () => {
    const getIsSuivi = () =>
      databaseService.db
        .select({ isSuivi: indicateurCollectiviteTable.isSuivi })
        .from(indicateurCollectiviteTable)
        .where(
          and(
            eq(indicateurCollectiviteTable.collectiviteId, collectiviteId),
            eq(indicateurCollectiviteTable.indicateurId, indicateurId)
          )
        )
        .then((rows) => rows[0]?.isSuivi ?? true);

    afterEach(async () => {
      await databaseService.db
        .update(indicateurCollectiviteTable)
        .set({ isSuivi: true })
        .where(
          and(
            eq(indicateurCollectiviteTable.collectiviteId, collectiviteId),
            eq(indicateurCollectiviteTable.indicateurId, indicateurId)
          )
        );
    });

    /** insère une valeur dédiée : `valeurIds` a pu être supprimé par des tests précédents */
    const insertAndSelectValeur = async () => {
      const caller = router.createCaller({ user: editorUser });
      const valeur = await caller.indicateurs.valeurs.upsert({
        collectiviteId,
        indicateurId,
        dateValeur: '2020-12-31',
        resultat: 50,
      });
      assert(valeur, "échec d'insertion de la valeur de test");

      await caller.referentiels.actions.setScoreFromIndicateur({
        collectiviteId,
        actionId: ACTION_AVEC_FORMULE,
        indicateurId,
        valeurs: [{ indicateurValeurId: valeur.id, typeScore: 'fait' }],
      });
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'detaille',
        avancementDetaille: [0.5, 0, 0.5],
      });
      return valeur;
    };

    test('Marquer non suivi désélectionne la valeur et force le score, redevenir suivi redonne un statut non renseigné', async () => {
      const caller = router.createCaller({ user: editorUser });
      await insertAndSelectValeur();

      // non suivi : le flag est écrit, la valeur retenue est désélectionnée
      // et le score est forcé à 0, une décision explicite de la collectivité
      const snapshotNonSuivi =
        await caller.referentiels.actions.setIndicateurSuivi({
          collectiviteId,
          actionId: ACTION_AVEC_FORMULE,
          indicateurId,
          isSuivi: false,
        });
      expect(await getIsSuivi()).toBe(false);
      expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toEqual([]);
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'pas_fait',
        avancementDetaille: null,
      });
      expect(snapshotNonSuivi.referentielId).toBe(ReferentielIdEnum.TE);

      // redevenir suivi, sans jamais resélectionner de valeur : plus aucun
      // score forcé ni valeur sélectionnée — le statut doit redevenir non
      // renseigné (pas rester figé à "pas fait")
      await caller.referentiels.actions.setIndicateurSuivi({
        collectiviteId,
        actionId: ACTION_AVEC_FORMULE,
        indicateurId,
        isSuivi: true,
      });
      expect(await getIsSuivi()).toBe(true);
      expect(await getStatut(ACTION_AVEC_FORMULE)).toMatchObject({
        avancement: 'non_renseigne',
        avancementDetaille: null,
      });
    });

    test("Sans droit de modification de l'indicateur, rien n'est modifié", async () => {
      const { user, cleanup } = await addTestUser(databaseService, {
        collectiviteId,
        role: CollectiviteRole.LECTURE,
      });
      onTestFinished(cleanup);
      const caller = router.createCaller({
        user: getAuthUserFromUserCredentials(user),
      });

      await expect(
        caller.referentiels.actions.setIndicateurSuivi({
          collectiviteId,
          actionId: ACTION_AVEC_FORMULE,
          indicateurId,
          isSuivi: false,
        })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });

      expect(await getIsSuivi()).toBe(true);
      expect(await getStatut(ACTION_AVEC_FORMULE)).toBeUndefined();
    });

    test('Une clé API restreinte conserve le suivi, la sélection et le statut', async () => {
      await insertAndSelectValeur();
      const selection = await getValeursUtilisees(ACTION_AVEC_FORMULE);
      const statut = await getStatut(ACTION_AVEC_FORMULE);
      const caller = router.createCaller({
        user: {
          ...editorUser,
          jwtPayload: {
            ...editorUser.jwtPayload,
            permissions: ['indicateurs.valeurs.read'],
          },
        },
      });

      await expect(
        caller.referentiels.actions.setIndicateurSuivi({
          collectiviteId,
          actionId: ACTION_AVEC_FORMULE,
          indicateurId,
          isSuivi: false,
        })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(await getIsSuivi()).toBe(true);
      expect(await getValeursUtilisees(ACTION_AVEC_FORMULE)).toEqual(selection);
      expect(await getStatut(ACTION_AVEC_FORMULE)).toEqual(statut);
    });

    test("Sans droit d'écriture sur les statuts, le flag n'est pas modifié non plus", async () => {
      const caller = router.createCaller({ user: editorUser });

      // un audit en cours réserve l'écriture des statuts aux auditeurs
      await createAuditWithOnTestFinished({
        databaseService,
        collectiviteId,
        referentielId: ReferentielIdEnum.TE,
      });

      await expect(
        caller.referentiels.actions.setIndicateurSuivi({
          collectiviteId,
          actionId: ACTION_AVEC_FORMULE,
          indicateurId,
          isSuivi: false,
        })
      ).rejects.toThrow(/audit est en cours/i);

      expect(await getIsSuivi()).toBe(true);
    });

    test('Une action hors référentiel TE est refusée', async () => {
      const caller = router.createCaller({ user: editorUser });

      await expect(
        caller.referentiels.actions.setIndicateurSuivi({
          collectiviteId,
          actionId: 'cae_1.1.1',
          indicateurId,
          isSuivi: false,
        })
      ).rejects.toThrow();

      expect(await getIsSuivi()).toBe(true);
    });
  });
});
