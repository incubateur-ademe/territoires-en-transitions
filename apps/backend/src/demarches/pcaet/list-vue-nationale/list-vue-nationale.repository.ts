import { Injectable } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { departementTable } from '@tet/backend/collectivites/shared/models/imports-departement.table';
import { regionTable } from '@tet/backend/collectivites/shared/models/imports-region.table';
import { demarchePcaetCollectiviteCouverteTable } from '@tet/backend/demarches/shared/models/demarche-pcaet-collectivite-couverte.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { pcaetAvancementPublicTable } from '@tet/backend/demarches/pcaet/shared/models/pcaet-avancement-public.table';
import { labellisationTable } from '@tet/backend/referentiels/labellisations/labellisation.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import {
  collectiviteTypeEnum,
  type CollectiviteNatureType,
} from '@tet/domain/collectivites';
import {
  DemarchePcaetStatusEnum,
  DemarcheTypeEnum,
  NATURES_SUPRA_PCAET,
  referentielLabelValues,
  type DemarchePcaetObligation,
  type DemarchePcaetStatus,
  type PcaetAvancementPublic,
} from '@tet/domain/demarches';
import {
  and,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
} from 'drizzle-orm';
import { NATURES_PORTEUSES_PCAET } from '../list-dossiers-instruction/list-dossiers-instruction.repository';

const CODE_TERRITOIRE_TEST = '-1';

export const estVisibleDuPublic = and(
  ne(collectiviteTable.type, collectiviteTypeEnum.TEST),
  or(
    isNull(collectiviteTable.accesRestreint),
    eq(collectiviteTable.accesRestreint, false)
  ),
  or(
    isNull(collectiviteTable.departementCode),
    ne(collectiviteTable.departementCode, CODE_TERRITOIRE_TEST)
  ),
  or(
    isNull(collectiviteTable.regionCode),
    ne(collectiviteTable.regionCode, CODE_TERRITOIRE_TEST)
  )
);

export type VueNationaleCollectiviteRow = {
  id: number;
  code: string | null;
  nom: string;
  natureInsee: CollectiviteNatureType | null;
  population: number | null;
  region: string | null;
  departement: string | null;
};

export type VueNationaleDemarcheRow = {
  id: number;
  collectiviteId: number;
  porteurCode: string | null;
  porteurNom: string;
  porteurNature: CollectiviteNatureType | null;
  status: DemarchePcaetStatus;
  obligation: DemarchePcaetObligation;
  createdAt: string;
  transmittedAt: string | null;
  adoptedAt: string | null;
  publishedAt: string | null;
};

export type VueNationaleAvancementRow = PcaetAvancementPublic & {
  collectiviteId: number;
};

export type VueNationaleCouvertureRow = {
  demarcheId: number;
  collectiviteId: number;
};

export type VueNationaleLabellisationRow = {
  collectiviteId: number;
  referentiel: string;
  etoiles: number;
  obtenueLe: string;
};

@Injectable()
export class ListVueNationaleRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async listCollectivites(): Promise<VueNationaleCollectiviteRow[]> {
    return this.databaseService.db
      .select({
        id: collectiviteTable.id,
        code: collectiviteTable.siren,
        nom: collectiviteTable.nom,
        natureInsee: collectiviteTable.natureInsee,
        population: collectiviteTable.population,
        region: regionTable.libelle,
        departement: departementTable.libelle,
      })
      .from(collectiviteTable)
      .leftJoin(regionTable, eq(regionTable.code, collectiviteTable.regionCode))
      .leftJoin(
        departementTable,
        eq(departementTable.code, collectiviteTable.departementCode)
      )
      .where(
        and(
          estVisibleDuPublic,
          isNotNull(collectiviteTable.siren),
          or(
            inArray(collectiviteTable.natureInsee, [
              ...NATURES_PORTEUSES_PCAET,
            ]),
            and(
              inArray(collectiviteTable.natureInsee, [...NATURES_SUPRA_PCAET]),
              exists(
                this.databaseService.db
                  .select({ id: demarcheTable.id })
                  .from(demarcheTable)
                  .where(
                    and(
                      eq(demarcheTable.collectiviteId, collectiviteTable.id),
                      eq(demarcheTable.type, DemarcheTypeEnum.PCAET),
                      eq(demarcheTable.status, DemarchePcaetStatusEnum.PUBLIE)
                    )
                  )
              )
            )
          )
        )
      );
  }

  async listDemarchesPcaet(): Promise<VueNationaleDemarcheRow[]> {
    return this.databaseService.db
      .select({
        id: demarcheTable.id,
        collectiviteId: demarcheTable.collectiviteId,
        porteurCode: collectiviteTable.siren,
        porteurNom: collectiviteTable.nom,
        porteurNature: collectiviteTable.natureInsee,
        status: demarcheTable.status,
        obligation: demarcheTable.obligation,
        createdAt: demarcheTable.createdAt,
        transmittedAt: demarcheTable.transmittedAt,
        adoptedAt: demarcheTable.adoptedAt,
        publishedAt: demarcheTable.publishedAt,
      })
      .from(demarcheTable)
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, demarcheTable.collectiviteId)
      )
      .where(
        and(eq(demarcheTable.type, DemarcheTypeEnum.PCAET), estVisibleDuPublic)
      );
  }

  async listCouverturesEnVigueur(): Promise<VueNationaleCouvertureRow[]> {
    return this.databaseService.db
      .select({
        demarcheId: demarchePcaetCollectiviteCouverteTable.demarcheId,
        collectiviteId: demarchePcaetCollectiviteCouverteTable.collectiviteId,
      })
      .from(demarchePcaetCollectiviteCouverteTable)
      .innerJoin(
        demarcheTable,
        eq(demarcheTable.id, demarchePcaetCollectiviteCouverteTable.demarcheId)
      )
      .where(eq(demarcheTable.status, DemarchePcaetStatusEnum.PUBLIE));
  }

  async listAvancementsPublics(): Promise<VueNationaleAvancementRow[]> {
    return this.databaseService.db
      .select({
        collectiviteId: pcaetAvancementPublicTable.collectiviteId,
        status: pcaetAvancementPublicTable.status,
        transmittedAt: pcaetAvancementPublicTable.transmittedAt,
        adoptedAt: pcaetAvancementPublicTable.adoptedAt,
      })
      .from(pcaetAvancementPublicTable);
  }

  async listLabellisations(): Promise<VueNationaleLabellisationRow[]> {
    return this.databaseService.db
      .select({
        collectiviteId: labellisationTable.collectiviteId,
        referentiel: labellisationTable.referentiel,
        etoiles: labellisationTable.etoiles,
        obtenueLe: labellisationTable.obtenueLe,
      })
      .from(labellisationTable)
      .where(
        inArray(labellisationTable.referentiel, [...referentielLabelValues])
      );
  }
}
