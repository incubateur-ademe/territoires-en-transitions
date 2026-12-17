import { Injectable } from '@nestjs/common';
import { personneTagTable } from '@tet/backend/collectivites/tags/personnes/personne-tag.table';
import { serviceTagTable } from '@tet/backend/collectivites/tags/service-tag.table';
import { thematiqueTable } from '@tet/backend/shared/thematiques/thematique.table';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { Result, success } from '@tet/backend/utils/result.type';
import { unaccent } from '@tet/backend/utils/unaccent.utils';
import { format } from 'date-fns';
import {
  computeAvancementObjectif,
  EN_COURS_SANS_AVANCEMENT_LABEL,
  getHorizonParDefaut,
  IndicateurObjectif,
  NON_MODIFIEE_DEPUIS_PLUS_D_UN_AN_LABEL,
  pickDepart,
  pickDernier,
  pickObjectifAHorizon,
  Plan,
  SANS_PILOTE_LABEL,
  SANS_PRIORITE_LABEL,
  SANS_REFERENT_LABEL,
  SANS_STATUT_LABEL,
  SECTEUR_REGLEMENTAIRE_LABELS,
} from '@tet/domain/plans';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { GetPlanError } from '../../get-plan/get-plan.errors';
import { GetPlanService } from '../../get-plan/get-plan.service';
import { GetAvancementParAxeService } from '../get-avancement-par-axe/get-avancement-par-axe.service';
import { GetEvolutionStatutsInput } from '../get-evolution-statuts/get-evolution-statuts.input';
import { GetEvolutionStatutsService } from '../get-evolution-statuts/get-evolution-statuts.service';
import { GetIndicateursObjectifsService } from '../get-indicateurs-objectifs/get-indicateurs-objectifs.service';
import { GetVueEnsembleService } from '../get-vue-ensemble/get-vue-ensemble.service';
import { SuiviPlanBlocInput, SuiviPlanFilters } from '../suivi-plan.input';
import { ExportIndicateursObjectifsInput } from './export-indicateurs-objectifs.input';
import {
  buildAvancementParAxeXlsx,
  buildEvolutionStatutsXlsx,
  buildIndicateursObjectifsXlsx,
  buildVueEnsembleXlsx,
  LigneIndicateurObjectifExport,
  SuiviPlanExportEntete,
} from './export-suivi-plan.xlsx';

export type SuiviPlanExport = { buffer: Buffer; filename: string };

