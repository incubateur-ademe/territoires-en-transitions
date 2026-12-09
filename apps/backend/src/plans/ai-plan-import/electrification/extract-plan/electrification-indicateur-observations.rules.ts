import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  DocumentObservation,
  DocumentObservations,
} from '../../pipeline/document/document-observations.rules';
import { ImportIssue } from '../../models/import-issue';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import {
  ElectrificationDocumentSource as Source,
  ElectrificationExtractionResponse,
} from './electrification-extraction.schema';
import { ElectrificationIndicateurCells } from './electrification-indicateur-cells.types';
import { DocumentValueInterpretationRules as Interpretation } from '../../pipeline/document/document-value-interpretation.rules';
import {
  ElectrificationValueContext,
  ElectrificationValueRequest,
} from './electrification-value-interpretation.schema';

type Indicateur =
  ElectrificationExtractionResponse['fiches'][number]['indicateurs'][number];
type IdentityFields = 'source' | 'reference' | 'titre';
type Observations =
  | Omit<Extract<Indicateur, { type: 'booleen' }>, IdentityFields>
  | (Omit<
      Extract<Indicateur, { type: 'quantitatif' }>,
      IdentityFields | 'unite' | 'periodicite'
    > & { units: (string | null)[] });
type ReadOptions = {
  label: string;
  unit: string | null;
  declaredBoolean: boolean;
};

/** Lit les observations datées et vérifie leur nature commune, sans convertir les valeurs. */
export class ElectrificationIndicateurObservationsRules {
  static read(
    cells: ElectrificationIndicateurCells,
    options: ReadOptions,
    context?: ElectrificationValueContext
  ): Result<Observations, ImportIssue[]> {
    const resultat = this.readCell(cells.resultat, null, options, context);
    const objectif = this.readCell(
      cells.objectif,
      electrificationIndicateursDocument.fields.objectif.annee,
      options,
      context
    );
    const supplement =
      cells.objectifComplementaire &&
      !Interpretation.isAbsent(cells.objectifComplementaire, context)
        ? this.readCell(cells.objectifComplementaire, null, options, context)
        : success(null);
    // Conserver toutes les erreurs documentaires, dans l'ordre des cellules.
    if (!resultat.success || !objectif.success || !supplement.success)
      return failure([
        ...(!resultat.success ? resultat.error : []),
        ...(!objectif.success ? objectif.error : []),
        ...(!supplement.success ? supplement.error : []),
      ]);
    return this.assemble(
      {
        resultat: resultat.data,
        objectif: objectif.data,
        supplement: supplement.data,
      },
      options.declaredBoolean,
      cells.resultat
    );
  }

  private static readCell(
    source: Source,
    defaultYear: number | null,
    { label, unit, declaredBoolean }: ReadOptions,
    context?: ElectrificationValueContext
  ): Result<DocumentObservation, ImportIssue[]> {
    const request: ElectrificationValueRequest = {
      kind: 'observation',
      valueType: declaredBoolean ? 'booleen' : 'quantitatif',
      source,
      label,
      unit,
      year: defaultYear,
      keys: ['valeur'],
    };
    const result = DocumentObservations.read(request, context);
    if (result.success) return result;
    const codes = {
      'invalid-value': 'INVALID_ELECTRIFICATION_INDICATEUR',
      'invalid-boolean': 'INVALID_ELECTRIFICATION_BOOLEAN',
      'missing-year': 'MISSING_INDICATEUR_YEAR',
    } as const;
    return failure([Errors.valueIssue(codes[result.error], source)]);
  }

  private static assemble(
    {
      resultat,
      objectif,
      supplement,
    }: {
      resultat: DocumentObservation;
      objectif: DocumentObservation;
      supplement: DocumentObservation | null;
    },
    declaredBoolean: boolean,
    resultSource: Source
  ): Result<Observations, ImportIssue[]> {
    const resultValue = resultat.value;
    const targetValue = objectif.value;
    const otherTargetValue = supplement?.value ?? null;
    const units = [resultat.unit, objectif.unit, supplement?.unit ?? null];
    if (
      declaredBoolean ||
      typeof resultValue === 'boolean' ||
      typeof targetValue === 'boolean' ||
      typeof otherTargetValue === 'boolean'
    ) {
      if (
        typeof resultValue === 'number' ||
        typeof targetValue === 'number' ||
        typeof otherTargetValue === 'number' ||
        units.some(Boolean)
      )
        return failure([
          Errors.valueIssue('INVALID_ELECTRIFICATION_BOOLEAN', resultSource),
        ]);
      return success({
        type: 'booleen',
        resultat: resultValue,
        anneeResultat: resultat.year,
        objectif: targetValue,
        anneeObjectif: objectif.year,
        ...(supplement
          ? {
              objectifComplementaire: {
                valeur: otherTargetValue,
                annee: supplement.year,
              },
            }
          : {}),
      });
    }
    return success({
      type: 'quantitatif',
      units,
      resultat: {
        valeur: resultValue,
        periode: resultat.year?.toString() ?? null,
      },
      objectif: {
        valeur: targetValue,
        periode: objectif.year?.toString() ?? null,
      },
      ...(supplement
        ? {
            objectifComplementaire: {
              valeur: otherTargetValue,
              periode: supplement.year?.toString() ?? null,
            },
          }
        : {}),
    });
  }
}
