import { ElectrificationDocumentValues as Values } from './electrification-document-values.rules';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';

/** Identifie un libellé, sans réécrire la valeur ni la source de sa cellule. */
export class ElectrificationDocumentLabels {
  static read(
    source: Source,
    labels: readonly string[],
    context?: ElectrificationValueContext
  ): string | null {
    const exact = labels.find(
      (label) => Values.normalize(label) === Values.normalize(source.text)
    );
    if (exact) return exact;
    const matches = labels.filter(
      (label) => this.normalize(label) === this.normalize(source.text)
    );
    const interpretation = context?.fieldInterpretations?.find(
      ({ sourceId, kind, text }) =>
        sourceId === source.id && kind === 'label' && text === source.text
    );
    const label =
      matches.length === 1
        ? matches[0]
        : interpretation?.value && labels.includes(interpretation.value)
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
      context?.onUnparsedField?.({ kind: 'label', source, labels });
    return null;
  }

  static normalize(label: string): string {
    return Values.normalize(label)
      .replace(/\s*\(facultatif\)\s*/g, ' ')
      .replace(/^axe\s+\d+(?:\s*[&/,+-]\s*\d+)*$/, 'axe')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
