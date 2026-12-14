import { Injectable, Logger } from '@nestjs/common';
import { DemarcheDocumentsRepository } from '@tet/backend/demarches/shared/demarche-documents.repository';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import {
  DemarcheTypeEnum,
  listPagePcaetFichierIds,
  toPagePcaetDocuments,
  type PagePcaetDocuments,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import { GetPagePcaetRepository } from '../get-page-pcaet/get-page-pcaet.repository';
import {
  GetPagePcaetDocumentsError,
  GetPagePcaetDocumentsErrorEnum,
} from './get-page-pcaet-documents.errors';
import { GetPagePcaetDocumentUrlInput } from './get-page-pcaet-documents.input';
import type { PagePcaetDocumentUrl } from './get-page-pcaet-documents.output';
import {
  GetPagePcaetDocumentsRepository,
  type PagePcaetFichierStocke,
} from './get-page-pcaet-documents.repository';

const DOWNLOAD_URL_TTL_SECONDS = 60;

type PagePcaetDocumentsCharges = {
  documents: PagePcaetDocuments;
  fichiersTelechargeables: Map<number, PagePcaetFichierStocke>;
};

@Injectable()
export class GetPagePcaetDocumentsService {
  private readonly logger = new Logger(GetPagePcaetDocumentsService.name);

  constructor(
    private readonly pagePcaetRepository: GetPagePcaetRepository,
    private readonly repository: GetPagePcaetDocumentsRepository,
    private readonly demarcheDocumentsRepository: DemarcheDocumentsRepository,
    private readonly documentStorageService: DocumentStorageService
  ) {}

  async getDocuments(
    pcaetId: number
  ): Promise<Result<PagePcaetDocuments, GetPagePcaetDocumentsError>> {
    const result = await this.load(pcaetId);
    return result.success ? success(result.data.documents) : result;
  }

  async getDocumentUrl({
    pcaetId,
    fichierId,
  }: GetPagePcaetDocumentUrlInput): Promise<
    Result<PagePcaetDocumentUrl, GetPagePcaetDocumentsError>
  > {
    const result = await this.load(pcaetId);
    if (!result.success) {
      return result;
    }
    const fichier = result.data.fichiersTelechargeables.get(fichierId);
    if (!fichier?.bucketId || fichier.filesize === null) {
      return failure(GetPagePcaetDocumentsErrorEnum.DOCUMENT_NOT_FOUND);
    }

    const signedUrlResult =
      await this.documentStorageService.createSignedDownloadUrl({
        bucketId: fichier.bucketId,
        key: fichier.hash,
        expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
        downloadFilename: fichier.filename,
      });
    if (!signedUrlResult.success) {
      return failure(GetPagePcaetDocumentsErrorEnum.DOCUMENT_URL_ERROR);
    }
    return success({
      url: signedUrlResult.data.signedUrl,
      filename: fichier.filename,
    });
  }

  private async load(
    pcaetId: number
  ): Promise<Result<PagePcaetDocumentsCharges, GetPagePcaetDocumentsError>> {
    try {
      const demarche = await this.pagePcaetRepository.findDemarchePublique(
        pcaetId
      );
      if (!demarche) {
        return failure(GetPagePcaetDocumentsErrorEnum.PCAET_NOT_FOUND);
      }

      const [snapshot, horsPlateforme, avis] = await Promise.all([
        this.demarcheDocumentsRepository.loadSnapshot({
          demarcheId: demarche.id,
          demarcheType: DemarcheTypeEnum.PCAET,
          collectiviteId: demarche.collectiviteId,
        }),
        this.repository.isTransmisHorsPlateforme(demarche.id),
        this.repository.listAvisValides(demarche.id),
      ]);

      const fichiersDuDossier = [
        ...snapshot.documents,
        ...snapshot.documentsAdditional,
      ].flatMap(({ fichier }) => (fichier ? [fichier] : []));
      const fichierIdsConfidentiels =
        await this.repository.listFichierIdsConfidentiels(
          fichiersDuDossier.map(({ id }) => id)
        );

      const documents = toPagePcaetDocuments({
        snapshot,
        horsPlateforme,
        fichierIdsConfidentiels,
        avis,
      });

      const fichiersStockes = new Map<number, PagePcaetFichierStocke>(
        [...fichiersDuDossier, ...avis.flatMap(({ pieces }) => pieces)].map(
          (fichier) => [fichier.id, fichier]
        )
      );
      const fichiersTelechargeables = new Map(
        listPagePcaetFichierIds(documents).flatMap((id) => {
          const fichier = fichiersStockes.get(id);
          return fichier ? [[id, fichier] as const] : [];
        })
      );

      return success({ documents, fichiersTelechargeables });
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture des documents du PCAET ${pcaetId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(GetPagePcaetDocumentsErrorEnum.DATABASE_ERROR);
    }
  }
}
