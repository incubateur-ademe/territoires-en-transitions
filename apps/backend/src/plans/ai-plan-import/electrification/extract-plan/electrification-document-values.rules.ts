import { ElectrificationDocumentSource } from './electrification-extraction.schema';

/** Conversions explicites du formulaire, sans interprétation du texte libre. */
export class ElectrificationDocumentValues {
  static normalize(text: string): string {
    return text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  static text(
    source: ElectrificationDocumentSource,
    placeholder?: string | readonly string[]
  ): string | null {
    const text = source.text.trim();
    return !text ||
      (placeholder !== undefined &&
        (typeof placeholder === 'string' ? [placeholder] : placeholder).some(
          (value) => this.normalize(text) === this.normalize(value)
        ))
      ? null
      : text;
  }

  /**
   * Motif d'un nombre : séparateurs de milliers fins ou insécables et décimale
   * `.` ou `,`. Partagé par les lecteurs de valeurs pour éviter sa réécriture.
   */
  static readonly NUMBER_LITERAL =
    '[+-]?(?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)(?:[.,]\\d+)?';

  /** Grammaire d'une unité : `%` seul, ou un symbole/lettre suivi de son suffixe. */
  static readonly UNIT_TOKEN = '%|[\\p{L}€°][\\p{L}\\d%²³/._-]*';

  /** Supprime les séparateurs de milliers et uniformise la décimale en `.`. */
  static numericLiteral(value: string): string {
    return value.replace(/[ \u00a0\u202f]/g, '').replace(',', '.');
  }

  /** Vrai si la chaîne entière est une unité reconnue par le canevas. */
  static isUnit(value: string): boolean {
    return new RegExp(`^(?:${this.UNIT_TOKEN})$`, 'u').test(value);
  }

  static number(text: string): number | null {
    const value = text.trim();
    if (!new RegExp(`^${this.NUMBER_LITERAL}$`).test(value)) return null;
    const number = Number(this.numericLiteral(value));
    return Number.isFinite(number) ? number : null;
  }

  /** Valeurs booléennes explicites du formulaire, sans interprétation de synonymes. */
  static boolean(text: string): boolean | null {
    switch (this.normalize(text)) {
      case 'oui':
        return true;
      case 'non':
        return false;
      default:
        return null;
    }
  }

  /** Seuls le vide et les séparateurs conventionnels sont reconnus sans interprétation. */
  static isEmpty(text: string): boolean {
    return !text.trim() || /^[\s\-–—−/]+$/.test(text);
  }

  /** Une absence interprétée doit citer toute la cellule, sans effacer de nombre ni de booléen. */
  static hasAbsenceEvidence(text: string, quote: string): boolean {
    return (
      !!text.trim() &&
      quote === text &&
      !/\p{N}/u.test(text) &&
      this.boolean(text) === null
    );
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
