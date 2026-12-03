import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationIssue } from '../electrification-issue';
import { ElectrificationDocumentValues as Values } from './electrification-document-values.rules';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';

/** Vérifie les unités déclarées avant de demander une interprétation du titre. */
export class ElectrificationIndicateurUnitsRules {
  static readTitle(title: string | null): string | null {
    if (title === null) return null;
    const explicit = title
      .match(/\(unit[eé]\s*:\s*([^()]+)\)\s*$/i)?.[1]
      ?.trim();
    if (explicit) return explicit;
    const symbol = title.match(/\(([^()]+)\)\s*$/)?.[1]?.trim();
    return symbol && Values.isUnit(symbol) ? symbol : null;
  }

  static resolve(
    {
      source,
      titleUnit,
      expectedUnit,
      observationUnits,
      canInferFromTitle,
    }: {
      source: Source;
      titleUnit: string | null;
      expectedUnit: string | null;
      observationUnits: readonly (string | null)[];
      canInferFromTitle: boolean;
    },
    context?: ElectrificationValueContext
  ): Result<string | null, ElectrificationIssue[]> {
    const declaredUnits = [titleUnit, ...observationUnits].filter(
      (unit): unit is string => unit !== null
    );
    const distinctUnits = [
      ...new Set(
        [expectedUnit, ...declaredUnits].filter(
          (unit): unit is string => unit !== null
        )
      ),
    ];
    if (distinctUnits.length > 1)
      return failure([
        Errors.valueIssue('CONFLICTING_INDICATEUR_UNITS', {
          text: distinctUnits.filter(Boolean).join(' / '),
          location: source.location,
        }),
      ]);
    const unit = declaredUnits[0] ?? null;
    // L'unité du catalogue n'est pas recopiée dans les données documentaires.
    if (unit || expectedUnit || !canInferFromTitle) return success(unit);
    return this.inferFromTitle(source, context);
  }

  private static inferFromTitle(
    source: Source,
    context?: ElectrificationValueContext
  ): Result<string | null, ElectrificationIssue[]> {
    const interpretation = context?.fieldInterpretations?.find(
      (item) =>
        item.kind === 'unit' &&
        item.sourceId === source.id &&
        item.text === source.text
    );
    if (!interpretation) {
      context?.onUnparsedField?.({ kind: 'unit', source });
      return success(null);
    }
    if (interpretation.value === null)
      return failure([Errors.valueIssue('MISSING_INDICATEUR_UNIT', source)]);
    context?.onWarning?.(Errors.interpretedUnit(source, interpretation.value));
    return success(interpretation.value);
  }
}
