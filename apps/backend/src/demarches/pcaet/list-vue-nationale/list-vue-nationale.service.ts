import { Injectable, Logger } from '@nestjs/common';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import {
  comparePcaetPlusRecent,
  estNatureSupraPcaet,
  getAffichagePublicPcaet,
  getLabelsEnVigueur,
  getObligationPublique,
  getPcaetApplicable,
  type PcaetAvancementPublic,
  type PcaetCandidat,
  type VueNationaleEpciCouverte,
  type VueNationaleLabel,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import {
  ListVueNationaleRepository,
  type VueNationaleAvancementRow,
  type VueNationaleCollectiviteRow,
  type VueNationaleDemarcheRow,
} from './list-vue-nationale.repository';

const toCandidat = (demarche: VueNationaleDemarcheRow): PcaetCandidat => ({
  id: demarche.id,
  status: demarche.status,
  adoptedAt: demarche.adoptedAt,
  publishedAt: demarche.publishedAt,
  porteur: { id: demarche.collectiviteId, nom: demarche.porteurNom },
});

const toAvancement = ({
  status,
  transmittedAt,
  adoptedAt,
}: VueNationaleAvancementRow): PcaetAvancementPublic => ({
  status,
  transmittedAt,
  adoptedAt,
});

const groupBy = <T>(items: T[], key: (item: T) => number) => {
  const groupes = new Map<number, T[]>();
  for (const item of items) {
    const groupe = groupes.get(key(item));
    if (groupe) groupe.push(item);
    else groupes.set(key(item), [item]);
  }
  return groupes;
};

@Injectable()
export class ListVueNationaleService {
  private readonly logger = new Logger(ListVueNationaleService.name);

  constructor(private readonly repository: ListVueNationaleRepository) {}

  async list(): Promise<Result<VueNationalePcaetLigne[], CommonError>> {
    try {
      const [
        collectivites,
        demarches,
        couvertures,
        labellisations,
        avancements,
      ] = await Promise.all([
        this.repository.listCollectivites(),
        this.repository.listDemarchesPcaet(),
        this.repository.listCouverturesEnVigueur(),
        this.repository.listLabellisations(),
        this.repository.listAvancementsPublics(),
      ]);

      const avancementParCollectivite = new Map(
        avancements.map((avancement) => [
          avancement.collectiviteId,
          toAvancement(avancement),
        ])
      );

      const labelsParCollectivite = new Map(
        [...groupBy(labellisations, (l) => l.collectiviteId)].map(
          ([collectiviteId, labellisationsCollectivite]) => [
            collectiviteId,
            getLabelsEnVigueur(labellisationsCollectivite),
          ]
        )
      );
      const demarchesParId = new Map(demarches.map((d) => [d.id, d]));
      const demarchesParPorteur = groupBy(demarches, (d) => d.collectiviteId);
      const couvrantesParCollectivite = groupBy(
        couvertures.flatMap((couverture) => {
          const demarche = demarchesParId.get(couverture.demarcheId);
          return demarche
            ? [{ collectiviteId: couverture.collectiviteId, demarche }]
            : [];
        }),
        (couverture) => couverture.collectiviteId
      );
      const epciParId = new Map(
        collectivites.flatMap(({ id, code, nom }) =>
          code ? [[id, { code, nom }] as const] : []
        )
      );
      const epciCouvertesParDemarche = new Map(
        [...groupBy(couvertures, (c) => c.demarcheId)].map(
          ([demarcheId, couvertes]) => [
            demarcheId,
            couvertes
              .flatMap(({ collectiviteId }) => {
                const epci = epciParId.get(collectiviteId);
                return epci ? [epci] : [];
              })
              .sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
          ]
        )
      );

      return success(
        collectivites.flatMap((collectivite) => {
          if (!collectivite.code) return [];
          const ligne = this.toLigne(
            { ...collectivite, code: collectivite.code },
            demarchesParPorteur.get(collectivite.id) ?? [],
            (couvrantesParCollectivite.get(collectivite.id) ?? []).map(
              ({ demarche }) => demarche
            ),
            demarchesParId,
            epciCouvertesParDemarche,
            labelsParCollectivite.get(collectivite.id) ?? [],
            avancementParCollectivite.get(collectivite.id) ?? null
          );
          return ligne ? [ligne] : [];
        })
      );
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture de la vue nationale des PCAET: ${getErrorMessage(
          error
        )}`
      );
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }

  private toLigne(
    collectivite: VueNationaleCollectiviteRow & { code: string },
    propres: VueNationaleDemarcheRow[],
    couvrantes: VueNationaleDemarcheRow[],
    demarchesParId: Map<number, VueNationaleDemarcheRow>,
    epciCouvertesParDemarche: Map<number, VueNationaleEpciCouverte[]>,
    labels: VueNationaleLabel[],
    avancement: PcaetAvancementPublic | null
  ): VueNationalePcaetLigne | null {
    const estSupra = estNatureSupraPcaet(collectivite.natureInsee);
    const applicable = getPcaetApplicable({
      propres: propres.map(toCandidat),
      couvrants: estSupra ? [] : couvrantes.map(toCandidat),
    });
    if (estSupra && !applicable) return null;

    const derniereDemarchePropre = [...propres].sort(comparePcaetPlusRecent)[0];
    const affichage = getAffichagePublicPcaet({
      demarches: propres,
      applicable,
      avancement: estSupra ? null : avancement,
    });
    const affiche = affichage.applicable;
    const porteur = affiche?.couvrant
      ? demarchesParId.get(affiche.id)
      : undefined;

    return {
      code: collectivite.code,
      nom: collectivite.nom,
      nature: collectivite.natureInsee,
      region: collectivite.region,
      departement: collectivite.departement,
      population: collectivite.population,
      statut: affichage.statut,
      etapeDemarche: affichage.etapeDemarche,
      obligation: getObligationPublique({
        obligationDemarche: derniereDemarchePropre?.obligation ?? null,
        natureInsee: collectivite.natureInsee,
        population: collectivite.population,
      }),
      dateAdoption: affichage.dateAdoption,
      dateTransmission: affichage.dateTransmission,
      porteur: porteur
        ? {
            code: porteur.porteurCode,
            nom: porteur.porteurNom,
            nature: porteur.porteurNature,
          }
        : null,
      epciCouvertes:
        estSupra && applicable
          ? epciCouvertesParDemarche.get(applicable.id) ?? []
          : null,
      pcaetId: affiche?.id ?? null,
      precedent: affichage.precedent,
      labels,
    };
  }
}
