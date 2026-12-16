import { Injectable } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { PlanReferenceProgramme } from '@tet/domain/plans';
import { and, eq, sql } from 'drizzle-orm';
import { planProgrammeCatalogueTable as catalogues } from './plan-programme-catalogue.table';
import { planProgrammeLaureatTable as membres } from './plan-programme-laureat.table';
import { planProgrammeListeLaureatsTable as listes } from './plan-programme-liste-laureats.table';

const publications = { catalogue: catalogues, laureats: listes };

type Dataset = {
  referenceProgramme: PlanReferenceProgramme;
  kind: keyof typeof publications;
};

type Publication = {
  version: string;
  publishedAt: Date;
  publishedBy: string;
  workflowRun?: string;
  sourceRevision?: string;
};

type ProgrammeContent =
  | { kind: 'catalogue'; source?: string; data: Record<string, unknown> }
  | {
      kind: 'laureats';
      source: string;
      validFrom: Date;
      validUntil: Date | null;
      laureats: { collectiviteId: number; reference: string }[];
    };

function matches({ referenceProgramme, kind }: Dataset, version?: string) {
  const table = publications[kind];
  return and(
    eq(table.referenceProgramme, referenceProgramme),
    version === undefined ? eq(table.active, true) : eq(table.version, version)
  );
}

function lockKey({ referenceProgramme, kind }: Dataset) {
  const key = `plans-${referenceProgramme}-data:${kind}`;
  return sql`hashtextextended(${key}, 0)`;
}

@Injectable()
export class ProgrammeDataRepository {
  constructor(private readonly database: DatabaseService) {}

  async getSelection(dataset: Dataset, tx?: Transaction) {
    const table = publications[dataset.kind];
    const [selection] = await (tx ?? this.database.db)
      .select({ version: table.version, revision: table.revision })
      .from(table)
      .where(matches(dataset));
    return selection;
  }

  async getVersion(
    dataset: Dataset,
    {
      version,
      tx,
      collectiviteId,
    }: { version?: string; tx?: Transaction; collectiviteId?: number }
  ) {
    const db = tx ?? this.database.db;
    if (dataset.kind === 'catalogue') {
      const [row] = await db
        .select({
          version: catalogues.version,
          source: catalogues.source,
          data: catalogues.data,
        })
        .from(catalogues)
        .where(matches(dataset, version));
      if (!row) return undefined;
      return {
        ...row.data,
        version: row.version,
        ...(row.source === null ? {} : { source: row.source }),
      };
    }

    // La dernière vérification d'éligibilité et la création du plan utilisent
    // la même transaction. Une publication attend le commit, y compris si
    // aucune liste n'a encore été publiée.
    if (tx && collectiviteId !== undefined) {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock_shared(${lockKey(dataset)})`
      );
    }
    // Une liste vide ou sans ce membre reste distincte d'une liste absente.
    const rows = await db
      .select({
        source: listes.source,
        version: listes.version,
        validFrom: listes.validFrom,
        validUntil: listes.validUntil,
        laureat: {
          reference: membres.reference,
          collectiviteId: membres.collectiviteId,
        },
      })
      .from(listes)
      .leftJoin(
        membres,
        and(
          eq(listes.referenceProgramme, membres.referenceProgramme),
          eq(listes.version, membres.version),
          collectiviteId === undefined
            ? undefined
            : eq(membres.collectiviteId, collectiviteId)
        )
      )
      .where(matches(dataset, version))
      .orderBy(membres.position);
    if (!rows.length) return undefined;
    const { source, version: selected, validFrom, validUntil } = rows[0];
    return {
      source,
      version: selected,
      validFrom: validFrom.toISOString(),
      validUntil: validUntil?.toISOString() ?? null,
      laureats: rows.flatMap(({ laureat }) => (laureat ? [laureat] : [])),
    };
  }

  withLock<T>(dataset: Dataset, publish: (tx: Transaction) => Promise<T>) {
    return this.database.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockKey(dataset)})`);
      return publish(tx);
    });
  }

  async activate(
    dataset: Dataset,
    publication: Publication,
    content: ProgrammeContent | undefined,
    tx: Transaction
  ) {
    const table = publications[dataset.kind];
    const { referenceProgramme } = dataset;
    const { version, publishedAt, publishedBy, workflowRun, sourceRevision } =
      publication;
    const activation = {
      active: true,
      activatedAt: publishedAt,
      activatedBy: publishedBy,
      activationWorkflowRun: workflowRun ?? null,
      activationSourceRevision: sourceRevision ?? null,
    };
    await tx.update(table).set({ active: false }).where(matches(dataset));
    if (!content) {
      const rows = await tx
        .update(table)
        .set({ ...activation, revision: sql`gen_random_uuid()` })
        .where(matches(dataset, version))
        .returning({ version: table.version });
      if (!rows.length) throw new Error('Version de programme absente');
      return;
    }
    if (content.kind !== dataset.kind)
      throw new Error('Publication incohérente');
    const audit = { referenceProgramme, ...publication, ...activation };
    if (content.kind === 'catalogue') {
      await tx
        .insert(catalogues)
        .values({ ...audit, source: content.source, data: content.data });
      return;
    }
    if (content.laureats.length) {
      await tx.insert(membres).values(
        content.laureats.map((member, position) => ({
          referenceProgramme,
          version,
          position,
          ...member,
        }))
      );
    }
    await tx.insert(listes).values({
      ...audit,
      source: content.source,
      validFrom: content.validFrom,
      validUntil: content.validUntil,
    });
  }
}
