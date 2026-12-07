import { DocumentLabels } from '../../pipeline/document/document-labels.rules';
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
    const exact = labels.find(
      (label) =>
        DocumentLabels.normalize(label) ===
        DocumentLabels.normalize(source.text)
    );
    if (exact) return exact;
    const interpretation = context?.fieldInterpretations?.find(
      ({ sourceId, kind, text }) =>
        sourceId === source.id && kind === 'label' && text === source.text
    );
    const label =
      interpretation?.value && labels.includes(interpretation.value)
        ? interpretation.value
        : null;
    if (label) {
      context?.onWarning?.(Errors.interpretedLabel(source, label));
      return label;
    }
    if (
      !interpretation &&
      source.text.trim() &&
      source.text.length <= 500 &&
      !source.links.length
    )
      context?.onUnparsedField?.({ kind: 'label', role, source, labels });
    return null;
  }
}
