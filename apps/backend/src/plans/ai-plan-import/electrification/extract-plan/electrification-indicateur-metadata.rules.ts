import { DocumentLabels } from '../../pipeline/document/document-labels.rules';
import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationIssue } from '../electrification-issue';
import { ElectrificationDocumentValues as Values } from './electrification-document-values.rules';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';

/** Lit les déclarations de type et d'unité avant toute interprétation du titre. */
export class ElectrificationIndicateurMetadataRules {
  static readTitle(
    source: Source,
    title: string | null
  ): Result<
    { declaredBoolean: boolean; unit: string | null },
    ElectrificationIssue[]
  > {
    const annotations = [...(title ?? '').matchAll(/\(([^()]*)\)/g)].map(
      (match) => match[1].trim()
    );
    const declaredBoolean = annotations.some((annotation) => {
      const alternatives = annotation
        .split('/')
        .map((value) => Values.boolean(value));
      return (
        alternatives.length === 2 &&
        alternatives.includes(true) &&
        alternatives.includes(false)
      );
    });
    const units = annotations.map((annotation) => {
      const separator = annotation.indexOf(':');
      if (separator < 0) return null;
      const label = annotation.slice(0, separator);
      const unitLabel =
        electrificationIndicateursDocument.fields.titre.unitLabel;
      if (
        DocumentLabels.normalize(label) !== DocumentLabels.normalize(unitLabel)
      )
        return null;
      return annotation.slice(separator + 1).trim() || null;
    });
    const unit = this.checkUnits(source, units);
    if (!unit.success) return unit;
    if (declaredBoolean && unit.data !== null)
      return failure([
        Errors.valueIssue('INVALID_ELECTRIFICATION_BOOLEAN', source),
      ]);
    return success({ declaredBoolean, unit: unit.data });
  }

  static resolveUnit(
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
    const unit = this.checkUnits(source, [
      expectedUnit,
      titleUnit,
      ...observationUnits,
    ]);
    if (!unit.success) return unit;
    // L'unité du catalogue n'est pas recopiée dans les données documentaires.
    if (unit.data !== null || !canInferFromTitle)
      return success(
        titleUnit ?? observationUnits.find((unit) => unit !== null) ?? null
      );
    return this.inferFromTitle(source, context);
  }

  private static checkUnits(
    source: Source,
    units: readonly (string | null)[]
  ): Result<string | null, ElectrificationIssue[]> {
    const distinctUnits = [...new Set(units.filter((unit) => unit !== null))];
    if (distinctUnits.length > 1)
      return failure([
        Errors.valueIssue('CONFLICTING_INDICATEUR_UNITS', {
          text: distinctUnits.join(' / '),
          location: source.location,
        }),
      ]);
    return success(distinctUnits[0] ?? null);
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
