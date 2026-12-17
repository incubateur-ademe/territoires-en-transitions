import { Injectable } from '@nestjs/common';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  computeAvisDeadline,
  DemarchePcaetStatusEnum,
  DemarchePcaetTransitionEnum,
  type DemarchePcaet,
} from '@tet/domain/demarches';
import { GenerateDemarchePcaetExportsService } from '../exports/generate-exports/generate-demarche-pcaet-exports.service';
import { NotifyDossierTransmisService } from '../notifications/notify-dossier-transmis/notify-dossier-transmis.service';
import type { ServiceSansCompte } from '../notifications/notify-dossier-transmis/notify-support-services-sans-compte.props';
import { DemarchePcaetTransitionInput } from '../shared/demarche-pcaet-transition.input';
import { DemarchePcaetTransitionRepository } from '../shared/demarche-pcaet-transition.repository';
import { DemarchePcaetTransitionService } from '../shared/demarche-pcaet-transition.service';
import { PcaetInstructeursRepository } from '../shared/pcaet-instructeurs.repository';
import { TransmettrePourAvisDemarchePcaetError } from './transmettre-pour-avis.errors';
import {
  DemarchePcaetActeurEnum,
  DemarchePcaetEventEnum,
} from '../shared/tracking/demarche-pcaet-tracking.constants';
import { DemarchePcaetTrackingService } from '../shared/tracking/demarche-pcaet-tracking.service';

@Injectable()
export class TransmettrePourAvisDemarchePcaetService {
  constructor(
    private readonly transitionService: DemarchePcaetTransitionService,
    private readonly transitionRepository: DemarchePcaetTransitionRepository,
    private readonly instructeursRepository: PcaetInstructeursRepository,
    private readonly notifyDossierTransmisService: NotifyDossierTransmisService,
    private readonly generateExportsService: GenerateDemarchePcaetExportsService,
    private readonly trackingService: DemarchePcaetTrackingService
  ) {}

  /**
   * Transmet le dossier aux instances consultatives (préfet de région, conseil
   * régional, MRAe).
   *
   * Trois effets propres à cette transition : les instructeurs qui couvrent la
   * collectivité sont saisis, les classeurs du dossier (plan, indicateurs)
   * sont figés, l'échéance de remise des avis est figée.
   */
  async transmettre(
    input: DemarchePcaetTransitionInput,
    context: ServiceSecondArg
  ): Promise<Result<DemarchePcaet, TransmettrePourAvisDemarchePcaetError>> {
    return this.transmettreParTransition(
      input,
      DemarchePcaetTransitionEnum.TRANSMETTRE_POUR_AVIS,
      context
    );
  }

  /**
   * Un super admin remet dans le circuit d'avis un dossier déclaré instruit hors
   * plateforme. Mêmes effets qu'une transmission, à ceci près : un dossier déjà
   * transmis par le passé reprend sa date et son échéance d'origine, et ses
   * services ne sont pas notifiés une seconde fois.
   */
  async remettreEnInstruction(
    input: DemarchePcaetTransitionInput,
    context: ServiceSecondArg
  ): Promise<Result<DemarchePcaet, TransmettrePourAvisDemarchePcaetError>> {
    return this.transmettreParTransition(
      input,
      DemarchePcaetTransitionEnum.REMETTRE_EN_INSTRUCTION,
      context
    );
  }

