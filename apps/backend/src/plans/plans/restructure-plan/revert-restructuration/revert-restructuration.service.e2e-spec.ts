import { INestApplication } from '@nestjs/common';
import { ficheActionSecteurAttributionTable } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-action-secteur-attribution.table';
import { FicheSecteursAttributionRepository } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-secteurs-attribution.repository';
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
import { and, eq, ne, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { ApplyRestructurationService } from '../apply-restructuration/apply-restructuration.service';
import {
  FICHE_TITRES,
  PAST,
  setupPlanPropose as setupPlanProposeFixture,
} from '../apply-restructuration/restructuration.test-fixture';
import { planRestructurationTable } from '../models/plan-restructuration.table';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
import { ProposeRestructurationWorker } from '../propose-restructuration/propose-restructuration.worker';
import { RESTRUCTURE_PLAN_ACTOR_ID } from '../restructure-plan.constants';
import { RevertRestructurationService } from './revert-restructuration.service';

/** « Annuler » n'appelle jamais le modèle. */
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
    throw new Error('Appel au modèle interdit pendant « annuler »');
  }
}

describe('RevertRestructurationService', { timeout: 60_000 }, () => {
  let app: INestApplication;
  let db: DatabaseService;
  let apply: ApplyRestructurationService;
  let service: RevertRestructurationService;
  let restructurations: PlanRestructurationRepository;
  let lignesEcritesExists: boolean;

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
    apply = app.get(ApplyRestructurationService);
    service = app.get(RevertRestructurationService);
    restructurations = app.get(PlanRestructurationRepository);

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
    await app?.close();
  });

  const setupPlanPropose = () =>
    setupPlanProposeFixture({
      db,
      restructurations,
      lignesEcritesExists,
    });

  const readRow = async (planId: number) => {
    const [row] = await db.db
      .select()
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId));
    return row;
  };

  const readSousAxes = (planId: number) =>
    db.db
      .select({ id: axeTable.id })
      .from(axeTable)
      .where(and(eq(axeTable.plan, planId), ne(axeTable.id, planId)));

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

  test("remet le plan dans l'état d'avant l'application", async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    const before = await Promise.all(ficheIds.map(readFiche));
    const attribution0Before = await readAttribution(ficheIds[0]);
    const attribution1Before = await readAttribution(ficheIds[1]);
    expect(await apply.apply(planId)).toEqual({
      success: true,
      data: { status: 'appliquee' },
    });
    expect(await readSousAxes(planId)).toHaveLength(3);
    const applied0 = await readFiche(ficheIds[0]);
    expect({ statut: applied0.statut, jauge: applied0.jauge }).toEqual({
      statut: 'Réalisé',
      jauge: 100,
    });

    const result = await service.revert(planId);

    expect(result).toEqual({ success: true, data: undefined });
    for (const ficheId of ficheIds) {
      expect(await readAxeIdsOf(ficheId)).toEqual([planId]);
    }
    expect(await readSousAxes(planId)).toEqual([]);

    const fiche0 = await readFiche(ficheIds[0]);
    expect(fiche0.titre).toBe(FICHE_TITRES[0]);
    expect(fiche0.description).toBeNull();
    expect(fiche0.statut).toBeNull();
    expect(fiche0.jauge).toBe(0);
    expect(
      await db.db
        .select()
        .from(ficheActionPiloteTable)
        .where(eq(ficheActionPiloteTable.ficheId, ficheIds[0]))
    ).toEqual([]);
    for (const index of [1, 2, 3]) {
      const fiche = await readFiche(ficheIds[index]);
      expect({
        titre: fiche.titre,
        description: fiche.description,
        statut: fiche.statut,
        jauge: fiche.jauge,
      }).toEqual({
        titre: before[index].titre,
        description: before[index].description,
        statut: before[index].statut,
        jauge: before[index].jauge,
      });
    }

    const attribution0 = await readAttribution(ficheIds[0]);
    expect(attribution0).toMatchObject({
      origine: 'indisponible',
      secteurs: [],
      methode: attribution0Before.methode,
      justification: attribution0Before.justification,
      reponseCommuns: attribution0Before.reponseCommuns,
    });
    expect(await readAttribution(ficheIds[1])).toEqual(attribution1Before);

    const row = await readRow(planId);
    expect(row.status).toBe('annulee');
    expect(row.revertedAt).not.toBeNull();
    if (lignesEcritesExists) {
      const lignes = await db.db.execute(sql`
        select 1 from reprise_tec.lignes_ecrites
        where table_cible = 'axe' and ligne_id = any(${`{${(
          row.structureAppliquee?.axes ?? []
        )
          .map(({ id }) => id)
          .join(',')}}`}::bigint[])`);
      expect(lignes.rows).toHaveLength(0);
    }
  });

  test('remet tel quel un champ vide qui contenait du balisage', async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    await db.db
      .update(ficheActionTable)
      .set({ description: '<p></p>', modifiedAt: PAST, modifiedBy: null })
      .where(eq(ficheActionTable.id, ficheIds[0]));
    expect((await apply.apply(planId)).success).toBe(true);
    expect((await readFiche(ficheIds[0])).description).toContain(
      'Isoler les écoles et la mairie.'
    );

    expect((await service.revert(planId)).success).toBe(true);

    expect((await readFiche(ficheIds[0])).description).toBe('<p></p>');
  });

  test("une fiche modifiée après l'application bloque l'annulation", async () => {
    const { planId, ficheIds, collectiviteId, onCleanup } =
      await setupPlanPropose();
    expect((await apply.apply(planId)).success).toBe(true);
    const other = await addTestUser(db, { collectiviteId });
    onCleanup(other.cleanup);
    await db.db
      .update(ficheActionTable)
      .set({
        description: 'Réécrite par la collectivité',
        modifiedBy: other.user.id,
      })
      .where(eq(ficheActionTable.id, ficheIds[1]));

    const result = await service.revert(planId);

    expect(result).toMatchObject({
      success: false,
      error: 'PLAN_TOUCHED_SINCE_APPLY',
    });
    expect(await readSousAxes(planId)).toHaveLength(3);
    expect((await readRow(planId)).status).toBe('appliquee');
    expect((await readFiche(ficheIds[0])).titre).toBe(
      `1.1.1 ${FICHE_TITRES[0]}`
    );
  });

  test("une fiche sortie du plan après l'application bloque l'annulation", async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    expect((await apply.apply(planId)).success).toBe(true);
    await db.db
      .delete(ficheActionAxeTable)
      .where(eq(ficheActionAxeTable.ficheId, ficheIds[2]));

    const result = await service.revert(planId);

    expect(result).toMatchObject({
      success: false,
      error: 'PLAN_TOUCHED_SINCE_APPLY',
    });
    expect(await readSousAxes(planId)).toHaveLength(3);
  });

  test("refuse d'annuler un plan non appliqué", async () => {
    const { planId, ficheIds } = await setupPlanPropose();

    const result = await service.revert(planId);

    expect(result).toMatchObject({ success: false, error: 'NOT_APPLIED' });
    expect((await readRow(planId)).status).toBe('proposee');
    expect(await readAxeIdsOf(ficheIds[0])).toEqual([planId]);
  });

  test("supprime la ligne de secteurs que l'application a créée", async () => {
    const { planId, ficheIds } = await setupPlanPropose();
    await db.db
      .delete(ficheActionSecteurAttributionTable)
      .where(eq(ficheActionSecteurAttributionTable.ficheId, ficheIds[0]));
    expect((await apply.apply(planId)).success).toBe(true);
    expect((await readAttribution(ficheIds[0])).origine).toBe('import_ia');

    expect((await service.revert(planId)).success).toBe(true);

    expect(await readAttribution(ficheIds[0])).toBeUndefined();
  });

  test("des secteurs saisis à la main après l'application bloquent l'annulation", async () => {
    const { planId, ficheIds, collectiviteId, onCleanup } =
      await setupPlanPropose();
    expect((await apply.apply(planId)).success).toBe(true);
    const other = await addTestUser(db, { collectiviteId });
    onCleanup(other.cleanup);
    await app.get(FicheSecteursAttributionRepository).upsertManuelle({
      ficheId: ficheIds[0],
      secteurs: ['eau'],
      modifiedBy: other.user.id,
    });

    const result = await service.revert(planId);

    expect(result).toMatchObject({
      success: false,
      error: 'PLAN_TOUCHED_SINCE_APPLY',
    });
    expect(await readAttribution(ficheIds[0])).toMatchObject({
      origine: 'manuelle',
      secteurs: ['eau'],
    });
    expect(await readSousAxes(planId)).toHaveLength(3);
    expect((await readRow(planId)).status).toBe('appliquee');
  });
});
