import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationIssue } from '../electrification-issue';
import { ElectrificationDocumentValues as Values } from './electrification-document-values.rules';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import {
  ElectrificationDocumentSource as Source,
  ElectrificationExtractionResponse,
} from './electrification-extraction.schema';
import { ElectrificationIndicateurCells } from './electrification-indicateur-cells.types';
import { ElectrificationValueInterpretationRules as Interpretation } from './electrification-value-interpretation.rules';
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
type Observation = {
  value: number | boolean | null;
  year: number | null;
  unit: string | null;
};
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
  ): Result<Observations, ElectrificationIssue[]> {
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
  ): Result<Observation, ElectrificationIssue[]> {
    const request: ElectrificationValueRequest = {
      kind: 'observation',
      valueType: declaredBoolean ? 'booleen' : 'quantitatif',
      source,
      label,
      unit,
      year: defaultYear,
      keys: ['valeur'],
    };
    if (Interpretation.isAbsent(source, context))
      return success({ value: null, year: defaultYear, unit: null });
    const text = source.text.trim();
    const date = text.match(/\s*\((\d{4})\)\s*$/);
    const value = date ? text.slice(0, date.index).trim() : text;
    const boolean = Values.boolean(value);
    if (boolean !== null) {
      const year = date ? Number(date[1]) : defaultYear;
      if (year === 0 || (date && defaultYear !== null && year !== defaultYear))
        return failure([
          Errors.valueIssue('INVALID_ELECTRIFICATION_INDICATEUR', source),
        ]);
      return year === null
        ? failure([Errors.valueIssue('MISSING_INDICATEUR_YEAR', source)])
        : success({ value: boolean, year, unit: null });
    }
    if (declaredBoolean && Interpretation.numbers(text).length > 0)
      return failure([
        Errors.valueIssue('INVALID_ELECTRIFICATION_BOOLEAN', source),
      ]);
    const values = Interpretation.read(request, context);
    if (!values || values.length !== 1)
      return failure([
        Errors.valueIssue('INVALID_ELECTRIFICATION_INDICATEUR', source),
      ]);
    if (declaredBoolean)
      return failure([
        Errors.valueIssue('INVALID_ELECTRIFICATION_BOOLEAN', source),
      ]);
    const parsed = values[0];
    const year = parsed.year ?? defaultYear;
    return year === null
      ? failure([Errors.valueIssue('MISSING_INDICATEUR_YEAR', source)])
      : success({ value: parsed.value, year, unit: parsed.unit });
  }

  private static assemble(
    {
      resultat,
      objectif,
      supplement,
    }: {
      resultat: Observation;
      objectif: Observation;
      supplement: Observation | null;
    },
    declaredBoolean: boolean,
    resultSource: Source
  ): Result<Observations, ElectrificationIssue[]> {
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