  private async transmettreParTransition(
    input: DemarchePcaetTransitionInput,
    transition:
      | typeof DemarchePcaetTransitionEnum.TRANSMETTRE_POUR_AVIS
      | typeof DemarchePcaetTransitionEnum.REMETTRE_EN_INSTRUCTION,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<DemarchePcaet, TransmettrePourAvisDemarchePcaetError>> {
    const isReprise =
      transition === DemarchePcaetTransitionEnum.REMETTRE_EN_INSTRUCTION;
    let dejaTransmisLe: string | null = null;
    // Recueilli dans la transaction, exploité après : le mail au support ne se
    // rejoue pas à l'envers, il attend que la transmission soit acquise.
    let servicesSansCompte: ServiceSansCompte[] = [];
    let saisines: { type: string; perimetre: string }[] = [];
    // Écrits hors de la base : à retirer si la transaction est annulée.
    let storedPaths: string[] = [];

    const result = await this.transitionService.apply(
      input,
      transition,
      { user, tx },
      async ({ demarche, transaction }) => {
        // Transmettre, c'est saisir : sans cette ligne le dossier n'atteindrait
        // aucun tableau d'instructeur. Dans la transaction de la transition,
        // donc un dossier ne peut pas passer `transmis_pour_avis` en laissant
        // ses destinataires derrière lui. Le mode démo n'y fait pas exception :
        // ce sont les services qui couvrent la collectivité de test qui sont
        // saisis.
        const demandes = await this.instructeursRepository.saisirInstructeurs(
          {
            demarcheId: demarche.id,
            collectiviteId: demarche.collectiviteId,
          },
          transaction
        );
        saisines = demandes;

        if (isReprise) {
          await this.instructeursRepository.setSaisinesSource(
            { demarcheId: demarche.id, source: 'transmission' },
            transaction
          );
          dejaTransmisLe =
            await this.transitionRepository.findStatusFirstEnteredAt(
              demarche.id,
              DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
              transaction
            );
        }

        if (dejaTransmisLe === null) {
          servicesSansCompte =
            await this.notifyDossierTransmisService.creerNotifications(
              { demarcheId: demarche.id, demandes, createdBy: user.id },
              transaction
            );
        }

        // Les exports figés du dossier tel qu'il est transmis, dans la même
        // transaction : sans export figé, pas de transmission — la saisine et
        // les notifications sont annulées avec elle. En dernier : c'est l'étape
        // la plus longue, et la seule à écrire hors de la base.
        const exports = await this.generateExportsService.generate(
          {
            demarche,
            transition: DemarchePcaetTransitionEnum.TRANSMETTRE_POUR_AVIS,
            userId: user.id,
          },
          transaction
        );
        if (!exports.success) {
          return failure(exports.error, exports.cause);
        }
        storedPaths = exports.data.storedPaths;

        // L'échéance est figée maintenant : si le délai légal change, les
        // dossiers déjà transmis gardent celle qui s'appliquait à eux.
        const transmisLe =
          dejaTransmisLe === null ? new Date() : new Date(dejaTransmisLe);
        return success({
          transmittedAt: transmisLe.toISOString(),
          avisDeadlineAt: computeAvisDeadline(transmisLe).toISOString(),
          ...(isReprise && { transmittedOffPlatform: false }),
          // Une reprise relit cette date dans le journal : elle doit y être
          // exactement celle de la transmission.
          ...(dejaTransmisLe === null && {
            journalisedAt: transmisLe.toISOString(),
          }),
        });
      }
    );

    // Le stockage n'est nettoyé qu'une fois la transaction de ce service
    // terminée : il ne doit pas recevoir de `tx` englobant, dont l'échec
    // remonterait en exception (pas de nettoyage) ou dont le rollback
    // surviendrait après coup.
    if (!result.success) {
      await this.generateExportsService.discard(storedPaths);
    } else if (dejaTransmisLe === null) {
      await this.notifyDossierTransmisService.alerterSupport({
        demarche: result.data,
        services: servicesSansCompte,
      });
      this.trackingService.track(
        DemarchePcaetEventEnum.TRANSMISE,
        result.data,
        {
          userId: user.id,
          acteur: isReprise
            ? DemarchePcaetActeurEnum.SUPER_ADMIN
            : DemarchePcaetActeurEnum.COLLECTIVITE,
          properties: {
            nbSaisines: saisines.length,
            nbSaisinesSecondaires: saisines.filter(
              ({ perimetre }) => perimetre === 'secondaire'
            ).length,
            typesSaisis: [...new Set(saisines.map(({ type }) => type))].sort(),
            nbServicesSansCompte: servicesSansCompte.length,
          },
        }
      );
    }

    return result;
  }
}
