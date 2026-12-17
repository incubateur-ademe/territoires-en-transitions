import { Injectable } from '@nestjs/common';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { Result } from '@tet/backend/utils/result.type';
import {
  DemarchePcaetTransitionEnum,
  type DemarchePcaet,
} from '@tet/domain/demarches';
import { DemarchePcaetTransitionInput } from '../shared/demarche-pcaet-transition.input';
import { DemarchePcaetTransitionService } from '../shared/demarche-pcaet-transition.service';
import { PcaetInstructeursRepository } from '../shared/pcaet-instructeurs.repository';
import { DeclarerInstruitHorsPlateformeError } from './declarer-instruit-hors-plateforme.errors';

/**
 * Les corrections d'un super admin sur un dossier créé dans le mauvais circuit :
 * en élaboration alors qu'il a été instruit ailleurs, ou l'inverse.
 */
@Injectable()
export class DeclarerInstruitHorsPlateformeService {
  constructor(
    private readonly transitionService: DemarchePcaetTransitionService,
    private readonly instructeursRepository: PcaetInstructeursRepository
  ) {}

  /**
   * Le dossier devient ce qu'il aurait été déclaré hors plateforme à la
   * création : les services qui couvrent la collectivité sont saisis, sans avis
   * attendu ni notification.
   */
  async declarer(
    input: DemarchePcaetTransitionInput,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<DemarchePcaet, DeclarerInstruitHorsPlateformeError>> {
    return this.transitionService.apply(
      input,
      DemarchePcaetTransitionEnum.DECLARER_INSTRUIT_HORS_PLATEFORME,
      { user, tx },
      async ({ demarche, transaction }) => {
        await this.instructeursRepository.saisirInstructeurs(
          {
            demarcheId: demarche.id,
            collectiviteId: demarche.collectiviteId,
            source: 'depot_hors_plateforme',
          },
          transaction
        );
        return { transmittedOffPlatform: true };
      }
    );
  }

  /**
   * Le dossier revient en élaboration, comme s'il avait été créé dans le
   * circuit de la plateforme : ses saisines partent, la transmission les
   * refera et notifiera les services.
   */
  async remettreEnElaboration(
    input: DemarchePcaetTransitionInput,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<DemarchePcaet, DeclarerInstruitHorsPlateformeError>> {
    return this.transitionService.apply(
      input,
      DemarchePcaetTransitionEnum.REMETTRE_EN_ELABORATION,
      { user, tx },
      async ({ demarche, transaction }) => {
        await this.instructeursRepository.deleteSaisinesSansAvis(
          demarche.id,
          transaction
        );
        return { transmittedOffPlatform: false };
      }
    );
  }
}
