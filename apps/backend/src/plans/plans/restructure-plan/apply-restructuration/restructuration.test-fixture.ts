import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { createEmptyExtractedAction } from '@tet/backend/plans/ai-plan-import/models/extracted-action';
import { ficheActionSecteurAttributionTable } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-action-secteur-attribution.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { StatutEnum } from '@tet/domain/plans';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { onTestFinished } from 'vitest';
import { PlanRestructurationProposition } from '../models/plan-restructuration';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
import { RESTRUCTURE_PLAN_ACTOR_ID } from '../restructure-plan.constants';

export type PlanProposeFixtureContext = {
  db: DatabaseService;
  restructurations: PlanRestructurationRepository;
  lignesEcritesExists: boolean;
};

export const PAST = new Date(Date.now() - 400 * 24 * 3600 * 1000).toISOString();

export const FICHE_TITRES = [
  'Rénover les bâtiments publics',
  'Développer les pistes cyclables',
  'Installer des panneaux solaires',
  'Réduire les déchets ménagers',
];

export const AXE_1 = 'Axe 1 Sobriété';
export const SOUS_AXE_1_1 = '1.1 Bâtiments';
export const AXE_2 = 'Axe 2 Mobilités';

export const buildProposition = (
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

export const setupPlanPropose = async ({
  db,
  restructurations,
  lignesEcritesExists,
}: PlanProposeFixtureContext) => {
  // Hooks indépendants, joués en ordre inverse : les ajouts du cas, le plan, la collectivité.
  const { collectivite, cleanup } = await addTestCollectivite(db);
  onTestFinished(cleanup);
  const collectiviteId = collectivite.id;

  const [plan] = await db.db
    .insert(axeTable)
    .values({
      nom: 'Plan repris de T&C',
      collectiviteId,
      source: 'reprise_tec',
    })
    .returning({ id: axeTable.id });
  let ficheIds: number[] = [];
  const removePlanRows = async () => {
    if (lignesEcritesExists) {
      await db.db.execute(sql`
        delete from reprise_tec.lignes_ecrites
        where table_cible = 'axe'
          and ligne_id in (select id from axe where plan = ${plan.id})`);
    }
    if (ficheIds.length > 0) {
      await db.db
        .delete(ficheActionPiloteTable)
        .where(inArray(ficheActionPiloteTable.ficheId, ficheIds));
      await db.db
        .delete(ficheActionAxeTable)
        .where(inArray(ficheActionAxeTable.ficheId, ficheIds));
      await db.db
        .delete(ficheActionTable)
        .where(inArray(ficheActionTable.id, ficheIds));
    }
    // Sous-axes du plus profond au plus haut.
    await db.db.execute(sql`
      delete from axe where plan = ${plan.id} and id <> ${plan.id}
        and parent <> ${plan.id}`);
    await db.db
      .delete(axeTable)
      .where(and(eq(axeTable.plan, plan.id), ne(axeTable.id, plan.id)));
    await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
  };
  // Une seule fois, même appelé par plusieurs hooks.
  let planRemoved: Promise<void> | undefined;
  const removePlan = () => (planRemoved ??= removePlanRows());
  onTestFinished(removePlan);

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
  ficheIds = fiches.map(({ id }) => id);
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

  return {
    planId: plan.id,
    ficheIds,
    collectiviteId,
    // Un hook par ajout, joué avant celui du plan : un utilisateur ajouté retient les fiches qu'il a modifiées.
    onCleanup: (fn: () => Promise<void>) =>
      onTestFinished(async () => {
        await removePlan().catch(() => undefined);
        await fn();
      }),
  };
};
