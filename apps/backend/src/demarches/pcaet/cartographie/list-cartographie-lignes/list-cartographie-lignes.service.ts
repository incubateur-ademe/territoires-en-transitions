import { Injectable } from '@nestjs/common';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  comparePcaetPlusRecent,
  DemarchePcaetStatusEnum,
  getAffichagePublicPcaet,
  type PcaetAffichagePublic,
  type PcaetAvancementPublic,
  type PcaetDemarcheDeposee,
} from '@tet/domain/demarches';
import {
  PerimetreInstructeurRepository,
  RegionPerimetre,
} from '../../shared/perimetre-instructeur.repository';
import { CartographiePermissionsService } from '../cartographie-permissions.service';
import {
  CartographieError,
  CartographieErrorEnum,
} from '../cartographie.errors';
import { CartographieInput } from '../cartographie.input';
import {
  CartographieCollectiviteRow,
  CartographieRepository,
} from '../cartographie.repository';

export type CartographieStatutAffiche = Pick<
  PcaetAffichagePublic,
  'statut' | 'etapeDemarche' | 'dateTransmission' | 'dateAdoption'
>;

export type CartographieLigne = {
  collectiviteId: number;
  nom: string;
  code: string | null;
  regionCode: string | null;
  region: string | null;
  plateforme: CartographieStatutAffiche;
  avancement: PcaetAvancementPublic | null;
  publie: CartographieStatutAffiche;
  modifieLe: string | null;
  modifiePar: string | null;
};

export type CartographieLignes = {
  canMutate: boolean;
  regions: RegionPerimetre[];
  lignes: CartographieLigne[];
};

const toStatutAffiche = ({
  statut,
  etapeDemarche,
  dateTransmission,
  dateAdoption,
}: CartographieStatutAffiche): CartographieStatutAffiche => ({
  statut,
  etapeDemarche,
  dateTransmission,
  dateAdoption,
});

const getPublieApplicable = (demarches: PcaetDemarcheDeposee[]) =>
  demarches
    .filter(({ status }) => status === DemarchePcaetStatusEnum.PUBLIE)
    .sort(comparePcaetPlusRecent)
    .map(({ id, adoptedAt }) => ({ id, adoptedAt }))[0] ?? null;

const toAvancement = (
  row: CartographieCollectiviteRow
): PcaetAvancementPublic | null =>
  row.avancementStatus
    ? {
        status: row.avancementStatus,
        transmittedAt: row.transmittedAt,
        adoptedAt: row.adoptedAt,
      }
    : null;

@Injectable()
export class ListCartographieLignesService {
  constructor(
    private readonly permissionsService: CartographiePermissionsService,
    private readonly perimetreRepository: PerimetreInstructeurRepository,
    private readonly repository: CartographieRepository
  ) {}

  async list(
    { collectiviteId }: CartographieInput,
    { user }: ServiceSecondArg
  ): Promise<Result<CartographieLignes, CartographieError>> {
    const { canRead, canMutate, perimetre } =
      await this.permissionsService.getAccess(collectiviteId, { user });
    if (!canRead || !perimetre) {
      return failure(CartographieErrorEnum.UNAUTHORIZED);
    }

    const [rows, regions] = await Promise.all([
      this.repository.listCollectivites(perimetre),
      this.perimetreRepository.listRegions(perimetre),
    ]);
    const demarches = await this.repository.listDemarches(
      rows.map(({ id }) => id)
    );
    const demarchesParCollectivite = new Map<number, PcaetDemarcheDeposee[]>();
    for (const demarche of demarches) {
      const liste = demarchesParCollectivite.get(demarche.collectiviteId) ?? [];
      liste.push(demarche);
      demarchesParCollectivite.set(demarche.collectiviteId, liste);
    }

    const lignes = rows.map((row): CartographieLigne => {
      const propres = demarchesParCollectivite.get(row.id) ?? [];
      const applicable = getPublieApplicable(propres);
      const avancement = toAvancement(row);
      return {
        collectiviteId: row.id,
        nom: row.nom,
        code: row.code,
        regionCode: row.regionCode,
        region: row.region,
        plateforme: toStatutAffiche(
          getAffichagePublicPcaet({
            demarches: propres,
            applicable,
            avancement: null,
          })
        ),
        avancement,
        publie: toStatutAffiche(
          getAffichagePublicPcaet({
            demarches: propres,
            applicable,
            avancement,
          })
        ),
        modifieLe: row.modifiedAt,
        modifiePar: row.modifiedByNom,
      };
    });

    return success({ canMutate, regions, lignes });
  }
}
