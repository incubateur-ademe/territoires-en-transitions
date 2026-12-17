import { Injectable } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { regionTable } from '@tet/backend/collectivites/shared/models/imports-region.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { createdByNom, dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import {
  DemarcheTypeEnum,
  type PcaetAvancementPublic,
  type PcaetAvancementStatus,
  type PcaetDemarcheDeposee,
} from '@tet/domain/demarches';
import { and, asc, desc, eq, inArray, isNotNull, SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { NATURES_PORTEUSES_PCAET } from '../list-dossiers-instruction/list-dossiers-instruction.repository';
import { estVisibleDuPublic } from '../list-vue-nationale/list-vue-nationale.repository';
import {
  pcaetAvancementPublicHistoriqueTable,
  pcaetAvancementPublicTable,
} from '../shared/models/pcaet-avancement-public.table';
import { couvreLesCodesSql } from '../shared/perimetre-instructeur.columns';
import { PerimetreCouvert } from '../shared/perimetre-instructeur.repository';

type Db = Transaction | DatabaseService['db'];

export type CartographieCollectiviteRow = {
  id: number;
  nom: string;
  code: string | null;
  regionCode: string | null;
  region: string | null;
  avancementStatus: PcaetAvancementStatus | null;
  transmittedAt: string | null;
  adoptedAt: string | null;
  modifiedAt: string | null;
  modifiedByNom: string | null;
};

export type CartographieHistoriqueRow = {
  id: number;
  status: PcaetAvancementStatus | null;
  transmittedAt: string | null;
  adoptedAt: string | null;
  serviceNom: string | null;
  createdAt: string;
  createdByNom: string;
};

export type CartographieEcriture = {
  collectiviteId: number;
  serviceCollectiviteId: number;
  userId: string;
};

const serviceTable = alias(collectiviteTable, 'service');

const estPorteuseVisible = and(
  estVisibleDuPublic,
  isNotNull(collectiviteTable.siren),
  inArray(collectiviteTable.natureInsee, [...NATURES_PORTEUSES_PCAET])
);

const dansLePerimetre = ({
  national,
  maille,
  codes,
}: PerimetreCouvert): SQL | undefined =>
  national ? undefined : couvreLesCodesSql(collectiviteTable, maille, codes);

const estPerimetreVide = ({ national, codes }: PerimetreCouvert) =>
  !national && codes.length === 0;

@Injectable()
export class CartographieRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async listCollectivites(
    perimetre: PerimetreCouvert
  ): Promise<CartographieCollectiviteRow[]> {
    if (estPerimetreVide(perimetre)) return [];
    return this.databaseService.db
      .select({
        id: collectiviteTable.id,
        nom: collectiviteTable.nom,
        code: collectiviteTable.siren,
        regionCode: collectiviteTable.regionCode,
        region: regionTable.libelle,
        avancementStatus: pcaetAvancementPublicTable.status,
        transmittedAt: pcaetAvancementPublicTable.transmittedAt,
        adoptedAt: pcaetAvancementPublicTable.adoptedAt,
        modifiedAt: pcaetAvancementPublicTable.modifiedAt,
        modifiedByNom: sql<
          string | null
        >`case when ${pcaetAvancementPublicTable.collectiviteId} is null then null else ${createdByNom} end`,
      })
      .from(collectiviteTable)
      .leftJoin(regionTable, eq(regionTable.code, collectiviteTable.regionCode))
      .leftJoin(
        pcaetAvancementPublicTable,
        eq(pcaetAvancementPublicTable.collectiviteId, collectiviteTable.id)
      )
      .leftJoin(
        dcpTable,
        eq(dcpTable.id, pcaetAvancementPublicTable.modifiedBy)
      )
      .where(and(estPorteuseVisible, dansLePerimetre(perimetre)))
      .orderBy(asc(collectiviteTable.nom));
  }

  async listDemarches(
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

  async isDansPerimetre(
    collectiviteId: number,
    perimetre: PerimetreCouvert,
    tx?: Db
  ): Promise<boolean> {
    if (estPerimetreVide(perimetre)) return false;
    const rows = await (tx ?? this.databaseService.db)
      .select({ id: collectiviteTable.id })
      .from(collectiviteTable)
      .where(
        and(
          eq(collectiviteTable.id, collectiviteId),
          estPorteuseVisible,
          dansLePerimetre(perimetre)
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  async upsertAvancement(
    avancement: PcaetAvancementPublic,
    { collectiviteId, serviceCollectiviteId, userId }: CartographieEcriture,
    tx?: Db
  ): Promise<void> {
    const db = tx ?? this.databaseService.db;
    const valeurs = {
      status: avancement.status,
      transmittedAt: avancement.transmittedAt,
      adoptedAt: avancement.adoptedAt,
      serviceCollectiviteId,
    };
    await db
      .insert(pcaetAvancementPublicTable)
      .values({ collectiviteId, ...valeurs, modifiedBy: userId })
      .onConflictDoUpdate({
        target: pcaetAvancementPublicTable.collectiviteId,
        set: { ...valeurs, modifiedBy: userId, modifiedAt: sql`now()` },
      });
    await db
      .insert(pcaetAvancementPublicHistoriqueTable)
      .values({ collectiviteId, ...valeurs, createdBy: userId });
  }

  async deleteAvancement(
    { collectiviteId, serviceCollectiviteId, userId }: CartographieEcriture,
    tx?: Db
  ): Promise<boolean> {
    const db = tx ?? this.databaseService.db;
    const deleted = await db
      .delete(pcaetAvancementPublicTable)
      .where(eq(pcaetAvancementPublicTable.collectiviteId, collectiviteId))
      .returning({ id: pcaetAvancementPublicTable.collectiviteId });
    if (deleted.length === 0) return false;
    await db.insert(pcaetAvancementPublicHistoriqueTable).values({
      collectiviteId,
      status: null,
      serviceCollectiviteId,
      createdBy: userId,
    });
    return true;
  }

  async listHistorique(
    collectiviteId: number
  ): Promise<CartographieHistoriqueRow[]> {
    return this.databaseService.db
      .select({
        id: pcaetAvancementPublicHistoriqueTable.id,
        status: pcaetAvancementPublicHistoriqueTable.status,
        transmittedAt: pcaetAvancementPublicHistoriqueTable.transmittedAt,
        adoptedAt: pcaetAvancementPublicHistoriqueTable.adoptedAt,
        serviceNom: serviceTable.nom,
        createdAt: pcaetAvancementPublicHistoriqueTable.createdAt,
        createdByNom,
      })
      .from(pcaetAvancementPublicHistoriqueTable)
      .leftJoin(
        serviceTable,
        eq(
          serviceTable.id,
          pcaetAvancementPublicHistoriqueTable.serviceCollectiviteId
        )
      )
      .leftJoin(
        dcpTable,
        eq(dcpTable.id, pcaetAvancementPublicHistoriqueTable.createdBy)
      )
      .where(
        eq(pcaetAvancementPublicHistoriqueTable.collectiviteId, collectiviteId)
      )
      .orderBy(
        desc(pcaetAvancementPublicHistoriqueTable.createdAt),
        desc(pcaetAvancementPublicHistoriqueTable.id)
      );
  }
}
