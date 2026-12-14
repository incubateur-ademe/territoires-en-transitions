import { Injectable } from '@nestjs/common';
import { collectiviteRelationsTable } from '@tet/backend/collectivites/shared/models/collectivite-relations.table';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { demarchePcaetCollectiviteCouverteTable } from '@tet/backend/demarches/shared/models/demarche-pcaet-collectivite-couverte.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import type { CollectiviteType } from '@tet/domain/collectivites';
import {
  DEMARCHE_PCAET_PUBLIC_STATUSES,
  DemarchePcaetStatusEnum,
  DemarcheTypeEnum,
  type DemarchePcaetStatus,
} from '@tet/domain/demarches';
import { and, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { NATURES_PORTEUSES_PCAET } from '../list-dossiers-instruction/list-dossiers-instruction.repository';
import { estVisibleDuPublic } from '../list-vue-nationale/list-vue-nationale.repository';

export type PagePcaetDemarcheRow = {
  id: number;
  collectiviteId: number;
  titre: string;
  status: DemarchePcaetStatus;
  launchedAt: string | null;
  transmittedAt: string | null;
  modifiedAt: string;
  adoptedAt: string | null;
  publishedAt: string | null;
  porteurCode: string;
  porteurNom: string;
};

export type PagePcaetCollectiviteRow = {
  id: number;
  type: CollectiviteType;
};

const demarcheColumns = {
  id: demarcheTable.id,
  collectiviteId: demarcheTable.collectiviteId,
  titre: demarcheTable.titre,
  status: demarcheTable.status,
  launchedAt: demarcheTable.launchedAt,
  transmittedAt: demarcheTable.transmittedAt,
  modifiedAt: demarcheTable.modifiedAt,
  adoptedAt: demarcheTable.adoptedAt,
  publishedAt: demarcheTable.publishedAt,
  porteurNom: collectiviteTable.nom,
};

const estPcaetPublic = and(
  eq(demarcheTable.type, DemarcheTypeEnum.PCAET),
  inArray(demarcheTable.status, [...DEMARCHE_PCAET_PUBLIC_STATUSES]),
  isNotNull(collectiviteTable.siren),
  estVisibleDuPublic
);

const withPorteurCode = <T extends { porteurCode: string | null }>(
  rows: T[]
): (T & { porteurCode: string })[] =>
  rows.flatMap((row) =>
    row.porteurCode === null ? [] : [{ ...row, porteurCode: row.porteurCode }]
  );

@Injectable()
export class GetPagePcaetRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findDemarchePublique(
    demarcheId: number
  ): Promise<PagePcaetDemarcheRow | null> {
    const rows = await this.databaseService.db
      .select({ ...demarcheColumns, porteurCode: collectiviteTable.siren })
      .from(demarcheTable)
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, demarcheTable.collectiviteId)
      )
      .where(and(eq(demarcheTable.id, demarcheId), estPcaetPublic))
      .limit(1);
    return withPorteurCode(rows)[0] ?? null;
  }

  async findCollectiviteVisible(
    code: string
  ): Promise<PagePcaetCollectiviteRow | null> {
    const [row] = await this.databaseService.db
      .select({ id: collectiviteTable.id, type: collectiviteTable.type })
      .from(collectiviteTable)
      .where(
        and(
          or(
            eq(collectiviteTable.siren, code),
            eq(collectiviteTable.communeCode, code)
          ),
          estVisibleDuPublic
        )
      )
      .limit(1);
    return row ?? null;
  }

  async listEpciIdsDeLaCommune(communeId: number): Promise<number[]> {
    const rows = await this.databaseService.db
      .select({ id: collectiviteRelationsTable.parentId })
      .from(collectiviteRelationsTable)
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, collectiviteRelationsTable.parentId)
      )
      .where(
        and(
          eq(collectiviteRelationsTable.id, communeId),
          inArray(collectiviteTable.natureInsee, [...NATURES_PORTEUSES_PCAET])
        )
      );
    return rows.map(({ id }) => id);
  }

  async listDemarchesPropres(
    porteurIds: number[]
  ): Promise<PagePcaetDemarcheRow[]> {
    if (porteurIds.length === 0) return [];
    const rows = await this.databaseService.db
      .select({ ...demarcheColumns, porteurCode: collectiviteTable.siren })
      .from(demarcheTable)
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, demarcheTable.collectiviteId)
      )
      .where(
        and(inArray(demarcheTable.collectiviteId, porteurIds), estPcaetPublic)
      );
    return withPorteurCode(rows);
  }

  async listDemarchesCouvrantes(
    collectiviteIds: number[]
  ): Promise<(PagePcaetDemarcheRow & { couverteId: number })[]> {
    if (collectiviteIds.length === 0) return [];
    const rows = await this.databaseService.db
      .select({
        ...demarcheColumns,
        porteurCode: collectiviteTable.siren,
        couverteId: demarchePcaetCollectiviteCouverteTable.collectiviteId,
      })
      .from(demarchePcaetCollectiviteCouverteTable)
      .innerJoin(
        demarcheTable,
        eq(demarcheTable.id, demarchePcaetCollectiviteCouverteTable.demarcheId)
      )
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, demarcheTable.collectiviteId)
      )
      .where(
        and(
          inArray(
            demarchePcaetCollectiviteCouverteTable.collectiviteId,
            collectiviteIds
          ),
          eq(demarcheTable.status, DemarchePcaetStatusEnum.PUBLIE),
          estPcaetPublic
        )
      );
    return withPorteurCode(rows);
  }
}
