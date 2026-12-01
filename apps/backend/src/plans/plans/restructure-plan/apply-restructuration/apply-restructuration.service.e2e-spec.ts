import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { createEmptyExtractedAction } from '@tet/backend/plans/ai-plan-import/models/extracted-action';
import { ficheActionSecteurAttributionTable } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-action-secteur-attribution.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { getDisposableTestApp, getTestDatabase } from '@tet/backend/test';
import {
  addTestUser,
  addTestUserWithIdIfAbsent,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { LlmRepository } from '@tet/backend/utils/llm/repositories/llm.repository';
import { StatutEnum } from '@tet/domain/plans';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { PlanRestructurationProposition } from '../models/plan-restructuration';
import { planRestructurationTable } from '../models/plan-restructuration.table';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
import { ProposeRestructurationRepository } from '../propose-restructuration/propose-restructuration.repository';
import { ProposeRestructurationService } from '../propose-restructuration/propose-restructuration.service';
import { ProposeRestructurationWorker } from '../propose-restructuration/propose-restructuration.worker';
import { RESTRUCTURE_PLAN_ACTOR_ID } from '../restructure-plan.constants';
import { ApplyRestructurationService } from './apply-restructuration.service';

const PAST = new Date(Date.now() - 400 * 24 * 3600 * 1000).toISOString();

const FICHE_TITRES = [
  'Rénover les bâtiments publics',
  'Développer les pistes cyclables',
  'Installer des panneaux solaires',
  'Réduire les déchets ménagers',
];

const AXE_1 = 'Axe 1 Sobriété';
const SOUS_AXE_1_1 = '1.1 Bâtiments';
const AXE_2 = 'Axe 2 Mobilités';

/** « Appliquer » n'appelle jamais le modèle. */
class ForbiddenLlmRepository extends LlmRepository {
  readonly maxConcurrentCalls = 1;
  readonly maxInputTokensPerMinute = null;
  readonly maxRequestsPerMinute = null;
  readonly capabilities = { ocr: false, strategy: 'whole-document' as const };

  maxInputTokensFor(): number {
    return 1;
  }

  modelFor(): string {
    return 'interdit';
  }

  async complete(): Promise<never> {
    throw new Error('Appel au modèle interdit pendant « appliquer »');
  }
}

const buildProposition = (
  ficheIds: number[]
): PlanRestructurationProposition => ({
  version: 1,
  document: {
    origin: 'case_programme',
    fichierId: 1,
    filename: 'programme-actions.pdf',
  },
  actions: [
    createEmptyExtractedAction({
      axe: AXE_1,
      sousAxe: SOUS_AXE_1_1,
      titre: FICHE_TITRES[0],
      description: 'Isoler les écoles et la mairie.',
      personnePilote: 'Jeanne Martin',
      statut: StatutEnum.REALISE,
      secteurs: { secteurs: ['tertiaire'], justification: 'Bâtiments.' },
    }),
    createEmptyExtractedAction({
      axe: AXE_2,
      titre: FICHE_TITRES[1],
      description: 'Relier les communes.',
      secteurs: { secteurs: ['transport_routier'], justification: 'Vélo.' },
    }),
    createEmptyExtractedAction({
      axe: AXE_1,
      sousAxe: SOUS_AXE_1_1,
      titre: FICHE_TITRES[2],
      description: 'Toitures des gymnases.',
    }),
  ],
  fiches: [
    {
      ficheId: ficheIds[0],
      match: 'numero',
      actionIndex: 0,
      axisPath: [AXE_1, SOUS_AXE_1_1],
      titre: `1.1.1 ${FICHE_TITRES[0]}`,
      enrich: true,
    },
    {
      ficheId: ficheIds[1],
      match: 'titre_exact',
      actionIndex: 1,
      axisPath: [AXE_2],
      titre: null,
      enrich: true,
    },
    {
      ficheId: ficheIds[2],
      match: 'titre_proche',
      actionIndex: 2,
      axisPath: [AXE_1, SOUS_AXE_1_1],
      titre: null,
      enrich: false,
    },
    {
      ficheId: ficheIds[3],
      match: 'aucun',
      actionIndex: null,
      axisPath: [],
      titre: null,
      enrich: false,
    },
  ],
  stats: { fiches: 4, rapprochees: 3, actionsSansFiche: 0, coverage: 0.75 },
});

describe('ApplyRestructurationService', { timeout: 60_000 }, () => {
  let app: INestApplication;
  let db: DatabaseService;
  let service: ApplyRestructurationService;
  let restructurations: PlanRestructurationRepository;
  let lignesEcritesExists: boolean;
  const cleanups: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    app = await getDisposableTestApp({
      overrides: (moduleBuilder) => {
        moduleBuilder
          .overrideProvider(ProposeRestructurationWorker)
          .useValue({ onModuleInit: () => undefined });
        moduleBuilder
          .overrideProvider(LlmService)
          .useValue(new LlmService(new ForbiddenLlmRepository()));
      },
    });
    db = await getTestDatabase(app);
    service = app.get(ApplyRestructurationService);
    restructurations = app.get(PlanRestructurationRepository);

    // Compte partagé par plusieurs specs : la fixture ne le supprime jamais.
    await addTestUserWithIdIfAbsent(db, {
      id: RESTRUCTURE_PLAN_ACTOR_ID,
      email: 'system@territoires-en-transitions.fr',
    });

    const { rows } = await db.db.execute<{ exists: boolean }>(
      sql`select to_regclass('reprise_tec.lignes_ecrites') is not null as exists`
    );
    lignesEcritesExists = rows[0].exists;
  });

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) {
      await cleanup();
    }
    await app?.close();
  });

  const setupPlanPropose = async () => {
    const { collectivite, cleanup } = await addTestCollectivite(db);
    const collectiviteId = collectivite.id;

    const [plan] = await db.db
      .insert(axeTable)
      .values({
        nom: 'Plan repris de T&C',
        collectiviteId,
        source: 'reprise_tec',
      })
      .returning({ id: axeTable.id });

    const fiches = await db.db
      .insert(ficheActionTable)
      .values(
        FICHE_TITRES.map((titre, index) => ({
          titre,
          collectiviteId,
          description: index === 1 ? '<p>Déjà décrite</p>' : null,
          statut: index === 0 ? null : StatutEnum.EN_COURS,
          jauge: index === 0 ? 0 : 40,
          createdAt: PAST,
          modifiedAt: PAST,
          modifiedBy: null,
        }))
      )
      .returning({ id: ficheActionTable.id });
    const ficheIds = fiches.map(({ id }) => id);
    await db.db.insert(ficheActionAxeTable).values(
      ficheIds.map((ficheId) => ({
        ficheId,
        axeId: plan.id,
        createdBy: RESTRUCTURE_PLAN_ACTOR_ID,
      }))
    );
    await db.db.insert(ficheActionSecteurAttributionTable).values([
      { ficheId: ficheIds[0], secteurs: [], origine: 'indisponible' },
      { ficheId: ficheIds[1], secteurs: ['eau'], origine: 'manuelle' },
    ]);

    await restructurations.enqueue({
      planId: plan.id,
      demarcheId: null,
      collectiviteId,
    });
    await restructurations.saveProposition(
      plan.id,
      {
        status: 'proposee',
        motif: null,
        fichierId: 1,
        proposition: buildProposition(ficheIds),
      },
      'en_file'
    );

    const extraCleanups: Array<() => Promise<void>> = [];
    cleanups.push(async () => {
      if (lignesEcritesExists) {
        await db.db.execute(sql`
          delete from reprise_tec.lignes_ecrites
          where table_cible = 'axe'
            and ligne_id in (select id from axe where plan = ${plan.id})`);
      }
      await db.db
        .delete(ficheActionPiloteTable)
        .where(inArray(ficheActionPiloteTable.ficheId, ficheIds));
      await db.db
        .delete(ficheActionAxeTable)
        .where(inArray(ficheActionAxeTable.ficheId, ficheIds));
      await db.db
        .delete(ficheActionTable)
        .where(inArray(ficheActionTable.id, ficheIds));
      // Sous-axes du plus profond au plus haut.
      await db.db.execute(sql`
        delete from axe where plan = ${plan.id} and id <> ${plan.id}
          and parent <> ${plan.id}`);
      await db.db
        .delete(axeTable)
        .where(and(eq(axeTable.plan, plan.id), ne(axeTable.id, plan.id)));
      await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
      for (const extraCleanup of extraCleanups) {
        await extraCleanup();
      }
      await cleanup();
    });

    return {
      planId: plan.id,
      ficheIds,
      collectiviteId,
      onCleanup: (fn: () => Promise<void>) => extraCleanups.push(fn),
    };
  };

  const readRow = async (planId: number) => {
    const [row] = await db.db
      .select()
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId));
    return row;
  };

  const readSousAxes = (planId: number) =>
    db.db
      .select({ id: axeTable.id, nom: axeTable.nom, parent: axeTable.parent })
      .from(axeTable)
      .where(and(eq(axeTable.plan, planId), ne(axeTable.id, planId)))
      .orderBy(asc(axeTable.id));

  const readAxeIdsOf = async (ficheId: number) =>
    (
      await db.db
        .select({ axeId: ficheActionAxeTable.axeId })
        .from(ficheActionAxeTable)
        .where(eq(ficheActionAxeTable.ficheId, ficheId))
    ).map(({ axeId }) => axeId);

  const readFiche = async (ficheId: number) => {
    const [fiche] = await db.db
      .select()
      .from(ficheActionTable)
      .where(eq(ficheActionTable.id, ficheId));
    return fiche;
  };

  const readAttribution = async (ficheId: number) => {
    const [row] = await db.db
      .select()
      .from(ficheActionSecteurAttributionTable)
      .where(eq(ficheActionSecteurAttributionTable.ficheId, ficheId));
    return row;
  };

  test('range les fiches, remplit les champs vides et pose les secteurs', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    const fiche3Before = await readFiche(ficheIds[3]);

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'appliquee' } });

    const sousAxes = await readSousAxes(planId);
    expect(sousAxes).toHaveLength(3);
    const axe1 = sousAxes.find(({ nom }) => nom === AXE_1);
    const sousAxe11 = sousAxes.find(({ nom }) => nom === SOUS_AXE_1_1);
    const axe2 = sousAxes.find(({ nom }) => nom === AXE_2);
    expect(axe1?.parent).toBe(planId);
    expect(axe2?.parent).toBe(planId);
    expect(sousAxe11?.parent).toBe(axe1?.id);

    expect(await readAxeIdsOf(ficheIds[0])).toEqual([sousAxe11?.id]);
    expect(await readAxeIdsOf(ficheIds[1])).toEqual([axe2?.id]);
    expect(await readAxeIdsOf(ficheIds[2])).toEqual([sousAxe11?.id]);
    expect(await readAxeIdsOf(ficheIds[3])).toEqual([planId]);

    const fiche0 = await readFiche(ficheIds[0]);
    expect(fiche0.titre).toBe(`1.1.1 ${FICHE_TITRES[0]}`);
    expect(fiche0.description).toContain('Isoler les écoles et la mairie.');
    expect(fiche0.modifiedBy).toBe(RESTRUCTURE_PLAN_ACTOR_ID);
    expect(fiche0.statut).toBe(StatutEnum.REALISE);
    expect(fiche0.jauge).toBe(100);
    const pilotes = await db.db
      .select()
      .from(ficheActionPiloteTable)
      .where(eq(ficheActionPiloteTable.ficheId, ficheIds[0]));
    expect(pilotes).toHaveLength(1);

    const fiche1 = await readFiche(ficheIds[1]);
    expect(fiche1.titre).toBe(FICHE_TITRES[1]);
    expect(fiche1.description).toBe('<p>Déjà décrite</p>');
    expect(fiche1.jauge).toBe(40);

    const fiche2 = await readFiche(ficheIds[2]);
    expect(fiche2.description).toBeNull();

    expect(await readFiche(ficheIds[3])).toEqual(fiche3Before);

    const attribution0 = await readAttribution(ficheIds[0]);
    expect(attribution0.origine).toBe('import_ia');
    expect(attribution0.secteurs).toEqual(['tertiaire']);
    const attribution1 = await readAttribution(ficheIds[1]);
    expect(attribution1.origine).toBe('manuelle');
    expect(attribution1.secteurs).toEqual(['eau']);

    const row = await readRow(planId);
    expect(row.status).toBe('appliquee');
    expect(row.appliedAt).not.toBeNull();
    expect(row.fichesRangees).toBe(3);
    expect(row.fichesEnrichies).toBe(1);
    expect(row.secteursPoses).toBe(1);
    expect(row.titresNumerotes).toBe(1);
    expect(row.structureAppliquee?.axes).toEqual(
      expect.arrayContaining([
        { id: axe1?.id, path: [AXE_1] },
        { id: sousAxe11?.id, path: [AXE_1, SOUS_AXE_1_1] },
        { id: axe2?.id, path: [AXE_2] },
      ])
    );
    expect(row.avant).toHaveLength(3);
    const avant0 = row.avant?.find(({ ficheId }) => ficheId === ficheIds[0]);
    expect(avant0).toEqual({
      ficheId: ficheIds[0],
      titre: FICHE_TITRES[0],
      axeIds: [planId],
      filledFields: expect.arrayContaining([
        'description',
        'pilotes',
        'statut',
      ]),
      secteurs: {
        origine: 'indisponible',
        secteurs: [],
        methode: null,
        justification: null,
        reponseCommuns: null,
      },
      secteursEcrits: true,
      jauge: 0,
    });
    expect(avant0?.filledFields).not.toContain('titre');
    expect(avant0?.filledFields).not.toContain('axes');
    const avant1 = row.avant?.find(({ ficheId }) => ficheId === ficheIds[1]);
    expect(avant1).toEqual({
      ficheId: ficheIds[1],
      titre: FICHE_TITRES[1],
      axeIds: [planId],
      filledFields: [],
      secteurs: {
        origine: 'manuelle',
        secteurs: ['eau'],
        methode: null,
        justification: null,
        reponseCommuns: null,
      },
      secteursEcrits: false,
    });
    expect(avant1).not.toHaveProperty('jauge');

    if (lignesEcritesExists) {
      const lignes = await db.db.execute<{ ligne_id: string }>(sql`
        select ligne_id from reprise_tec.lignes_ecrites
        where table_cible = 'axe'
          and ligne_id in (select id from axe where plan = ${planId})`);
      expect(
        lignes.rows.map(({ ligne_id }) => Number(ligne_id)).sort()
      ).toEqual(sousAxes.map(({ id }) => id).sort());
    }
  });

  test("n'écrit pas le statut quand la jauge est déjà saisie", async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    await db.db
      .update(ficheActionTable)
      .set({ jauge: 30, modifiedAt: PAST, modifiedBy: null })
      .where(eq(ficheActionTable.id, ficheIds[0]));

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'appliquee' } });
    const fiche0 = await readFiche(ficheIds[0]);
    expect(fiche0.statut).toBeNull();
    expect(fiche0.jauge).toBe(30);
    expect(fiche0.description).toContain('Isoler les écoles et la mairie.');
    const avant0 = (await readRow(planId)).avant?.find(
      ({ ficheId }) => ficheId === ficheIds[0]
    );
    expect(avant0?.filledFields).not.toContain('statut');
    expect(avant0).not.toHaveProperty('jauge');
  });

  test('un plan touché après la proposition est écarté sans rien écrire', async () => {
    const { planId, ficheIds, collectiviteId, onCleanup } =
      await setupPlanPropose();
    const other = await addTestUser(db, { collectiviteId });
    onCleanup(other.cleanup);
    await db.db
      .update(ficheActionTable)
      .set({ titre: 'Modifiée par la collectivité', modifiedBy: other.user.id })
      .where(eq(ficheActionTable.id, ficheIds[0]));

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'ecartee' } });
    const row = await readRow(planId);
    expect(row.status).toBe('ecartee');
    expect(row.motif).toBe('plan_touche');
    expect(await readSousAxes(planId)).toEqual([]);
    expect(await readAxeIdsOf(ficheIds[1])).toEqual([planId]);
    expect((await readAttribution(ficheIds[0])).origine).toBe('indisponible');
  });

  test('une fiche retirée du plan après la proposition écarte le plan', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    await db.db
      .delete(ficheActionAxeTable)
      .where(eq(ficheActionAxeTable.ficheId, ficheIds[2]));

    const result = await service.apply(planId);

    expect(result).toEqual({ success: true, data: { status: 'ecartee' } });
    expect((await readRow(planId)).motif).toBe('plan_touche');
    expect(await readSousAxes(planId)).toEqual([]);
    expect(await readAxeIdsOf(ficheIds[2])).toEqual([]);
  });

  test('un second « appliquer » est refusé et ne crée rien', async () => {
    const { planId } = await setupPlanPropose();
    expect(await service.apply(planId)).toEqual({
      success: true,
      data: { status: 'appliquee' },
    });

    const second = await service.apply(planId);

    expect(second).toMatchObject({ success: false, error: 'NOT_PROPOSED' });
    expect(await readSousAxes(planId)).toHaveLength(3);
    expect((await readRow(planId)).status).toBe('appliquee');
  });

  test('le job applique la proposition seulement quand autoApply est demandé', async () => {
    const { planId } = await setupPlanPropose();
    const worker = new ProposeRestructurationWorker(
      app.get(ProposeRestructurationService),
      app.get(ProposeRestructurationRepository),
      service
    );

    await worker.run({ planId, autoApply: false });
    expect((await readRow(planId)).status).toBe('proposee');
    expect(await readSousAxes(planId)).toEqual([]);

    await worker.run({ planId, autoApply: true });
    expect((await readRow(planId)).status).toBe('appliquee');
    expect(await readSousAxes(planId)).toHaveLength(3);
  });
});
