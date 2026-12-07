import { DocumentLabels } from '../../pipeline/document/document-labels.rules';
import { ElectrificationDocumentSource } from './electrification-extraction.schema';

/** Conversions explicites du formulaire, sans interprétation du texte libre. */
export class ElectrificationDocumentValues {
  static text(
    source: ElectrificationDocumentSource,
    placeholder?: string | readonly string[]
  ): string | null {
    const text = source.text.trim();
    return !text ||
      (placeholder !== undefined &&
        (typeof placeholder === 'string' ? [placeholder] : placeholder).some(
          (value) =>
            DocumentLabels.normalize(text) === DocumentLabels.normalize(value)
        ))
      ? null
      : text;
  }

  static reference(
    source: ElectrificationDocumentSource,
    placeholder?: string
  ) {
    const value = this.text(source, placeholder);
    if (source.links.length) return { sourceId: source.id, value };
    return { sourceId: value === null ? null : source.id, value };
  }

  /** Les séparateurs explicites gardent les noms composés et leur ponctuation. */
  static names(text: string | null): string[] | null {
    return text === null
      ? null
      : text
          .split(/[;\n]/)
          .map((value) => value.trim())
          .filter(Boolean);
  }
}
