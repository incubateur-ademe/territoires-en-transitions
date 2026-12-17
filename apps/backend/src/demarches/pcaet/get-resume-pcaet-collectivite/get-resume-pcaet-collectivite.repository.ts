import { Injectable } from '@nestjs/common';
import { collectiviteRelationsTable } from '@tet/backend/collectivites/shared/models/collectivite-relations.table';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { demarchePcaetCollectiviteCouverteTable } from '@tet/backend/demarches/shared/models/demarche-pcaet-collectivite-couverte.table';
import { demarchePlanActionTable } from '@tet/backend/demarches/shared/models/demarche-plan-action.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { pcaetAvancementPublicTable } from '@tet/backend/demarches/pcaet/shared/models/pcaet-avancement-public.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import {
  collectiviteTypeEnum,
  type CollectiviteNatureType,
  type CollectiviteType,
} from '@tet/domain/collectivites';
import {
  DEMARCHE_PCAET_PUBLIC_STATUSES,
  DemarcheTypeEnum,
  type DemarchePcaetObligation,
  type PcaetAvancementPublic,
  type PcaetDemarcheDeposee,
} from '@tet/domain/demarches';
import { PlanStatusEnum, type Statut } from '@tet/domain/plans';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { estVisibleDuPublic } from '../list-vue-nationale/list-vue-nationale.repository';

export type ResumePcaetCollectiviteRow = {
  id: number;
  type: CollectiviteType;
  natureInsee: CollectiviteNatureType | null;
  population: number | null;
};

const racineTable = alias(axeTable, 'racine');
const communeTable = alias(collectiviteTable, 'commune');

@Injectable()
export class GetResumePcaetCollectiviteRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findCollectiviteVisible(
    code: string
  ): Promise<ResumePcaetCollectiviteRow | null> {
    const [row] = await this.databaseService.db
      .select({
        id: collectiviteTable.id,
        type: collectiviteTable.type,
        natureInsee: collectiviteTable.natureInsee,
        population: collectiviteTable.population,
      })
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
      .orderBy(asc(collectiviteTable.id))
      .limit(1);
    return row ?? null;
  }

  async findObligationDerniereDemarchePublique(
    collectiviteId: number
  ): Promise<DemarchePcaetObligation | null> {
    const [row] = await this.databaseService.db
      .select({ obligation: demarcheTable.obligation })
      .from(demarcheTable)
      .where(
        and(
          eq(demarcheTable.collectiviteId, collectiviteId),
          eq(demarcheTable.type, DemarcheTypeEnum.PCAET),
          inArray(demarcheTable.status, [...DEMARCHE_PCAET_PUBLIC_STATUSES])
        )
      )
      .orderBy(
        sql`${demarcheTable.adoptedAt} desc nulls last`,
        sql`${demarcheTable.publishedAt} desc nulls last`,
        desc(demarcheTable.id)
      )
      .limit(1);
    return row?.obligation ?? null;
  }

  async listDemarchesDeposees(
    collectiviteIds: number[]
  ): Promise<(PcaetDemarcheDeposee & { collectiviteId: number })[]> {
    if (collectiviteIds.length === 0) return [];
    return this.databaseService.db
      .select({
        id: demarcheTable.id,
        collectiviteId: demarcheTable.collectiviteId,
        status: demarcheTable.status,
        createdAt: demarcheTable.createdAt,
        transmittedAt: demarcheTable.transmittedAt,
        adoptedAt: demarcheTable.adoptedAt,
        publishedAt: demarcheTable.publishedAt,
      })
      .from(demarcheTable)
      .where(
        and(
          inArray(demarcheTable.collectiviteId, collectiviteIds),
          eq(demarcheTable.type, DemarcheTypeEnum.PCAET)
        )
      );
  }

  async listAvancementsPublics(
    collectiviteIds: number[]
  ): Promise<(PcaetAvancementPublic & { collectiviteId: number })[]> {
    if (collectiviteIds.length === 0) return [];
    return this.databaseService.db
      .select({
        collectiviteId: pcaetAvancementPublicTable.collectiviteId,
        status: pcaetAvancementPublicTable.status,
        transmittedAt: pcaetAvancementPublicTable.transmittedAt,
        adoptedAt: pcaetAvancementPublicTable.adoptedAt,
      })
      .from(pcaetAvancementPublicTable)
      .where(
        inArray(pcaetAvancementPublicTable.collectiviteId, collectiviteIds)
      );
  }

  async countCommunes(porteurId: number): Promise<number> {
    const [row] = await this.databaseService.db
      .select({ total: count() })
      .from(collectiviteRelationsTable)
      .innerJoin(
        communeTable,
        eq(communeTable.id, collectiviteRelationsTable.id)
      )
      .where(
        and(
          eq(collectiviteRelationsTable.parentId, porteurId),
          eq(communeTable.type, collectiviteTypeEnum.COMMUNE)
        )
      );
    return row?.total ?? 0;
  }

  async countEpciCouvertes(demarcheId: number): Promise<number> {
    const [row] = await this.databaseService.db
      .select({ total: count() })
      .from(demarchePcaetCollectiviteCouverteTable)
      .innerJoin(
        collectiviteTable,
        eq(
          collectiviteTable.id,
          demarchePcaetCollectiviteCouverteTable.collectiviteId
        )
      )
      .where(
        and(
          eq(demarchePcaetCollectiviteCouverteTable.demarcheId, demarcheId),
          estVisibleDuPublic
        )
      );
    return row?.total ?? 0;
  }

  async listStatutsFichesPubliques(
    demarcheId: number
  ): Promise<(Statut | null)[]> {
    const rows = await this.databaseService.db
      .selectDistinct({
        id: ficheActionTable.id,
        statut: ficheActionTable.statut,
      })
      .from(demarchePlanActionTable)
      .innerJoin(
        racineTable,
        and(
          eq(racineTable.id, demarchePlanActionTable.planActionId),
          eq(racineTable.status, PlanStatusEnum.ACTIVE)
        )
      )
      .innerJoin(
        axeTable,
        or(eq(axeTable.plan, racineTable.id), eq(axeTable.id, racineTable.id))
      )
      .innerJoin(
        ficheActionAxeTable,
        eq(ficheActionAxeTable.axeId, axeTable.id)
      )
      .innerJoin(
        ficheActionTable,
        eq(ficheActionTable.id, ficheActionAxeTable.ficheId)
      )
      .where(
        and(
          eq(demarchePlanActionTable.demarcheId, demarcheId),
          eq(ficheActionTable.deleted, false),
          or(
            isNull(ficheActionTable.restreint),
            eq(ficheActionTable.restreint, false)
          )
        )
      );
    return rows.map(({ statut }) => statut ?? null);
  }
}
