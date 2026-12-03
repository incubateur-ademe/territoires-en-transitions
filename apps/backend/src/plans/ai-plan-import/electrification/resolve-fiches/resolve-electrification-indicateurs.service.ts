import { electrificationImportLabels } from '@tet/backend/plans/plans/electrification/config/electrification-import.config';
import { Injectable, Logger } from '@nestjs/common';
import { ListIndicateursService } from '@tet/backend/indicateurs/indicateurs/list-indicateurs/list-indicateurs.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  indicateurPeriodiciteSchema,
  IndicateurPeriodicite,
} from '@tet/domain/indicateurs';
import { ElectrificationConfig, StatutEnum } from '@tet/domain/plans';
import { ElectrificationIssue } from '../electrification-issue';
import { importReferenceErrors } from '../../resolve-import-reference/import-reference.errors';
import { ElectrificationImportLocations as Locations } from '../electrification-import-locations';
import { ImportReferenceRules } from '../../resolve-import-reference/import-reference.rules';
import { ResolveImportReferenceService } from '../../resolve-import-reference/resolve-import-reference.service';
import { ElectrificationFichesErrors as Errors } from './electrification-fiches.errors';
import { ResolveElectrificationIndicateursRules } from './resolve-electrification-indicateurs.rules';
import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import {
  ElectrificationIndicateurInput,
  PreparedElectrificationIndicateur,
} from './electrification-fiches.schema';

@Injectable()
export class ResolveElectrificationIndicateursService {
  private static readonly REFERENCE_FIELD_LABEL =
    electrificationIndicateursDocument.fields.reference.label;
  private readonly logger = new Logger(
    ResolveElectrificationIndicateursService.name
  );

  constructor(
    private readonly indicateurs: ListIndicateursService,
    private readonly references: ResolveImportReferenceService
  ) {}

  private static readonly RESULT_PERIOD_FIELD_LABEL =
    electrificationIndicateursDocument.fields.resultat.label;
  private static readonly TARGET_PERIOD_FIELD_LABEL =
    electrificationIndicateursDocument.fields.objectif.label;

  /** Appelé après validation de la structure, des sources et des droits d'import. */
  async resolveAll(
    inputs: ElectrificationIndicateurInput[],
    catalogue: ElectrificationConfig,
    collectiviteId: number,
    context: ServiceSecondArg
  ): Promise<
    Result<
      {
        indicateurs: PreparedElectrificationIndicateur[];
        issues: ElectrificationIssue[];
      },
      ElectrificationIssue[]
    >
  > {
    const indicateurs: PreparedElectrificationIndicateur[] = [];
    const issues: ElectrificationIssue[] = [];
    const linkedIds = new Set<number>();
    // Une URL prime même si un code ou un complément désigne le même objet.
    const ordered = [
      ...inputs.filter((input) =>
        ImportReferenceRules.isUrlReference(input.reference)
      ),
      ...inputs.filter(
        (input) => !ImportReferenceRules.isUrlReference(input.reference)
      ),
    ];
    for (const input of ordered) {
      const result = await this.resolve(
        input,
        catalogue,
        collectiviteId,
        linkedIds,
        context
      );
      if (!result.success) {
        issues.push(...result.error);
        continue;
      }
      issues.push(...result.data.issues);
      const indicateur = result.data.indicateur;
      if (indicateur.mode === 'link') {
        if (linkedIds.has(indicateur.indicateurId)) continue;
        linkedIds.add(indicateur.indicateurId);
      } else if (
        indicateur.mode === 'catalogue' &&
        indicateurs.some(
          (existing) =>
            existing.mode === 'catalogue' &&
            existing.indicateurId === indicateur.indicateurId
        )
      ) {
        issues.push(
          Errors.issue('DUPLICATE_FICHE_REFERENCE', input.source.location)
        );
        continue;
      }
      indicateurs.push(indicateur);
    }
    if (
      issues.some(({ kind }) => kind !== 'warning' && kind !== 'preserved-data')
    )
      return failure(issues);
    return success({ indicateurs, issues });
  }

