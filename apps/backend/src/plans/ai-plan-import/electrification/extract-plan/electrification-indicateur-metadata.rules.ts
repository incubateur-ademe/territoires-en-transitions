import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { DocumentFieldInterpretationRules } from '../../pipeline/document/document-field-interpretation.rules';
import { DocumentIndicateurMetadata } from '../../pipeline/document/document-indicateur-metadata.rules';
import { ImportIssue } from '../../models/import-issue';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';

/** Lit les déclarations de type et d'unité avant toute interprétation du titre. */
export class ElectrificationIndicateurMetadataRules {
  static readTitle(
    source: Source,
    title: string | null
  ): Result<{ declaredBoolean: boolean; unit: string | null }, ImportIssue[]> {
    const { declaredBoolean, units } = DocumentIndicateurMetadata.readTitle(
      title,
      electrificationIndicateursDocument.fields.titre.unitLabel
    );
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
  ): Result<string | null, ImportIssue[]> {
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
  ): Result<string | null, ImportIssue[]> {
    const unit = DocumentIndicateurMetadata.resolveUnit(units);
    if (!unit.success)
      return failure([
        Errors.valueIssue('CONFLICTING_INDICATEUR_UNITS', {
          text: unit.error.join(' / '),
          location: source.location,
        }),
      ]);
    return unit;
  }

  private static inferFromTitle(
    source: Source,
    context?: ElectrificationValueContext
  ): Result<string | null, ImportIssue[]> {
    const interpretation = DocumentFieldInterpretationRules.readUnit(
      { kind: 'unit', source },
      context
    );
    if (!interpretation) return success(null);
    if (interpretation.value === null && context?.review) return success(null);
    if (interpretation.value === null)
      return failure([Errors.valueIssue('MISSING_INDICATEUR_UNIT', source)]);
    context?.onWarning?.(Errors.interpretedUnit(source, interpretation.value));
    return success(interpretation.value);
  }
}
