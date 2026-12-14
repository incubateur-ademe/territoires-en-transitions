import { Injectable, Logger } from '@nestjs/common';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import {
  getActionsEngagees,
  getObligationPublique,
  getPeriodePcaet,
  PcaetStatutPublicEnum,
  ResumePcaetCouvertureEnum,
  type ResumePcaetApplicable,
  type ResumePcaetCollectivite,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import { GetDemarchePcaetRepository } from '../get-demarche-pcaet/get-demarche-pcaet.repository';
import { GetPagePcaetRepository } from '../get-page-pcaet/get-page-pcaet.repository';
import { GetPagePcaetService } from '../get-page-pcaet/get-page-pcaet.service';
import {
  GetResumePcaetCollectiviteRepository,
  type ResumePcaetCollectiviteRow,
} from './get-resume-pcaet-collectivite.repository';

@Injectable()
export class GetResumePcaetCollectiviteService {
  private readonly logger = new Logger(GetResumePcaetCollectiviteService.name);

  constructor(
    private readonly repository: GetResumePcaetCollectiviteRepository,
    private readonly pagePcaetService: GetPagePcaetService,
    private readonly pagePcaetRepository: GetPagePcaetRepository,
    private readonly getDemarchePcaetRepository: GetDemarchePcaetRepository
  ) {}

  async getResume(
    collectiviteCode: string
  ): Promise<Result<ResumePcaetCollectivite | null, CommonError>> {
    try {
      const collectivite = await this.repository.findCollectiviteVisible(
        collectiviteCode
      );
      if (!collectivite) return success(null);

      const applicable = await this.pagePcaetService.getApplicable(
        collectiviteCode
      );
      if (!applicable.success) return failure(CommonErrorEnum.DATABASE_ERROR);

      const pcaet = applicable.data
        ? await this.loadPcaet(applicable.data.id, collectivite)
        : null;

      return success({
        statut: pcaet
          ? PcaetStatutPublicEnum.ADOPTE
          : PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
        obligation: getObligationPublique({
          obligationDemarche:
            await this.repository.findObligationDerniereDemarchePublique(
              collectivite.id
            ),
          natureInsee: collectivite.natureInsee,
          population: collectivite.population,
        }),
        pcaet,
      });
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture du résumé PCAET de ${collectiviteCode}: ${getErrorMessage(
          error
        )}`
      );
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }

  private async loadPcaet(
    pcaetId: number,
    collectivite: ResumePcaetCollectiviteRow
  ): Promise<ResumePcaetApplicable | null> {
    const demarche = await this.pagePcaetRepository.findDemarchePublique(
      pcaetId
    );
    if (!demarche) return null;

    const [pilotes, nbCommunes, nbEpciCouvertes, statutsFiches] =
      await Promise.all([
        this.getDemarchePcaetRepository.listPilotes([demarche.id]),
        this.repository.countCommunes(demarche.collectiviteId),
        this.repository.countEpciCouvertes(demarche.id),
        this.repository.listStatutsFichesPubliques(demarche.id),
      ]);

    return {
      id: demarche.id,
      titre: demarche.titre,
      couverture:
        demarche.collectiviteId === collectivite.id
          ? ResumePcaetCouvertureEnum.PROPRE
          : ResumePcaetCouvertureEnum.COUVRANTE,
      adopteLe: demarche.adoptedAt,
      periode: getPeriodePcaet(demarche.adoptedAt),
      porteur: { code: demarche.porteurCode, nom: demarche.porteurNom },
      pilotes: (pilotes.get(demarche.id) ?? []).map(({ nom }) => ({ nom })),
      territoireCouvert: { nbCommunes, nbEpciCouvertes },
      ...getActionsEngagees(statutsFiches),
    };
  }
}