  private async resolve(
    input: ElectrificationIndicateurInput,
    catalogue: ElectrificationConfig,
    collectiviteId: number,
    linkedIds: ReadonlySet<number>,
    context: ServiceSecondArg
  ): Promise<
    Result<
      {
        indicateur: PreparedElectrificationIndicateur;
        issues: ElectrificationIssue[];
      },
      ElectrificationIssue[]
    >
  > {
    const issue = (code: Parameters<typeof Errors.issue>[0], field?: string) =>
      Errors.issue(code, Locations.field(input.source.location, field));
    if (
      input.reference &&
      ImportReferenceRules.isUrlReference(input.reference)
    ) {
      const result = await this.references.resolveIndicateur(
        input.reference,
        collectiviteId,
        context
      );
      if (!result.success)
        return failure(
          result.error.map((error) => ({
            ...error,
            location: Locations.field(
              input.source.location,
              ResolveElectrificationIndicateursService.REFERENCE_FIELD_LABEL
            ),
          }))
        );
      return success({
        indicateur: {
          mode: 'link',
          indicateurId: result.data.indicateurId,
          source: input.source,
        },
        issues: [issue('EXISTING_INDICATEUR_PRESERVED')],
      });
    }
    const mappings = catalogue.fiches.indicateurs;
    const mapping = mappings.find((item) => item.code === input.reference);
    if (input.reference && mapping?.validation === 'pending')
      return failure([issue('FICHES_CONFIG_UNAVAILABLE')]);
    if (input.reference && !mapping)
      return failure([issue('UNKNOWN_INDICATEUR_REFERENCE')]);
    if (mapping && mapping.type !== input.type)
      return failure([issue('INVALID_INDICATEUR_TYPE')]);

    if (input.type === 'booleen') {
      const titre =
        input.titre ?? (mapping?.type === 'booleen' ? mapping.titre : null);
      if (!titre) return failure([issue('MISSING_FICHE_TITLE')]);
      if (input.resultat !== null && input.anneeResultat === null)
        return failure([
          issue(
            'MISSING_INDICATEUR_YEAR',
            ResolveElectrificationIndicateursService.RESULT_PERIOD_FIELD_LABEL
          ),
        ]);
      if (input.objectif !== null && input.anneeObjectif === null)
        return failure([
          issue(
            'MISSING_INDICATEUR_YEAR',
            ResolveElectrificationIndicateursService.TARGET_PERIOD_FIELD_LABEL
          ),
        ]);
      if (
        input.objectifComplementaire?.valeur != null &&
        input.objectifComplementaire.annee === null
      )
        return failure([
          issue(
            'MISSING_INDICATEUR_YEAR',
            electrificationIndicateursDocument.fields.objectifComplementaire
              .label
          ),
        ]);
      if (
        input.objectifComplementaire?.annee === input.anneeObjectif &&
        input.objectif !== null &&
        input.objectifComplementaire.valeur !== null &&
        input.objectifComplementaire.valeur !== input.objectif
      )
        return failure([issue('CONFLICTING_INDICATEUR_OBJECTIVES')]);
      const targetYear =
        input.objectif === null && input.objectifComplementaire?.valeur != null
          ? input.objectifComplementaire.annee
          : input.anneeObjectif;
      return success({
        indicateur: {
          mode: 'sous-action',
          source: input.source,
          code: input.reference,
          titre,
          statut:
            input.resultat === true ? StatutEnum.REALISE : StatutEnum.A_VENIR,
          dateFin:
            targetYear === null
              ? null
              : `${String(targetYear).padStart(4, '0')}-12-31`,
          observation: {
            resultat: input.resultat,
            anneeResultat: input.anneeResultat,
            objectif: input.objectif,
            anneeObjectif: input.anneeObjectif,
            ...(input.objectifComplementaire
              ? { objectifComplementaire: input.objectifComplementaire }
              : {}),
          },
        },
        issues: input.resultat === null ? [issue('EMPTY_BOOLEAN_RESULT')] : [],
      });
    }

    let indicateurId: number | null = null;
    let titre = input.titre;
    let unite = input.unite;
    let periodicite: IndicateurPeriodicite = 'annuelle';
    if (mapping?.type === 'quantitatif') {
      if (
        mapping.identifiantReferentiel === null ||
        mapping.unite === null ||
        mapping.periodicite === null
      )
        return failure([issue('FICHES_CONFIG_UNAVAILABLE')]);
      const listResult = await this.indicateurs.listIndicateurs(
        {
          collectiviteId,
          filters: {
            identifiantsReferentiel: [mapping.identifiantReferentiel],
          },
          queryOptions: { page: 1, limit: 2 },
        },
        context.user
      );
      if (!listResult.success) {
        if (listResult.error === 'UNAUTHORIZED') {
          return failure([
            {
              code: 'IMPORT_REFERENCE_UNAUTHORIZED',
              ...importReferenceErrors.IMPORT_REFERENCE_UNAUTHORIZED,
              location: input.source.location,
            },
          ]);
        }
        this.logger.error(
          'Impossible de résoudre un indicateur du catalogue',
          listResult.cause
        );
        return failure([issue('FICHE_RESOLUTION_FAILED')]);
      }
      const { data } = listResult.data;
      const definition = data[0];
      if (
        data.length !== 1 ||
        definition.unite !== mapping.unite ||
        definition.periodicite !== mapping.periodicite
      )
        return failure([issue('MISSING_FICHE_INDICATEUR')]);
      indicateurId = definition.id;
      titre = definition.titre;
      unite = mapping.unite;
      periodicite = mapping.periodicite;
      if (linkedIds.has(indicateurId)) {
        return success({
          indicateur: { mode: 'link', indicateurId, source: input.source },
          issues: [issue('EXISTING_INDICATEUR_PRESERVED')],
        });
      }
    }
    if (titre === null) return failure([issue('MISSING_FICHE_TITLE')]);
    if (unite === null) return failure([issue('MISSING_INDICATEUR_UNIT')]);
    if (input.unite !== null && input.unite !== unite)
      return failure([issue('INVALID_INDICATEUR_UNIT')]);
    const suppliedPeriodicity = indicateurPeriodiciteSchema.safeParse(
      input.periodicite
    );
    const ignoreValues =
      mapping?.type === 'quantitatif' &&
      suppliedPeriodicity.success &&
      suppliedPeriodicity.data !== periodicite;
    if (
      input.periodicite !== null &&
      input.periodicite !== periodicite &&
      !ignoreValues
    )
      return failure([
        Errors.incompatiblePeriodicity(
          periodicite,
          input.periodicite,
          Locations.field(
            input.source.location,
            electrificationImportLabels.fields.periodicite
          )
        ),
      ]);
    const valeurs = ResolveElectrificationIndicateursRules.resolveValeurs(
      input,
      ignoreValues ? suppliedPeriodicity.data : periodicite
    );
    if (!valeurs.success) return valeurs;
    return success({
      indicateur: {
        mode: mapping ? 'catalogue' : 'create',
        code: input.reference,
        source: input.source,
        indicateurId,
        titre,
        unite,
        periodicite,
        valeurs: ignoreValues ? [] : valeurs.data,
      },
      issues:
        ignoreValues && valeurs.data.length
          ? [
              Errors.ignoredIncompatibleValues(
                periodicite,
                suppliedPeriodicity.data,
                input.source.location
              ),
            ]
          : [],
    });
  }
}
