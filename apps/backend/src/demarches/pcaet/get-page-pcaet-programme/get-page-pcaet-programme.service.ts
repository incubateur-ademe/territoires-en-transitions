import { Injectable, Logger } from '@nestjs/common';
import { DemarchePlansContenuRepository } from '@tet/backend/demarches/shared/demarche-plans-contenu.repository';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  toPagePcaetProgramme,
  type PagePcaetProgramme,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import {
  GetPagePcaetError,
  GetPagePcaetErrorEnum,
} from '../get-page-pcaet/get-page-pcaet.errors';
import { GetPagePcaetRepository } from '../get-page-pcaet/get-page-pcaet.repository';
import { GetPagePcaetProgrammeRepository } from './get-page-pcaet-programme.repository';

@Injectable()
export class GetPagePcaetProgrammeService {
  private readonly logger = new Logger(GetPagePcaetProgrammeService.name);

  constructor(
    private readonly pagePcaetRepository: GetPagePcaetRepository,
    private readonly plansContenuRepository: DemarchePlansContenuRepository,
    private readonly repository: GetPagePcaetProgrammeRepository
  ) {}

  async getProgramme(
    pcaetId: number
  ): Promise<Result<PagePcaetProgramme, GetPagePcaetError>> {
    try {
      const demarche = await this.pagePcaetRepository.findDemarchePublique(
        pcaetId
      );
      if (!demarche) {
        return failure(GetPagePcaetErrorEnum.PCAET_NOT_FOUND);
      }
      const plans = await this.plansContenuRepository.listPlansAvecContenu({
        demarcheId: demarche.id,
        collectiviteId: demarche.collectiviteId,
        hideFichesRestreintes: true,
        activePlansOnly: true,
      });
      const fiches = await this.repository.listFichesPubliques(
        plans.flatMap((plan) =>
          [plan.fiches, ...plan.axes.map((axe) => axe.fiches)].flatMap(
            (liste) => liste.map(({ id }) => id)
          )
        )
      );
      return success(toPagePcaetProgramme(plans, fiches));
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture du programme d’actions du PCAET ${pcaetId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(GetPagePcaetErrorEnum.DATABASE_ERROR);
    }
  }
}
