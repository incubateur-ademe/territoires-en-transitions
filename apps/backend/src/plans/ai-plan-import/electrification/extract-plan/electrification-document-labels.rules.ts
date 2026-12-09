import { DocumentFieldInterpretationRules } from '../../pipeline/document/document-field-interpretation.rules';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';

/** Identifie un libellé, sans réécrire la valeur ni la source de sa cellule. */
export class ElectrificationDocumentLabels {
  static read(
    source: Source,
    labels: readonly string[],
    context?: ElectrificationValueContext,
    role: 'section' | 'field' = 'field'
  ): string | null {
    const reading = DocumentFieldInterpretationRules.readLabel(
      { kind: 'label', role, source, labels },
      context
    );
    if (reading?.interpreted)
      context?.onWarning?.(Errors.interpretedLabel(source, reading.value));
    return reading?.value ?? null;
  }
}
