import { Injectable } from '@nestjs/common';
import { personneTagTable } from '@tet/backend/collectivites/tags/personnes/personne-tag.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { historiqueFicheActionTable } from '@tet/backend/plans/fiches/shared/models/historique-fiche-action.table';
import { createdByNom, dcpTable } from '@tet/backend/users/models/dcp.table';
import { sqlToDateTimeISO } from '@tet/backend/utils/column.utils';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import type { PagePcaetFicheSource } from '@tet/domain/demarches';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';

const historiqueJauge = historiqueFicheActionTable;

@Injectable()
export class GetPagePcaetProgrammeRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async listFichesPubliques(
    ficheIds: number[]
  ): Promise<Map<number, PagePcaetFicheSource>> {
    const uniques = [...new Set(ficheIds)];
    if (uniques.length === 0) {
      return new Map();
    }

    const [fiches, pilotes] = await Promise.all([
      this.databaseService.db
        .select({
          id: ficheActionTable.id,
          titre: ficheActionTable.titre,
          priorite: ficheActionTable.priorite,
          statut: ficheActionTable.statut,
          dateDebut: sqlToDateTimeISO(ficheActionTable.dateDebut),
          dateFin: sqlToDateTimeISO(ficheActionTable.dateFin),
          modifiedAt: ficheActionTable.modifiedAt,
          jauge: ficheActionTable.jauge,
          jaugeModifiedAt: sql<string | null>`(
            select ${sqlToDateTimeISO(sql`max(${historiqueJauge.modifiedAt})`)}
            from ${historiqueJauge}
            where ${historiqueJauge.ficheId} = ${ficheActionTable.id}
              and ${historiqueJauge.jauge} <> coalesce(${
            historiqueJauge.previousJauge
          }, 0)
          )`,
        })
        .from(ficheActionTable)
        .where(
          and(
            inArray(ficheActionTable.id, uniques),
            or(
              isNull(ficheActionTable.restreint),
              eq(ficheActionTable.restreint, false)
            ),
            or(
              isNull(ficheActionTable.deleted),
              eq(ficheActionTable.deleted, false)
            ),
            isNull(ficheActionTable.parentId)
          )
        ),
      this.databaseService.db
        .select({
          ficheId: ficheActionPiloteTable.ficheId,
          nom: sql<string>`CASE WHEN ${ficheActionPiloteTable.tagId} IS NOT NULL THEN ${personneTagTable.nom} ELSE ${createdByNom} END`,
        })
        .from(ficheActionPiloteTable)
        .leftJoin(
          personneTagTable,
          eq(ficheActionPiloteTable.tagId, personneTagTable.id)
        )
        .leftJoin(dcpTable, eq(ficheActionPiloteTable.userId, dcpTable.id))
        .where(inArray(ficheActionPiloteTable.ficheId, uniques))
        .orderBy(asc(ficheActionPiloteTable.createdAt)),
    ]);

    const pilotesParFiche = new Map<number, { nom: string }[]>();
    for (const { ficheId, nom } of pilotes) {
      if (ficheId === null || !nom) continue;
      pilotesParFiche.set(ficheId, [
        ...(pilotesParFiche.get(ficheId) ?? []),
        { nom },
      ]);
    }

    return new Map(
      fiches.map((fiche) => [
        fiche.id,
        { ...fiche, pilotes: pilotesParFiche.get(fiche.id) ?? [] },
      ])
    );
  }
}
