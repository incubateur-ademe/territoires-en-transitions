import { Injectable } from '@nestjs/common';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { Result } from '@tet/backend/utils/result.type';
import {
  DemarchePcaetTransitionEnum,
  type DemarchePcaet,
} from '@tet/domain/demarches';
import { DemarchePcaetExportRepository } from '../exports/demarche-pcaet-export.repository';
import { DemarchePcaetExportsStorageService } from '../exports/demarche-pcaet-exports-storage.service';
import { DemarchePcaetTransitionInput } from '../shared/demarche-pcaet-transition.input';
import { DemarchePcaetTransitionService } from '../shared/demarche-pcaet-transition.service';
import { PcaetInstructeursRepository } from '../shared/pcaet-instructeurs.repository';
import { DeclarerInstruitHorsPlateformeError } from './declarer-instruit-hors-plateforme.errors';

@Injectable()
export class DeclarerInstruitHorsPlateformeService {
  constructor(
    private readonly transitionService: DemarchePcaetTransitionService,
    private readonly instructeursRepository: PcaetInstructeursRepository,
    private readonly exportRepository: DemarchePcaetExportRepository,
    private readonly exportsStorageService: DemarchePcaetExportsStorageService
  ) {}

  /**
   * Un super admin sort du circuit d'avis un dossier transmis par erreur, alors
   * qu'il a été instruit ailleurs. Le dossier devient ce qu'il aurait été déclaré
   * hors plateforme à la création : sans transmission, échéance ni export figé.
   *
   * La date de transmission est effacée à dessein : sa présence vaut attestation
   * des pièces amont (guard `dossierComplet`), or celles-ci se rouvrent. Le
   * journal des statuts la garde pour `remettreEnInstruction`.
   */
  async declarer(
    input: DemarchePcaetTransitionInput,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<DemarchePcaet, DeclarerInstruitHorsPlateformeError>> {
    const result = await this.transitionService.apply(
      input,
      DemarchePcaetTransitionEnum.DECLARER_INSTRUIT_HORS_PLATEFORME,
      { user, tx },
      async ({ demarche, transaction }) => {
        await this.instructeursRepository.setSaisinesSource(
          { demarcheId: demarche.id, source: 'depot_hors_plateforme' },
          transaction
        );
        await this.exportRepository.replaceForTransition(
          {
            demarcheId: demarche.id,
            transition: DemarchePcaetTransitionEnum.TRANSMETTRE_POUR_AVIS,
            exports: [],
            userId: user.id,
          },
          transaction
        );
        return {
          transmittedAt: null,
          avisDeadlineAt: null,
          transmittedOffPlatform: true,
        };
      }
    );

    // Hors de la base, donc une fois la transition acquise seulement.
    if (result.success) {
      await this.exportsStorageService.removeAll(result.data.id);
    }
    return result;
  }
}
