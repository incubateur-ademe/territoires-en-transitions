import { Injectable } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import {
  AvantFiche,
  PlanRestructurationMotif,
  PlanRestructurationProposition,
  PlanRestructurationStatus,
  StructureAppliquee,
} from './models/plan-restructuration';
import {
  PlanRestructuration,
  planRestructurationTable,
} from './models/plan-restructuration.table';
import { RESTRUCTURATION_EN_FILE_STALE_MS } from './restructure-plan.constants';

/** Statuts d'où un plan peut repartir en file ; les autres restent figés. */
const REQUEUEABLE_STATUSES = [
  'echec',
  'ecartee',
  'a_relire',
  'annulee',
] as const satisfies PlanRestructurationStatus[];

/** Colonnes scalaires : ni proposition, ni état d'avant, ni structure posée. */
const summaryColumns = {
  planId: planRestructurationTable.planId,
  demarcheId: planRestructurationTable.demarcheId,
  collectiviteId: planRestructurationTable.collectiviteId,
  status: planRestructurationTable.status,
  motif: planRestructurationTable.motif,
  fichierId: planRestructurationTable.fichierId,
  fichesRangees: planRestructurationTable.fichesRangees,
  fichesEnrichies: planRestructurationTable.fichesEnrichies,
  secteursPoses: planRestructurationTable.secteursPoses,
  titresNumerotes: planRestructurationTable.titresNumerotes,
  erreur: planRestructurationTable.erreur,
  createdAt: planRestructurationTable.createdAt,
  proposedAt: planRestructurationTable.proposedAt,
  appliedAt: planRestructurationTable.appliedAt,
  revertedAt: planRestructurationTable.revertedAt,
};

export type PlanRestructurationSummary = Pick<
  PlanRestructuration,
  keyof typeof summaryColumns
>;

export type AppliedCounts = {
  fichesRangees: number;
  fichesEnrichies: number;
  secteursPoses: number;
  titresNumerotes: number;
};

