import { Injectable } from '@nestjs/common';
import { bibliothequeFichierTable } from '@tet/backend/collectivites/documents/models/bibliotheque-fichier.table';
import { collectiviteBucketTable } from '@tet/backend/collectivites/shared/models/collectivite-bucket.table';
import { demarcheDocumentAdditionalTable } from '@tet/backend/demarches/shared/models/demarche-document-additional.table';
import { demarcheDocumentTable } from '@tet/backend/demarches/shared/models/demarche-document.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { PlanDocumentCandidate } from './select-plan-document.rules';

const PLAN_SLOTS = ['pcaet_plan_actions', 'pcaet_document_global'] as const;

@Injectable()
export class ListPlanDocumentsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async listForDemarche(
    demarcheId: number,
    tx?: Transaction
  ): Promise<PlanDocumentCandidate[]> {
    const db = tx ?? this.db;

    // Colonnes qualifiées à la main : une interpolation non qualifiée perd son préfixe.
    const sizeBytes = sql<
      string | null
    >`(select (o.metadata->>'size') from storage.objects o
        join ${collectiviteBucketTable} cb on cb.bucket_id = o.bucket_id
       where cb.collectivite_id = ${bibliothequeFichierTable.collectiviteId}
         and o.name = ${bibliothequeFichierTable.hash}
       limit 1)`;

    const fileColumns = {
      fichierId: bibliothequeFichierTable.id,
      filename: bibliothequeFichierTable.filename,
      hash: bibliothequeFichierTable.hash,
      sizeBytes,
    };

    const slots = await db
      .select({
        ...fileColumns,
        slot: demarcheDocumentTable.documentId,
        etape: demarcheDocumentTable.etape,
      })
      .from(demarcheDocumentTable)
      .innerJoin(
        bibliothequeFichierTable,
        eq(bibliothequeFichierTable.id, demarcheDocumentTable.fichierId)
      )
      .where(
        and(
          eq(demarcheDocumentTable.demarcheId, demarcheId),
          inArray(demarcheDocumentTable.documentId, [...PLAN_SLOTS]),
          isNotNull(demarcheDocumentTable.fichierId)
        )
      );

    const additionals = await db
      .select({
        ...fileColumns,
        etape: demarcheDocumentAdditionalTable.etape,
      })
      .from(demarcheDocumentAdditionalTable)
      .innerJoin(
        bibliothequeFichierTable,
        eq(
          bibliothequeFichierTable.id,
          demarcheDocumentAdditionalTable.fichierId
        )
      )
      .where(
        and(
          eq(demarcheDocumentAdditionalTable.demarcheId, demarcheId),
          isNotNull(demarcheDocumentAdditionalTable.fichierId)
        )
      );

    const toCandidate = (
      row: Omit<PlanDocumentCandidate, 'sizeBytes' | 'slot'> & {
        sizeBytes: string | null;
      },
      slot: PlanDocumentCandidate['slot']
    ): PlanDocumentCandidate => ({
      fichierId: row.fichierId,
      filename: row.filename,
      hash: row.hash,
      etape: row.etape,
      slot,
      sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
    });

    return [
      ...slots.map((row) =>
        toCandidate(row, row.slot as (typeof PLAN_SLOTS)[number])
      ),
      ...additionals.map((row) => toCandidate(row, 'additionnel')),
    ];
  }
}
