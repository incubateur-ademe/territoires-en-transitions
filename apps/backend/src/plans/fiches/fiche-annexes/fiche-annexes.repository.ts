import { Injectable, Logger } from '@nestjs/common';
import { excludeConfidentielRow } from '@tet/backend/collectivites/documents/confidentiel.utils';
import { buildFilesizeSql } from '@tet/backend/collectivites/documents/file-info.utils';
import { annexeTable } from '@tet/backend/collectivites/documents/models/annexe.table';
import { bibliothequeFichierTable } from '@tet/backend/collectivites/documents/models/bibliotheque-fichier.table';
import { storageObjectTable } from '@tet/backend/collectivites/documents/models/storage-object.table';
import { collectiviteBucketTable } from '@tet/backend/collectivites/shared/models/collectivite-bucket.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { createdByNom, dcpTable } from '@tet/backend/users/models/dcp.table';
import { sqlToDateTimeISO } from '@tet/backend/utils/column.utils';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import type { StoredDocumentHash } from '@tet/domain/collectivites';
import { and, asc, eq, inArray, SQL, sql } from 'drizzle-orm';

export type AnnexeListRow = {
  fichierId: number | null;
  id: number;
  collectiviteId: number;
  ficheId: number;
  commentaire: string | null;
  modifiedAt: string;
  modifiedByNom: string | null;
  lien: { titre: string; url: string } | null;
  filename: string | null;
  confidentiel: boolean | null;
  hash: StoredDocumentHash | null;
  bucketId: string | null;
  filesize: number | null;
};

/**
 * Annexes visibles depuis la collectivité consultée, dans l'onglet Documents
 * comme dans le filtre « documents liés » des fiches : celles de la
 * collectivité, sur une fiche dont elle est propriétaire (une fiche partagée
 * ne montre aucun document aux autres collectivités), sans les fichiers
 * confidentiels si l'utilisateur ne peut pas les lire.
 *
 * La requête doit joindre `bibliothequeFichierTable` sur `annexe.fichier_id`.
 * Le droit de lire les documents de la collectivité reste à vérifier par
 * l'appelant.
 */
export function getVisibleAnnexesCondition({
  collectiviteId,
  canReadConfidentiel,
}: {
  /** `null` : lectures internes, sans collectivité consultée */
  collectiviteId: number | null;
  canReadConfidentiel: boolean;
}): SQL | undefined {
  return and(
    collectiviteId === null
      ? undefined
      : and(
          eq(annexeTable.collectiviteId, collectiviteId),
          // sous-requête non corrélée : `fiche_action` y désigne la table
          // interne, même dans une requête externe sur `fiche_action`
          sql`${annexeTable.ficheId} in (select ${
            ficheActionTable.id
          } from ${ficheActionTable} where ${eq(
            ficheActionTable.collectiviteId,
            collectiviteId
          )})`
        ),
    excludeConfidentielRow({
      fichierIdColumn: annexeTable.fichierId,
      confidentielColumn: bibliothequeFichierTable.confidentiel,
      canReadConfidentiel,
    })
  );
}

@Injectable()
export class FicheAnnexesRepository {
  private readonly logger = new Logger(FicheAnnexesRepository.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async findByFicheIds(
    collectiviteId: number,
    ficheIds: number[],
    canReadConfidentiel: boolean
  ): Promise<AnnexeListRow[]> {
    const conditions: (SQL | undefined)[] = [
      inArray(annexeTable.ficheId, ficheIds),
      getVisibleAnnexesCondition({ collectiviteId, canReadConfidentiel }),
    ];

    return this.databaseService.db
      .select({
        fichierId: annexeTable.fichierId,
        id: annexeTable.id,
        collectiviteId: annexeTable.collectiviteId,
        ficheId: annexeTable.ficheId,
        commentaire: annexeTable.commentaire,
        modifiedAt: sqlToDateTimeISO(annexeTable.modifiedAt),
        modifiedByNom: createdByNom,
        lien: annexeTable.lien,
        filename: bibliothequeFichierTable.filename,
        confidentiel: bibliothequeFichierTable.confidentiel,
        hash: bibliothequeFichierTable.hash,
        bucketId: collectiviteBucketTable.bucketId,
        filesize: buildFilesizeSql(),
      })
      .from(annexeTable)
      .leftJoin(
        bibliothequeFichierTable,
        eq(annexeTable.fichierId, bibliothequeFichierTable.id)
      )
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
      .leftJoin(dcpTable, eq(annexeTable.modifiedBy, dcpTable.id))
      .where(and(...conditions))
      .orderBy(
        asc(sql`${annexeTable.lien}->>'titre'`),
        asc(bibliothequeFichierTable.filename)
      );
  }
}