@Injectable()
export class PlanRestructurationRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /**
   * Rend le `created_at` remis à zéro, tel que lu en base (microsecondes),
   * génération du job ; null si une ligne
   * existe déjà dans un statut qui ne se rejoue pas. Une ligne `en_file`
   * depuis plus d'une heure (job perdu) repart.
   */
  async enqueue(
    plan: { planId: number; demarcheId: number | null; collectiviteId: number },
    tx?: Transaction
  ): Promise<string | null> {
    const rows = await (tx ?? this.db)
      .insert(planRestructurationTable)
      .values({
        planId: plan.planId,
        demarcheId: plan.demarcheId,
        collectiviteId: plan.collectiviteId,
        status: 'en_file',
      })
      .onConflictDoUpdate({
        target: planRestructurationTable.planId,
        set: {
          demarcheId: plan.demarcheId,
          collectiviteId: plan.collectiviteId,
          status: 'en_file',
          motif: null,
          fichierId: null,
          proposition: null,
          structureAppliquee: null,
          avant: null,
          fichesRangees: null,
          fichesEnrichies: null,
          secteursPoses: null,
          titresNumerotes: null,
          erreur: null,
          createdAt: sql`current_timestamp`,
          proposedAt: null,
          appliedAt: null,
          revertedAt: null,
        },
        setWhere: sql`${planRestructurationTable.status} in (${sql.join(
          REQUEUEABLE_STATUSES.map((status) => sql`${status}`),
          sql`, `
        )}) or (${planRestructurationTable.status} = 'en_file' and ${
          planRestructurationTable.createdAt
        } < current_timestamp - make_interval(secs => ${
          RESTRUCTURATION_EN_FILE_STALE_MS / 1000
        }))`,
      })
      .returning({ createdAt: planRestructurationTable.createdAt });
    return rows[0]?.createdAt ?? null;
  }

  async get(
    planId: number,
    tx?: Transaction
  ): Promise<PlanRestructuration | null> {
    const [row] = await (tx ?? this.db)
      .select()
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId));
    return row ?? null;
  }

  async saveProposition(
    planId: number,
    input: {
      status: Extract<PlanRestructurationStatus, 'proposee' | 'a_relire'>;
      motif: PlanRestructurationMotif | null;
      fichierId: number;
      proposition: PlanRestructurationProposition;
    },
    fromStatus?: PlanRestructurationStatus,
    generation?: string,
    tx?: Transaction
  ): Promise<boolean> {
    const rows = await (tx ?? this.db)
      .update(planRestructurationTable)
      .set({
        status: input.status,
        motif: input.motif,
        fichierId: input.fichierId,
        proposition: input.proposition,
        erreur: null,
        proposedAt: sql`clock_timestamp()`,
      })
      .where(this.whereRow(planId, fromStatus, generation))
      .returning({ planId: planRestructurationTable.planId });
    return rows.length > 0;
  }

  async markEcartee(
    planId: number,
    motif: PlanRestructurationMotif,
    fromStatus?: PlanRestructurationStatus,
    generation?: string,
    tx?: Transaction
  ): Promise<boolean> {
    const rows = await (tx ?? this.db)
      .update(planRestructurationTable)
      .set({ status: 'ecartee', motif })
      .where(this.whereRow(planId, fromStatus, generation))
      .returning({ planId: planRestructurationTable.planId });
    return rows.length > 0;
  }

  async markEchec(
    planId: number,
    motif: PlanRestructurationMotif,
    erreur: string,
    fromStatus?: PlanRestructurationStatus,
    generation?: string,
    tx?: Transaction
  ): Promise<boolean> {
    const rows = await (tx ?? this.db)
      .update(planRestructurationTable)
      .set({ status: 'echec', motif, erreur })
      .where(this.whereRow(planId, fromStatus, generation))
      .returning({ planId: planRestructurationTable.planId });
    return rows.length > 0;
  }

  /** La ligne n'a pas été remise en file depuis le job de cette génération. */
  async isGeneration(
    planId: number,
    generation: string,
    tx?: Transaction
  ): Promise<boolean> {
    const rows = await (tx ?? this.db)
      .select({ planId: planRestructurationTable.planId })
      .from(planRestructurationTable)
      .where(this.whereRow(planId, undefined, generation));
    return rows.length > 0;
  }

  /**
   * `fromStatus` : n'écrit que si la ligne est encore dans ce statut ;
   * `generation` : que si elle n'a pas été remise en file depuis.
   */
  private whereRow(
    planId: number,
    fromStatus?: PlanRestructurationStatus,
    generation?: string
  ) {
    return and(
      eq(planRestructurationTable.planId, planId),
      fromStatus ? eq(planRestructurationTable.status, fromStatus) : undefined,
      // Comparé en base : une date JavaScript perdrait les microsecondes.
      generation
        ? sql`${planRestructurationTable.createdAt} = ${generation}::timestamptz`
        : undefined
    );
  }

  /** `applied_at` est l'horloge de la règle « plan touché » : transaction obligatoire. */
  async markAppliquee(
    planId: number,
    input: {
      structureAppliquee: StructureAppliquee;
      avant: AvantFiche[];
      counts: AppliedCounts;
    },
    tx: Transaction
  ): Promise<void> {
    await tx
      .update(planRestructurationTable)
      .set({
        status: 'appliquee',
        structureAppliquee: input.structureAppliquee,
        avant: input.avant,
        fichesRangees: input.counts.fichesRangees,
        fichesEnrichies: input.counts.fichesEnrichies,
        secteursPoses: input.counts.secteursPoses,
        titresNumerotes: input.counts.titresNumerotes,
        appliedAt: sql`clock_timestamp()`,
      })
      .where(eq(planRestructurationTable.planId, planId));
  }

  async markAnnulee(planId: number, tx: Transaction): Promise<void> {
    await tx
      .update(planRestructurationTable)
      .set({ status: 'annulee', revertedAt: sql`clock_timestamp()` })
      .where(eq(planRestructurationTable.planId, planId));
  }

  async listSummaries(
    filter: { status?: PlanRestructurationStatus } = {}
  ): Promise<PlanRestructurationSummary[]> {
    return this.db
      .select(summaryColumns)
      .from(planRestructurationTable)
      .where(
        filter.status
          ? eq(planRestructurationTable.status, filter.status)
          : undefined
      )
      .orderBy(desc(planRestructurationTable.createdAt));
  }

  async listProposedPlanIds(limit: number): Promise<number[]> {
    const rows = await this.db
      .select({ planId: planRestructurationTable.planId })
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.status, 'proposee'))
      .orderBy(asc(planRestructurationTable.planId))
      .limit(limit);
    return rows.map(({ planId }) => planId);
  }
}