@Injectable()
export class ExportSuiviPlanService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly getPlanService: GetPlanService,
    private readonly getVueEnsembleService: GetVueEnsembleService,
    private readonly getAvancementParAxeService: GetAvancementParAxeService,
    private readonly getEvolutionStatutsService: GetEvolutionStatutsService,
    private readonly getIndicateursObjectifsService: GetIndicateursObjectifsService
  ) {}

  async exportVueEnsemble(
    input: SuiviPlanBlocInput,
    context: ServiceSecondArg
  ): Promise<Result<SuiviPlanExport, GetPlanError>> {
    const result = await this.getVueEnsembleService.getVueEnsemble(
      input,
      context
    );
    if (!result.success) {
      return result;
    }
    return this.export(input, "Vue d'ensemble", context, (entete) =>
      buildVueEnsembleXlsx(entete, result.data)
    );
  }

  async exportAvancementParAxe(
    input: SuiviPlanBlocInput,
    context: ServiceSecondArg
  ): Promise<Result<SuiviPlanExport, GetPlanError>> {
    const result = await this.getAvancementParAxeService.getAvancementParAxe(
      input,
      context
    );
    if (!result.success) {
      return result;
    }
    return this.export(input, 'Progression par axe', context, (entete) =>
      buildAvancementParAxeXlsx(entete, result.data)
    );
  }

  async exportEvolutionStatuts(
    input: GetEvolutionStatutsInput,
    context: ServiceSecondArg
  ): Promise<Result<SuiviPlanExport, GetPlanError>> {
    const result = await this.getEvolutionStatutsService.getEvolutionStatuts(
      input,
      context
    );
    if (!result.success) {
      return result;
    }
    return this.export(input, 'Évolution des statuts', context, (entete) =>
      buildEvolutionStatutsXlsx(
        entete,
        result.data,
        input.inclureActionsContinues
      )
    );
  }

  async exportIndicateursObjectifs(
    input: ExportIndicateursObjectifsInput,
    context: ServiceSecondArg
  ): Promise<Result<SuiviPlanExport, GetPlanError>> {
    const result =
      await this.getIndicateursObjectifsService.getIndicateursObjectifs(
        input,
        context
      );
    if (!result.success) {
      return result;
    }
    const anneeCourante = new Date().getFullYear();
    const horizon = input.horizon ?? getHorizonParDefaut(anneeCourante);
    // le bloc n'affiche que « Afficher » : les fiches et la recherche ne s'appliquent pas
    const indicateurs = result.data.filter(
      ({ sources }) =>
        input.source === 'tous' ||
        sources.includes(
          input.source === 'reglementaires' ? 'reglementaire' : 'plan'
        )
    );
    const lignes = indicateurs.map((indicateur) =>
      toLigneIndicateurObjectif(indicateur, horizon, anneeCourante)
    );

    return this.export(input, 'Indicateurs et objectifs', context, (entete) =>
      buildIndicateursObjectifsXlsx(
        {
          ...entete,
          filtres: [
            ...entete.filtres,
            ...(input.source === 'tous'
              ? []
              : [
                  [
                    'Afficher',
                    input.source === 'reglementaires'
                      ? 'Réglementaires'
                      : "Liés au plan d'action",
                  ] as [string, string],
                ]),
            ['Horizon', String(horizon)],
          ],
        },
        lignes
      )
    );
  }

  private async export(
    { planId, thematiqueIds, axeIds, filters = {} }: SuiviPlanBlocInput,
    titre: string,
    context: ServiceSecondArg,
    build: (entete: SuiviPlanExportEntete) => Promise<ArrayBuffer>
  ): Promise<Result<SuiviPlanExport, GetPlanError>> {
    const planResult = await this.getPlanService.getPlan({ planId }, context);
    if (!planResult.success) {
      return planResult;
    }
    const planNom = planResult.data.nom || 'Sans titre';

    const thematiques = thematiqueIds?.length
      ? await this.databaseService.db
          .select({ nom: thematiqueTable.nom })
          .from(thematiqueTable)
          .where(inArray(thematiqueTable.id, thematiqueIds))
          .orderBy(asc(thematiqueTable.nom))
      : [];

    const now = new Date();
    const buffer = await build({
      titre,
      planNom,
      thematiques: thematiques.map(({ nom }) => nom),
      filtres: [
        ...this.getAxesFiltre(planResult.data, axeIds),
        ...(await this.getFiltres(filters, planResult.data.collectiviteId)),
      ],
      exporteLe: format(now, 'dd/MM/yyyy'),
    });

    return success({
      buffer: Buffer.from(buffer),
      filename: unaccent(
        `Suivi_${planNom}_${titre}_${format(now, 'yyyy-MM-dd')}.xlsx`
      ),
    });
  }

  private getAxesFiltre(plan: Plan, axeIds: number[] = []): [string, string][] {
    const noms = plan.axes
      .filter((axe) => axeIds.includes(axe.id))
      .map((axe) => axe.nom || 'Sans titre');
    return noms.length ? [['Axe', noms.join(', ')]] : [];
  }

  private async getFiltres(
    filters: SuiviPlanFilters,
    collectiviteId: number
  ): Promise<[string, string][]> {
    const listPersonnes = async (
      personneIds: number[] = [],
      utilisateurIds: string[] = []
    ) => [
      ...(personneIds.length
        ? await this.databaseService.db
            .select({ nom: personneTagTable.nom })
            .from(personneTagTable)
            .where(
              and(
                inArray(personneTagTable.id, personneIds),
                eq(personneTagTable.collectiviteId, collectiviteId)
              )
            )
        : []
      ).map(({ nom }) => nom),
      ...(utilisateurIds.length
        ? await this.databaseService.db
            .select({ prenom: dcpTable.prenom, nom: dcpTable.nom })
            .from(dcpTable)
            .innerJoin(
              utilisateurCollectiviteAccessTable,
              eq(utilisateurCollectiviteAccessTable.userId, dcpTable.id)
            )
            .where(
              and(
                inArray(dcpTable.id, utilisateurIds),
                eq(
                  utilisateurCollectiviteAccessTable.collectiviteId,
                  collectiviteId
                )
              )
            )
        : []
      ).map(({ prenom, nom }) => `${prenom} ${nom}`),
    ];

    const servicesPilotes = filters.servicePiloteIds?.length
      ? (
          await this.databaseService.db
            .select({ nom: serviceTagTable.nom })
            .from(serviceTagTable)
            .where(
              and(
                inArray(serviceTagTable.id, filters.servicePiloteIds),
                eq(serviceTagTable.collectiviteId, collectiviteId)
              )
            )
        ).map(({ nom }) => nom)
      : [];

    const filtres: [string, string[]][] = [
      [
        'Personne pilote',
        [
          ...(await listPersonnes(
            filters.personnePiloteIds,
            filters.utilisateurPiloteIds
          )),
          ...(filters.noPilote ? [SANS_PILOTE_LABEL] : []),
        ],
      ],
      ['Direction ou service pilote', servicesPilotes],
      [
        'Secteur réglementaire',
        (filters.secteursReglementaires ?? []).map(
          (secteur) => SECTEUR_REGLEMENTAIRE_LABELS[secteur]
        ),
      ],
      [
        'Statut',
        [
          ...(filters.statuts ?? []),
          ...(filters.noStatut ? [SANS_STATUT_LABEL] : []),
        ],
      ],
      [
        'Élu·e référent·e',
        [
          ...(await listPersonnes(
            filters.personneReferenteIds,
            filters.utilisateurReferentIds
          )),
          ...(filters.noReferent ? [SANS_REFERENT_LABEL] : []),
        ],
      ],
      [
        'Priorité',
        [
          ...(filters.priorites ?? []),
          ...(filters.noPriorite ? [SANS_PRIORITE_LABEL] : []),
        ],
      ],
      [
        'Suivi',
        [
          ...(filters.enCoursSansAvancement
            ? [EN_COURS_SANS_AVANCEMENT_LABEL]
            : []),
          ...(filters.notModifiedForOverAYear
            ? [NON_MODIFIEE_DEPUIS_PLUS_D_UN_AN_LABEL]
            : []),
        ],
      ],
    ];

    return filtres
      .filter(([, valeurs]) => valeurs.length > 0)
      .map(([libelle, valeurs]) => [libelle, valeurs.join(', ')]);
  }
}

const SOURCE_LIBELLE: Record<IndicateurObjectif['sources'][number], string> = {
  reglementaire: 'Réglementaire',
  plan: "Lié au plan d'action",
};

const toLigneIndicateurObjectif = (
  indicateur: IndicateurObjectif,
  horizon: number,
  anneeCourante: number
): LigneIndicateurObjectifExport => {
  // mêmes règles que la carte de l'écran
  const points = indicateur.resultats?.points ?? [];
  const depart = pickDepart(points, indicateur.departDepot);
  const dernier = pickDernier(points);
  const objectif = pickObjectifAHorizon(indicateur.objectifs, horizon);
  const avancement = computeAvancementObjectif({
    depart,
    dernier,
    cible: objectif,
    anneeCourante,
  });
  return {
    titre: indicateur.titre,
    unite: indicateur.unite,
    precision: indicateur.precision,
    sources: indicateur.sources.map((source) => SOURCE_LIBELLE[source]),
    depart,
    dernier,
    objectif,
    chemin: avancement?.chemin ?? null,
  };
};
