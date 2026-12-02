import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { getTestApp, getTestDatabase } from '@tet/backend/test';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { and, eq, sql } from 'drizzle-orm';
import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  onTestFinished,
  test,
} from 'vitest';
import { PlanToucheRepository } from './plan-touche.repository';

const HOUR = 3600 * 1000;

describe('PlanToucheRepository', () => {
  let db: DatabaseService;
  let repository: PlanToucheRepository;
  let collectiviteId: number;
  let actorId: string;
  let otherUserId: string;
  let repriseRegistryExists: boolean;

  const past = new Date(Date.now() - 48 * HOUR).toISOString();
  const reference = new Date(Date.now() - HOUR);

  beforeAll(async () => {
    const app = await getTestApp();
    db = await getTestDatabase(app);
    repository = new PlanToucheRepository(db);
    const { rows } = await db.db.execute<{ exists: boolean }>(
      sql`select to_regclass('reprise_tec.correspondance') is not null
            and to_regclass('reprise_tec.staging_action') is not null as exists`
    );
    repriseRegistryExists = rows[0].exists;
  });

  // Hooks joués en ordre inverse de leur enregistrement : fiches et axes, puis utilisateurs, puis collectivité.
  beforeEach(async () => {
    const { collectivite, cleanup } = await addTestCollectivite(db);
    collectiviteId = collectivite.id;
    onTestFinished(cleanup);
    const actor = await addTestUser(db, { collectiviteId });
    actorId = actor.user.id;
    onTestFinished(actor.cleanup);
    const other = await addTestUser(db, { collectiviteId });
    otherUserId = other.user.id;
    onTestFinished(other.cleanup);
  });

  const addPlan = async () => {
    const [plan] = await db.db
      .insert(axeTable)
      .values({
        nom: 'Plan repris',
        collectiviteId,
        source: 'reprise_tec',
        createdAt: past,
        modifiedAt: past,
      })
      .returning({ id: axeTable.id });
    onTestFinished(async () => {
      await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
    });
    return plan.id;
  };

  const addFiche = async (axeId: number, modifiedBy: string | null = null) => {
    const [fiche] = await db.db
      .insert(ficheActionTable)
      .values({
        titre: 'Fiche reprise',
        collectiviteId,
        createdAt: past,
        modifiedAt: past,
        modifiedBy,
      })
      .returning({ id: ficheActionTable.id });
    onTestFinished(async () => {
      await db.db
        .delete(ficheActionAxeTable)
        .where(eq(ficheActionAxeTable.ficheId, fiche.id));
      await db.db
        .delete(ficheActionTable)
        .where(eq(ficheActionTable.id, fiche.id));
    });
    await db.db
      .insert(ficheActionAxeTable)
      .values({ ficheId: fiche.id, axeId, createdBy: actorId });
    return fiche.id;
  };

  const addSousAxe = async (planId: number) => {
    const [axe] = await db.db
      .insert(axeTable)
      .values({
        nom: 'Sous-axe',
        collectiviteId,
        parent: planId,
        createdAt: past,
        modifiedAt: past,
      })
      .returning({ id: axeTable.id });
    onTestFinished(async () => {
      await db.db.delete(axeTable).where(eq(axeTable.id, axe.id));
    });
    return axe.id;
  };

  const setup = async () => {
    const planId = await addPlan();
    const fiches = [
      await addFiche(planId),
      await addFiche(planId),
      await addFiche(planId),
    ];
    return { planId, fiches };
  };

  const isTouched = (
    planId: number,
    knownAxeIds: number[] = [],
    ref = reference
  ) => repository.isTouched(planId, { reference: ref, actorId, knownAxeIds });

  test('un plan intact n’est pas touché', async () => {
    const { planId } = await setup();
    expect(await isTouched(planId)).toBe(false);
  });

  // Ce que fait UpsertPlanService : nom, modified_by et modified_at.
  test('un plan renommé est touché', async () => {
    const { planId } = await setup();
    await db.db
      .update(axeTable)
      .set({ nom: 'Autre nom', modifiedBy: otherUserId })
      .where(eq(axeTable.id, planId));
    expect(await isTouched(planId)).toBe(true);
  });

  test('un sous-axe ajouté est touché', async () => {
    const { planId } = await setup();
    await addSousAxe(planId);
    expect(await isTouched(planId)).toBe(true);
  });

  test('une fiche modifiée est touchée', async () => {
    const { planId, fiches } = await setup();
    await db.db
      .update(ficheActionTable)
      .set({ titre: 'Modifiée', modifiedBy: otherUserId })
      .where(eq(ficheActionTable.id, fiches[0]));
    expect(await isTouched(planId)).toBe(true);
  });

  test('une fiche supprimée est touchée', async () => {
    const { planId, fiches } = await setup();
    await db.db
      .update(ficheActionTable)
      .set({ deleted: true })
      .where(eq(ficheActionTable.id, fiches[0]));
    expect(await isTouched(planId)).toBe(true);
  });

  test('une fiche liée à un autre plan est touchée', async () => {
    const { planId, fiches } = await setup();
    const otherPlanId = await addPlan();
    await db.db
      .insert(ficheActionAxeTable)
      .values({ ficheId: fiches[0], axeId: otherPlanId, createdBy: actorId });
    expect(await isTouched(planId)).toBe(true);
  });

  test('un sous-axe connu et des fiches écrites par l’acteur avant la référence ne touchent pas', async () => {
    const planId = await addPlan();
    const sousAxeId = await addSousAxe(planId);
    await addFiche(planId, actorId);
    await addFiche(sousAxeId, actorId);
    expect(await isTouched(planId, [sousAxeId])).toBe(false);
    expect(await isTouched(planId, [])).toBe(true);
  });

  test('une écriture de notre compte après la référence ne touche pas le plan', async () => {
    const { planId, fiches } = await setup();
    const later = new Date(Date.now() + HOUR).toISOString();
    await db.db
      .update(ficheActionTable)
      .set({ modifiedAt: later, modifiedBy: actorId })
      .where(eq(ficheActionTable.id, fiches[0]));
    expect(await isTouched(planId)).toBe(false);

    await db.db
      .update(ficheActionTable)
      .set({ modifiedAt: later, modifiedBy: null })
      .where(eq(ficheActionTable.id, fiches[1]));
    expect(await isTouched(planId)).toBe(true);
  });

  // Le registre de la reprise n'existe qu'en production et dans sa copie locale.
  test('une fiche reprise retirée du plan est touchée', async (context) => {
    if (!repriseRegistryExists) context.skip();
    const { planId, fiches } = await setup();
    // Identifiants T&C négatifs : jamais ceux de la reprise réelle.
    const demarcheTecId = -planId;
    const actionTecIds = fiches.map((ficheId) => -ficheId);
    onTestFinished(async () => {
      await db.db.execute(sql`
        delete from reprise_tec.staging_action
        where id = any(${`{${actionTecIds.join(',')}}`}::bigint[])`);
      await db.db.execute(sql`
        delete from reprise_tec.correspondance
        where (table_cible = 'axe' and tec_id = ${demarcheTecId})
           or (table_cible = 'fiche_action'
               and tec_id = any(${`{${actionTecIds.join(',')}}`}::bigint[]))`);
    });
    await db.db.execute(sql`
      insert into reprise_tec.correspondance (table_cible, tec_id, tet_id)
      values ('axe', ${demarcheTecId}, ${planId})`);
    for (const [index, ficheId] of fiches.entries()) {
      await db.db.execute(sql`
        insert into reprise_tec.staging_action (id, demarche_id)
        values (${actionTecIds[index]}, ${demarcheTecId})`);
      await db.db.execute(sql`
        insert into reprise_tec.correspondance (table_cible, tec_id, tet_id)
        values ('fiche_action', ${actionTecIds[index]}, ${ficheId})`);
    }
    const sousAxeId = await addSousAxe(planId);
    await db.db
      .update(ficheActionAxeTable)
      .set({ axeId: sousAxeId })
      .where(
        and(
          eq(ficheActionAxeTable.ficheId, fiches[1]),
          eq(ficheActionAxeTable.axeId, planId)
        )
      );
    expect(await isTouched(planId, [sousAxeId])).toBe(false);

    await db.db
      .delete(ficheActionAxeTable)
      .where(eq(ficheActionAxeTable.ficheId, fiches[0]));
    expect(await isTouched(planId, [sousAxeId])).toBe(true);
  });
});
