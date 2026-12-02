import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { getTestApp, getTestDatabase } from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { planRestructurationTable } from './models/plan-restructuration.table';
import { PlanRestructurationRepository } from './plan-restructuration.repository';

describe('PlanRestructurationRepository', () => {
  let db: DatabaseService;
  let repository: PlanRestructurationRepository;
  let collectiviteId: number;
  let planId: number;
  let cleanupCollectivite: () => Promise<void>;

  beforeAll(async () => {
    const app = await getTestApp();
    db = await getTestDatabase(app);
    repository = new PlanRestructurationRepository(db);
    const { collectivite, cleanup } = await addTestCollectivite(db);
    collectiviteId = collectivite.id;
    cleanupCollectivite = cleanup;
    const [plan] = await db.db
      .insert(axeTable)
      .values({ nom: 'Plan repris', collectiviteId })
      .returning({ id: axeTable.id });
    planId = plan.id;
  });

  afterAll(async () => {
    await db.db.delete(axeTable).where(eq(axeTable.id, planId));
    await cleanupCollectivite();
  });

  const row = async () => {
    const [found] = await db.db
      .select()
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId));
    return found;
  };
  const reset = () =>
    db.db
      .delete(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId));
  const plan = () => ({ planId, demarcheId: null, collectiviteId });

  test('enqueue crée une ligne en_file', async () => {
    await reset();
    expect(await repository.enqueue(plan())).not.toBeNull();
    const created = await row();
    expect(created.status).toBe('en_file');
    expect(created.collectiviteId).toBe(collectiviteId);
  });

  test.each(['proposee', 'appliquee'] as const)(
    'enqueue rend false et ne change rien sur une ligne %s',
    async (status) => {
      await reset();
      await repository.enqueue(plan());
      await db.db
        .update(planRestructurationTable)
        .set({ status })
        .where(eq(planRestructurationTable.planId, planId));
      expect(await repository.enqueue(plan())).toBeNull();
      expect((await row()).status).toBe(status);
    }
  );

  test('enqueue remet en_file une ligne en échec et vide la proposition', async () => {
    await reset();
    await repository.enqueue(plan());
    await repository.markEchec(planId, 'erreur_modele', 'boom');
    await db.db
      .update(planRestructurationTable)
      .set({ proposition: { version: 1 } as never })
      .where(eq(planRestructurationTable.planId, planId));
    expect(await repository.enqueue(plan())).not.toBeNull();
    const after = await row();
    expect(after.status).toBe('en_file');
    expect(after.proposition).toBeNull();
    expect(after.erreur).toBeNull();
    expect(after.motif).toBeNull();
  });

  test('enqueue laisse une ligne en_file récente, reprend une ligne en_file restée plus d’une heure', async () => {
    await reset();
    await repository.enqueue(plan());
    expect(await repository.enqueue(plan())).toBeNull();

    const stale = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    await db.db
      .update(planRestructurationTable)
      .set({ createdAt: stale, erreur: 'job perdu' })
      .where(eq(planRestructurationTable.planId, planId));

    const enqueuedAt = await repository.enqueue(plan());
    const after = await row();
    expect(enqueuedAt).toBe(after.createdAt);
    expect(after.status).toBe('en_file');
    expect(after.erreur).toBeNull();
    expect(new Date(after.createdAt).getTime()).toBeGreaterThan(
      Date.now() - 60_000
    );
  });

  test('saveProposition, markEcartee, markAppliquee, markAnnulee, list, get', async () => {
    await reset();
    await repository.enqueue(plan());
    await repository.saveProposition(planId, {
      status: 'proposee',
      motif: null,
      fichierId: 12,
      proposition: { version: 1 } as never,
    });
    const proposed = await repository.get(planId);
    expect(proposed?.status).toBe('proposee');
    expect(proposed?.fichierId).toBe(12);
    expect(proposed?.proposedAt).not.toBeNull();
    const summary = (
      await repository.listSummaries({ status: 'proposee' })
    ).find((r) => r.planId === planId);
    expect(summary?.fichierId).toBe(12);
    expect(summary).not.toHaveProperty('proposition');
    expect(summary).not.toHaveProperty('avant');
    expect(summary).not.toHaveProperty('structureAppliquee');
    expect(await repository.listProposedPlanIds(100)).toContain(planId);

    await repository.markEcartee(planId, 'seuil_non_atteint');
    expect((await row()).motif).toBe('seuil_non_atteint');
    expect((await row()).status).toBe('ecartee');

    await db.db.transaction(async (tx) => {
      await repository.markAppliquee(
        planId,
        {
          structureAppliquee: { axes: [{ id: 1, path: ['A'] }] },
          avant: [],
          counts: {
            fichesRangees: 3,
            fichesEnrichies: 2,
            secteursPoses: 1,
            titresNumerotes: 3,
          },
        },
        tx
      );
    });
    const applied = await row();
    expect(applied.status).toBe('appliquee');
    expect(applied.appliedAt).not.toBeNull();
    expect(applied.fichesRangees).toBe(3);
    expect(applied.titresNumerotes).toBe(3);

    await db.db.transaction(async (tx) => {
      await repository.markAnnulee(planId, tx);
    });
    const cancelled = await row();
    expect(cancelled.status).toBe('annulee');
    expect(cancelled.revertedAt).not.toBeNull();
  });

  test('enqueue repart sur une ligne annulée', async () => {
    expect(await repository.enqueue(plan())).not.toBeNull();
    expect((await row()).status).toBe('en_file');
  });

  test('une écriture attendue depuis en_file laisse intacte une ligne appliquée', async () => {
    await reset();
    await repository.enqueue(plan());
    await db.db
      .update(planRestructurationTable)
      .set({ status: 'appliquee' })
      .where(eq(planRestructurationTable.planId, planId));

    expect(
      await repository.saveProposition(
        planId,
        {
          status: 'proposee',
          motif: null,
          fichierId: 12,
          proposition: { version: 1 } as never,
        },
        'en_file'
      )
    ).toBe(false);
    expect(await repository.markEcartee(planId, 'plan_touche', 'en_file')).toBe(
      false
    );
    expect(
      await repository.markEchec(planId, 'erreur_modele', 'boom', 'en_file')
    ).toBe(false);

    const after = await row();
    expect(after.status).toBe('appliquee');
    expect(after.proposition).toBeNull();
    expect(after.motif).toBeNull();
    expect(after.erreur).toBeNull();
  });
});
