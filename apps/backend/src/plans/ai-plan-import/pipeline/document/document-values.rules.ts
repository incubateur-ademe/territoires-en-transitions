import {
  createNameSeparator,
  LIST_ITEM_SEPARATOR,
  ORGANIZATION_SEPARATOR,
} from '@tet/backend/plans/plans/import-plan-aggregate/schemas/import-action.input';
import { deduplicateStrings } from '@tet/backend/plans/plans/import-plan-aggregate/utils/deduplication.utils';
import { escapeRegExp } from 'es-toolkit';
import { DocumentLabels } from './document-labels.rules';
import type { DocumentName } from './document-field.schema';
import type { DocumentKind, DocumentTableCell } from './document-page';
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

  /** Les puces et points-virgules séparent les entrées, même sans modèle. */
  static nameGroups(text: string, kind?: DocumentKind): string[] {
    const list =
      kind === 'pdf' ? text.replace(/\r?\n[ \t]*(?=\p{Ll})/gu, ' ') : text;
    return list
      .split(groupSeparator)
      .map((item) =>
        item
          .trim()
          .replace(/^[-–—]\s+/, '')
          .replace(/\s+/g, ' ')
      )
      .filter((name) => !this.isEmpty(name));
  }

  /** Nettoyer les noms après vérification, sans altérer les citations du checkpoint. */
  static cleanName(name: string): string {
    return name
      .replace(/\s*\(\s*à confirmer\s*\)(?=,|\s*(?:\.{3,}|…+)?$)/giu, '')
      .replace(/(?:,\s*)?(?:\.{3,}|…+)$/u, '')
      .trimEnd();
  }

  private static distinctNames(names: string[]): string[] {
    return deduplicateStrings(
      names.map(this.cleanName).filter((name) => !this.isEmpty(name))
    );
  }

  /** Une liste déjà structurée par le tableur ou par le modèle ne demande aucune interprétation. */
  static listNames(
    values: string[],
    separator = LIST_ITEM_SEPARATOR
  ): string[] {
    return this.distinctNames(
      values
        .flatMap((value) => value.split(separator))
        .flatMap((item) => this.nameGroups(item))
    );
  }

  static isAcronym(name: string): boolean {
    return /^\p{Lu}{3,}$/u.test(name) && this.boolean(name) === null;
  }

  /** Chaque citation doit couvrir une entrée ou une partie délimitée, dans l'ordre. */
  static hasNameEvidence(groups: string[], items: DocumentName[]): boolean {
    let index = 0;
    for (const group of groups) {
      let rest = group;
      while (rest) {
        const item = items[index++];
        if (!item || !rest.startsWith(item.quote)) return false;
        // Un nom isolé ou une liste entière ne suffit pas à désigner une personne.
        if (
          item.status === 'person' &&
          (!/\p{L} \p{L}/u.test(item.quote) ||
            ORGANIZATION_SEPARATOR.test(item.quote))
        )
          return false;
        if (
          item.status === 'absent' &&
          !this.hasNameAbsenceEvidence(group, item.quote)
        )
          return false;
        rest = rest.slice(item.quote.length);
        if (!rest) break;
        const separator = ORGANIZATION_SEPARATOR.exec(rest);
        if (separator?.index !== 0 || separator[0].length === rest.length)
          return false;
        rest = rest.slice(separator[0].length);
      }
    }
    return index === items.length;
  }

  /** Une absence porte sur un nom entier, sans masquer une liste ni un sigle. */
  static hasNameAbsenceEvidence(text: string, quote: string): boolean {
    return (
      this.hasAbsenceEvidence(text, quote) &&
      !ORGANIZATION_SEPARATOR.test(text) &&
      !/^\p{Lu}{2,}$/u.test(text)
    );
  }

  static names(
    groups: string[],
    items?: DocumentName[] | null
  ): string[] | null {
    // Sans décision fiable, ne séparer les noms composés que devant une majuscule.
    const names = items
      ? items
          .filter((item) => item.status !== 'absent')
          .map((item) => item.quote)
      : groups
          .flatMap((group) => group.split(fallbackNameSeparator))
          .filter(Boolean);
    const distinct = this.distinctNames(names);
    return distinct.length ? distinct : null;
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
    response: DocumentValueInterpretation | DocumentValueResponse,
    observation?: 'resultat' | 'objectif'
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
    if ([...quantities].some((id) => years.has(id))) return false;
    if (quantities.size + years.size === numbers.length) return true;
    // Une observation peut citer le détail d'un ratio ou les deux bornes
    // d'un objectif. Les cibles d'engagement restent exhaustives.
    const [value] = response.values;
    if (
      !observation ||
      response.values.length !== 1 ||
      value.quote !== text ||
      /\bou\b/iu.test(text)
    )
      return false;
    const number = numbers[value.numberId];
    if (observation === 'objectif' && this.isRange(text, value.yearId))
      return true;
    if (
      value.unit !== '%' ||
      text.split('%').length !== 2 ||
      !/^\s*%/.test(text.slice(number.end))
    )
      return false;
    const ratio = numbers.filter(
      ({ id }) => !quantities.has(id) && !years.has(id)
    );
    if (ratio.length !== 2) return false;
    const [numerator, denominator] = ratio;
    const between = text.slice(numerator.end, denominator.start).trim();
    // Les deux nombres doivent former une fraction. Ne pas prendre une
    // année isolée d'une autre observation pour un terme du ratio.
    if (between === '/') return !ratio.some(({ text }) => /^\d{4}$/.test(text));
    const unit = between.match(/^([\p{L}²³]+)\s*\/$/u)?.[1];
    return (
      !!unit &&
      text
        .slice(denominator.end)
        .trimStart()
        .match(/^[\p{L}²³]+/u)?.[0] === unit
    );
  }

  static isRange(text: string, yearId: number | null): boolean {
    const values = this.numbers(text).filter(({ id }) => id !== yearId);
    if (values.length !== 2) return false;
    const between = text.slice(values[0].end, values[1].start).trim();
    return (
      /^(?:à|[-–—])$/iu.test(between) ||
      (/^et$/iu.test(between) &&
        /\bentre\s*$/iu.test(text.slice(0, values[0].start)))
    );
  }
}

const numberLiteralPattern = new RegExp(
  `(?<![\\p{L}\\p{N}])${DocumentValues.NUMBER_LITERAL}(?:[eE][+-]?\\d+)?(?!\\p{N})`,
  'gu'
);

const groupSeparator = createNameSeparator(/(?:[,/][ \t]*)?\r?\n|[;•▪●]/);
const fallbackNameSeparator = new RegExp(
  ORGANIZATION_SEPARATOR.source + /(?=[\p{Lu}"«])/u.source,
  'u'
);
