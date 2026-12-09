import { escapeRegExp } from 'es-toolkit';
import { DocumentLabels } from './document-labels.rules';
import type { DocumentTableCell } from './document-page';
import type {
  DocumentValueInterpretation,
  DocumentValueResponse,
} from './document-value.schema';

/** Lit les valeurs explicites et vérifie leur présence dans la source, sans règle de catalogue. */
export class DocumentValues {
  /**
   * Motif d'un nombre : séparateurs de milliers fins ou insécables et décimale
   * `.` ou `,`. Partagé par les lecteurs de valeurs pour éviter sa réécriture.
   */
  static readonly NUMBER_LITERAL =
    '[+-]?(?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)(?:[.,]\\d+)?';

  /** Grammaire d'une unité : `%` seul, ou un symbole/lettre suivi de son suffixe. */
  static readonly UNIT_TOKEN = '%|[\\p{L}€°][\\p{L}\\d%²³/._-]*';

  /** Écarte seulement le vide et les textes d'aide fournis par l'appelant. */
  static text(
    source: Pick<DocumentTableCell, 'text'>,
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

  /** Un lien conserve sa source même si sa cellule n'a pas de texte utile. */
  static reference(
    source: Pick<DocumentTableCell, 'text' | 'links'> & { id: string },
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

  /** Supprime les séparateurs de milliers et uniformise la décimale en `.`. */
  static numericLiteral(value: string): string {
    return value.replace(/[ \u00a0\u202f]/g, '').replace(',', '.');
  }

  static number(text: string): number | null {
    const value = text.trim();
    if (!new RegExp(`^${this.NUMBER_LITERAL}$`).test(value)) return null;
    const number = Number(this.numericLiteral(value));
    return Number.isFinite(number) ? number : null;
  }

  /** Valeurs booléennes explicites du formulaire, sans interprétation de synonymes. */
  static boolean(text: string): boolean | null {
    switch (DocumentLabels.normalize(text)) {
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

  static numbers(text: string) {
    return [...text.matchAll(numberLiteralPattern)].map((match, id) => ({
      id,
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    }));
  }

  /** Chaque quantité a son occurrence ; une échéance commune peut être partagée. */
  static hasEvidence(
    text: string,
    response: DocumentValueInterpretation | DocumentValueResponse
  ): boolean {
    if (response.status === 'absent')
      return this.hasAbsenceEvidence(text, response.quote);
    if (response.status === 'retained')
      return !!text.trim() && response.quote === text;
    if (response.status !== 'extracted' || !response.values.length)
      return false;
    const numbers = this.numbers(text);
    const quantities = new Set<number>();
    const years = new Set<number>();
    const keys = new Set<string>();
    for (const value of response.values) {
      const number = numbers[value.numberId];
      const year = value.yearId === null ? null : numbers[value.yearId];
      if (
        !number ||
        (value.yearId !== null && (!year || !/^[1-9]\d{3}$/.test(year.text))) ||
        keys.has(value.key) ||
        quantities.has(value.numberId)
      )
        return false;
      const start = text.lastIndexOf(value.quote, number.start);
      const end = start + value.quote.length;
      if (
        start < 0 ||
        number.end > end ||
        (year && (year.start < start || year.end > end))
      )
        return false;
      if (
        value.unit !== null &&
        !new RegExp(
          `(?<![\\p{L}])${escapeRegExp(value.unit)}(?![\\p{L}\\p{N}])`,
          'u'
        ).test(value.quote)
      )
        return false;
      quantities.add(value.numberId);
      if (value.yearId !== null) years.add(value.yearId);
      keys.add(value.key);
    }
    return (
      [...quantities].every((id) => !years.has(id)) &&
      quantities.size + years.size === numbers.length
    );
  }
}

const numberLiteralPattern = new RegExp(
  `(?<![\\p{L}\\p{N}])${DocumentValues.NUMBER_LITERAL}(?:[eE][+-]?\\d+)?(?!\\p{N})`,
  'gu'
);
