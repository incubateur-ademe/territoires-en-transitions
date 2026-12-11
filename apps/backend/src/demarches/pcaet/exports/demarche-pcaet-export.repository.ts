import { Injectable } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import type { PcaetDiagnosticExport } from '@tet/domain/demarches';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import {
  and,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
} from 'drizzle-orm';
import { omit } from 'es-toolkit';
import {
  demarchePcaetExportTable,
  type DemarchePcaetExportSummary,
  type DemarchePcaetExportTransition,
  type DemarchePcaetExportType,
} from '../shared/models/demarche-pcaet-export.table';

/** Toutes les colonnes sauf les données, lues à part par `getData`. */
const summaryColumns = omit(getTableColumns(demarchePcaetExportTable), [
  'data',
]);

@Injectable()
export class DemarchePcaetExportRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Parmi `paths`, ceux qu'une ligne commitée désigne encore. Hors de toute
   * transaction : c'est l'état réellement validé qui compte, pas celui de la
   * transaction qui vient d'échouer.
   */
  async listReferencedStoragePaths(paths: string[]): Promise<string[]> {
    if (paths.length === 0) {
      return [];
    }
    const rows = await this.databaseService.db
      .select({ storagePath: demarchePcaetExportTable.storagePath })
      .from(demarchePcaetExportTable)
      .where(inArray(demarchePcaetExportTable.storagePath, paths));
    return rows.flatMap(({ storagePath }) =>
      storagePath === null ? [] : [storagePath]
    );
  }

  /**
   * Tous les exports figés d'un dépôt, toutes transitions confondues, sans
   * leurs données : seul le rendu d'un classeur les lit.
   */
  async listByDemarcheId(
    demarcheId: number,
    tx?: Transaction
  ): Promise<DemarchePcaetExportSummary[]> {
    return (tx ?? this.databaseService.db)
      .select(summaryColumns)
      .from(demarchePcaetExportTable)
      .where(eq(demarchePcaetExportTable.demarcheId, demarcheId));
  }

  /**
   * Les exports figés de plusieurs dépôts, sans leurs données : l'export des
   * dossiers choisit d'abord la ligne de chacun, puis lit les seules données
   * retenues (`listData`).
   */
  async listByDemarcheIds(
    demarcheIds: readonly number[],
    tx?: Transaction
  ): Promise<DemarchePcaetExportSummary[]> {
    if (demarcheIds.length === 0) {
      return [];
    }
    return (tx ?? this.databaseService.db)
      .select(summaryColumns)
      .from(demarchePcaetExportTable)
      .where(inArray(demarchePcaetExportTable.demarcheId, [...demarcheIds]));
  }

  /** Les données figées de ces lignes, en une requête, par identifiant. */
  async listData(
    ids: readonly number[],
    tx?: Transaction
  ): Promise<Map<number, unknown>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await (tx ?? this.databaseService.db)
      .select({
        id: demarchePcaetExportTable.id,
        data: demarchePcaetExportTable.data,
      })
      .from(demarchePcaetExportTable)
      .where(inArray(demarchePcaetExportTable.id, [...ids]));
    return new Map(rows.map(({ id, data }) => [id, data]));
  }

  /** Les données figées d'une ligne, `null` si elle n'en porte pas. */
  async getData(
    id: number,
    tx?: Transaction
  ): Promise<PcaetDiagnosticExport | null> {
    const [row] = await (tx ?? this.databaseService.db)
      .select({ data: demarchePcaetExportTable.data })
      .from(demarchePcaetExportTable)
      .where(eq(demarchePcaetExportTable.id, id))
      .limit(1);
    return row?.data ?? null;
  }

  /**
   * Les indicateurs figés en classeur, avant que les données le soient :
   * ceux qu'il reste à reprendre. À retirer avec la reprise.
   */
  async listIndicateursWithoutData(): Promise<
    {
      id: number;
      demarcheId: number;
      collectiviteId: number;
      transition: DemarchePcaetExportTransition;
      storagePath: string;
    }[]
  > {
    const rows = await this.databaseService.db
      .select({
        id: demarchePcaetExportTable.id,
        demarcheId: demarchePcaetExportTable.demarcheId,
        collectiviteId: demarcheTable.collectiviteId,
        transition: demarchePcaetExportTable.transition,
        storagePath: demarchePcaetExportTable.storagePath,
      })
      .from(demarchePcaetExportTable)
      .innerJoin(
        demarcheTable,
        eq(demarcheTable.id, demarchePcaetExportTable.demarcheId)
      )
      .where(
        and(
          eq(demarchePcaetExportTable.type, 'indicateurs'),
          isNull(demarchePcaetExportTable.data),
          isNotNull(demarchePcaetExportTable.storagePath)
        )
      )
      .orderBy(demarchePcaetExportTable.id);
    return rows.flatMap(({ storagePath, ...row }) =>
      storagePath === null ? [] : [{ ...row, storagePath }]
    );
  }

  /**
   * Renseigne les données d'une ligne qui n'en a pas encore : rejouer la
   * reprise ne réécrit rien. `false` si la ligne en avait déjà.
   */
  async fillData(id: number, data: PcaetDiagnosticExport): Promise<boolean> {
    const updated = await this.databaseService.db
      .update(demarchePcaetExportTable)
      .set({ data })
      .where(
        and(
          eq(demarchePcaetExportTable.id, id),
          isNull(demarchePcaetExportTable.data)
        )
      )
      .returning({ id: demarchePcaetExportTable.id });
    return updated.length > 0;
  }

  /**
   * Remplace les lignes d'une transition par celles des exports produits : un
   * type qui n'est plus produit (`plan_expurge` quand la fiche restreinte a
   * été rendue visible entre deux essais) ne laisse pas de ligne derrière lui.
   */
  async replaceForTransition(
    {
      demarcheId,
      transition,
      exports,
      userId,
    }: {
      demarcheId: number;
      transition: DemarchePcaetExportTransition;
      exports: {
        type: DemarchePcaetExportType;
        filename: string;
        /** Le classeur stocké : le plan et sa variante. */
        storagePath: string | null;
        /** Les données figées : les indicateurs. */
        data: PcaetDiagnosticExport | null;
      }[];
      userId: string;
    },
    tx: Transaction
  ): Promise<void> {
    await tx
      .delete(demarchePcaetExportTable)
      .where(
        and(
          eq(demarchePcaetExportTable.demarcheId, demarcheId),
          eq(demarchePcaetExportTable.transition, transition)
        )
      );
    if (exports.length === 0) {
      return;
    }
    await tx.insert(demarchePcaetExportTable).values(
      exports.map((row) => ({
        ...row,
        demarcheId,
        transition,
        createdBy: userId,
      }))
    );
  }
}
