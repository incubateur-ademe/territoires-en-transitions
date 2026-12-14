import { Injectable, Logger } from '@nestjs/common';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import {
  getPagePcaetHistorique,
  getPcaetApplicable,
  toPagePcaetDiagnostic,
  type PagePcaetApplicable,
  type PagePcaetDiagnostic,
  type PagePcaetEnTete,
  type PagePcaetHistoriqueCandidat,
  type PcaetCandidat,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import { GetDemarchePcaetRepository } from '../get-demarche-pcaet/get-demarche-pcaet.repository';
import { GetResumePcaetCollectiviteRepository } from '../get-resume-pcaet-collectivite/get-resume-pcaet-collectivite.repository';
import { DemarchePcaetDiagnosticService } from '../shared/demarche-pcaet-diagnostic.service';
import {
  GetPagePcaetError,
  GetPagePcaetErrorEnum,
} from './get-page-pcaet.errors';
import {
  GetPagePcaetRepository,
  type PagePcaetDemarcheRow,
} from './get-page-pcaet.repository';

const toCandidat = (demarche: PagePcaetDemarcheRow): PcaetCandidat => ({
  id: demarche.id,
  status: demarche.status,
  adoptedAt: demarche.adoptedAt,
  publishedAt: demarche.publishedAt,
  porteur: { id: demarche.collectiviteId, nom: demarche.porteurNom },
});

const toHistoriqueCandidat = (
  demarche: PagePcaetDemarcheRow
): PagePcaetHistoriqueCandidat => ({
  ...toCandidat(demarche),
  titre: demarche.titre,
  porteurCode: demarche.porteurCode,
});

const toPorteur = (demarche: PagePcaetDemarcheRow) => ({
  code: demarche.porteurCode,
  nom: demarche.porteurNom,
});

@Injectable()
export class GetPagePcaetService {
  private readonly logger = new Logger(GetPagePcaetService.name);

  constructor(
    private readonly repository: GetPagePcaetRepository,
    private readonly getDemarchePcaetRepository: GetDemarchePcaetRepository,
    private readonly diagnosticService: DemarchePcaetDiagnosticService,
    private readonly resumePcaetRepository: GetResumePcaetCollectiviteRepository
  ) {}

  async getEnTete(
    pcaetId: number
  ): Promise<Result<PagePcaetEnTete, GetPagePcaetError>> {
    try {
      const demarche = await this.repository.findDemarchePublique(pcaetId);
      if (!demarche) {
        return failure(GetPagePcaetErrorEnum.PCAET_NOT_FOUND);
      }
      const [pilotes, propres, couvrantes, nbCommunes, nbEpciCouvertes] =
        await Promise.all([
          this.getDemarchePcaetRepository.listPilotes([demarche.id]),
          this.repository.listDemarchesPropres([demarche.collectiviteId]),
          this.repository.listDemarchesCouvrantes([demarche.collectiviteId]),
          this.resumePcaetRepository.countCommunes(demarche.collectiviteId),
          this.resumePcaetRepository.countEpciCouvertes(demarche.id),
        ]);
      const { statut, remplacePar, historique } = getPagePcaetHistorique(
        demarche.id,
        {
          propres: propres.map(toHistoriqueCandidat),
          couvrants: couvrantes.map(toHistoriqueCandidat),
        }
      );
      return success({
        id: demarche.id,
        titre: demarche.titre,
        statut,
        lanceLe: demarche.launchedAt,
        deposeLe: demarche.transmittedAt,
        modifieLe: demarche.modifiedAt,
        adopteLe: demarche.adoptedAt,
        pilotes: (pilotes.get(demarche.id) ?? []).map(({ nom }) => ({ nom })),
        porteur: toPorteur(demarche),
        territoireCouvert: { nbCommunes, nbEpciCouvertes },
        remplacePar,
        historique,
      });
    } catch (error) {
      return this.databaseFailure('l’en-tête', pcaetId, error);
    }
  }

  async getDiagnostic(
    pcaetId: number
  ): Promise<Result<PagePcaetDiagnostic, GetPagePcaetError>> {
    try {
      const demarche = await this.repository.findDemarchePublique(pcaetId);
      if (!demarche) {
        return failure(GetPagePcaetErrorEnum.PCAET_NOT_FOUND);
      }
      const diagnostic = await this.diagnosticService.loadPayload({
        demarcheId: demarche.id,
        collectiviteId: demarche.collectiviteId,
      });
      return success(toPagePcaetDiagnostic(diagnostic));
    } catch (error) {
      return this.databaseFailure('le diagnostic', pcaetId, error);
    }
  }

  async getApplicable(
    collectiviteCode: string
  ): Promise<Result<PagePcaetApplicable | null, GetPagePcaetError>> {
    try {
      const collectivite = await this.repository.findCollectiviteVisible(
        collectiviteCode
      );
      if (!collectivite) {
        return success(null);
      }
      const epciIds =
        collectivite.type === collectiviteTypeEnum.COMMUNE
          ? await this.repository.listEpciIdsDeLaCommune(collectivite.id)
          : [];
      const ids = [collectivite.id, ...epciIds];
      const [propres, couvrantes] = await Promise.all([
        this.repository.listDemarchesPropres(ids),
        this.repository.listDemarchesCouvrantes(ids),
      ]);

      const deLaCollectivite = (id: number) => ({
        propres: propres
          .filter((demarche) => demarche.collectiviteId === id)
          .map(toCandidat),
        couvrants: couvrantes
          .filter((demarche) => demarche.couverteId === id)
          .map(toCandidat),
      });
      const desEpci = epciIds.map(deLaCollectivite);

      const applicable = getPcaetApplicable({
        ...deLaCollectivite(collectivite.id),
        epciDeLaCommune:
          desEpci.length > 0
            ? {
                propres: desEpci.flatMap(({ propres }) => propres),
                couvrants: desEpci.flatMap(({ couvrants }) => couvrants),
              }
            : undefined,
      });
      if (!applicable) {
        return success(null);
      }
      const demarche = [...propres, ...couvrantes].find(
        ({ id }) => id === applicable.id
      );
      return success(
        demarche ? { id: demarche.id, porteur: toPorteur(demarche) } : null
      );
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture du PCAET applicable de ${collectiviteCode}: ${getErrorMessage(
          error
        )}`
      );
      return failure(GetPagePcaetErrorEnum.DATABASE_ERROR);
    }
  }

  private databaseFailure(
    subject: string,
    pcaetId: number,
    error: unknown
  ): Result<never, GetPagePcaetError> {
    this.logger.error(
      `Erreur lors de la lecture de ${subject} du PCAET ${pcaetId}: ${getErrorMessage(
        error
      )}`
    );
    return failure(GetPagePcaetErrorEnum.DATABASE_ERROR);
  }
}
