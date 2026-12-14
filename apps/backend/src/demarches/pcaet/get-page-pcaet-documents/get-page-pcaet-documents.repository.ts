import { Injectable } from '@nestjs/common';
import { buildFilesizeSql } from '@tet/backend/collectivites/documents/file-info.utils';
import { bibliothequeFichierTable } from '@tet/backend/collectivites/documents/models/bibliotheque-fichier.table';
import { storageObjectTable } from '@tet/backend/collectivites/documents/models/storage-object.table';
import { collectiviteBucketTable } from '@tet/backend/collectivites/shared/models/collectivite-bucket.table';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import type { DocumentHash } from '@tet/domain/collectivites';
import type { PagePcaetAvisSource } from '@tet/domain/demarches';
import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import { sqlToNullableDateTimeISO } from '../shared/models/demarche-pcaet.dto';
import { pcaetAvisTable } from '../shared/models/pcaet-avis.table';
import { pcaetDemandeAvisTable } from '../shared/models/pcaet-demande-avis.table';

export type PagePcaetFichierStocke = {
  id: number;
  filename: string;
  filesize: number | null;
  hash: string;
  bucketId: string | null;
};

export type PagePcaetAvisRow = Omit<PagePcaetAvisSource, 'pieces'> & {
  pieces: PagePcaetFichierStocke[];
};

@Injectable()
export class GetPagePcaetDocumentsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async isTransmisHorsPlateforme(demarcheId: number): Promise<boolean> {
    const [row] = await this.databaseService.db
      .select({ horsPlateforme: demarcheTable.transmittedOffPlatform })
      .from(demarcheTable)
      .where(eq(demarcheTable.id, demarcheId))
      .limit(1);
    return row?.horsPlateforme ?? false;
  }

  async listFichierIdsConfidentiels(
    fichierIds: number[]
  ): Promise<Set<number>> {
    if (fichierIds.length === 0) {
      return new Set();
    }
    const rows = await this.databaseService.db
      .select({ id: bibliothequeFichierTable.id })
      .from(bibliothequeFichierTable)
      .where(
        and(
          inArray(bibliothequeFichierTable.id, fichierIds),
          eq(bibliothequeFichierTable.confidentiel, true)
        )
      );
    return new Set(rows.map(({ id }) => id));
  }

  async listAvisValides(demarcheId: number): Promise<PagePcaetAvisRow[]> {
    const avis = await this.databaseService.db
      .select({
        id: pcaetAvisTable.id,
        auTitreDe: pcaetAvisTable.auTitreDe,
        emetteurCollectiviteId: pcaetAvisTable.emetteurCollectiviteId,
        emetteur: collectiviteTable.nom,
        valideLe: sqlToNullableDateTimeISO(pcaetAvisTable.valideLe),
        fichierRefs: pcaetAvisTable.fichierRefs,
      })
      .from(pcaetAvisTable)
      .innerJoin(
        pcaetDemandeAvisTable,
        eq(pcaetDemandeAvisTable.id, pcaetAvisTable.demandeAvisId)
      )
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, pcaetAvisTable.emetteurCollectiviteId)
      )
      .where(
        and(
          eq(pcaetDemandeAvisTable.demarcheId, demarcheId),
          isNotNull(pcaetAvisTable.valideLe)
        )
      )
      .orderBy(asc(pcaetAvisTable.valideLe), asc(pcaetAvisTable.auTitreDe));

    return Promise.all(
      avis.map(async (unAvis) => ({
        id: unAvis.id,
        auTitreDe: unAvis.auTitreDe,
        emetteur: unAvis.emetteur ?? '',
        valideLe: unAvis.valideLe,
        pieces: await this.listPiecesAvis(
          unAvis.emetteurCollectiviteId,
          unAvis.fichierRefs
        ),
      }))
    );
  }

  private async listPiecesAvis(
    emetteurCollectiviteId: number,
    fichierRefs: DocumentHash[]
  ): Promise<PagePcaetFichierStocke[]> {
    if (fichierRefs.length === 0) {
      return [];
    }
    const rows = await this.databaseService.db
      .select({
        id: bibliothequeFichierTable.id,
        hash: bibliothequeFichierTable.hash,
        filename: bibliothequeFichierTable.filename,
        bucketId: collectiviteBucketTable.bucketId,
        filesize: buildFilesizeSql(),
      })
      .from(bibliothequeFichierTable)
      .leftJoin(
        collectiviteBucketTable,
        eq(
          collectiviteBucketTable.collectiviteId,
          bibliothequeFichierTable.collectiviteId
        )
      )
      .leftJoin(
        storageObjectTable,
        and(
          eq(storageObjectTable.bucketId, collectiviteBucketTable.bucketId),
          eq(storageObjectTable.name, bibliothequeFichierTable.hash)
        )
      )
      .where(
        and(
          eq(bibliothequeFichierTable.collectiviteId, emetteurCollectiviteId),
          inArray(bibliothequeFichierTable.hash, fichierRefs)
        )
      );

    const parHash = new Map<string, (typeof rows)[number]>(
      rows.map((row) => [row.hash, row])
    );
    return fichierRefs.flatMap((hash) => {
      const row = parHash.get(hash);
      return row
        ? [
            {
              id: row.id,
              filename: row.filename,
              filesize: row.filesize ?? null,
              hash,
              bucketId: row.bucketId ?? null,
            },
          ]
        : [];
    });
  }
}
