import { FicheImportRules } from '@tet/domain/plans';
import type { ImportIssue } from '../../models/import-issue';
import { z } from 'zod';
import { DocumentLabels } from './document-labels.rules';

export type DateBoundary = 'start' | 'end';
type FicheDates = { dateDebut: string | null; dateFin: string | null };
type DateSource = { location: string; text?: string };
type ParsedDocumentDate = {
  date: string;
  precision: 'day' | 'month' | 'quarter' | 'semester' | 'year';
};

const ISO_DATE_PATTERN = String.raw`(\d{4})-(\d{2})-(\d{2})(?:T[\d:.]+Z?)?`;
const ISO_DATE = new RegExp(`^${ISO_DATE_PATTERN}$`, 'i');
const ISO_DATE_IN_TEXT = new RegExp(String.raw`\b${ISO_DATE_PATTERN}\b`, 'gi');
const FRENCH_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
// Numéros de série Excel entre 1954 et 2119, seulement dans une colonne de dates.
const SERIAL_DATE = /^[2-8]\d{4}$/;
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;

export class DocumentDates {
  static display(date: string): string {
    return date.replace(ISO_DATE_IN_TEXT, '$3/$2/$1');
  }

  /** Vérifie les dates du document avant l'application des valeurs du catalogue. */
  static review(
    { dateDebut, dateFin }: FicheDates,
    sources: { dateDebut?: DateSource; dateFin?: DateSource },
    onWarning?: (issue: ImportIssue) => void
  ): FicheDates {
    const threshold = new Date().getUTCFullYear() - 10;
    const isOld = (date: string) => Number(date.slice(0, 4)) < threshold;
    if (
      dateDebut &&
      dateFin &&
      FicheImportRules.validateFields({ dateDebut, dateFin }).includes(
        'INVALID_FICHE_DATES'
      )
    ) {
      const keepStart = isOld(dateFin) && !isOld(dateDebut);
      onWarning?.({
        code: 'INVALID_FICHE_DATES',
        kind: 'warning',
        location: sources.dateFin?.location,
        message: `La fin (${this.display(
          dateFin
        )}) précède le début (${this.display(dateDebut)}). ${
          keepStart
            ? 'Seule la date de début a été importée.'
            : "Aucune des deux dates n'a été importée."
        }`,
      });
      return { dateDebut: keepStart ? dateDebut : null, dateFin: null };
    }
    const warnIfOld = (date: string | null, source?: DateSource) => {
      if (date && isOld(date))
        onWarning?.({
          code: 'REVIEW_FICHE_DATE',
          kind: 'warning',
          location: source?.location,
          message: `Date ancienne importée (${this.display(
            source?.text ?? date
          )}). Vérifiez l'année.`,
        });
    };
    warnIfOld(dateDebut, sources.dateDebut);
    warnIfOld(dateFin, sources.dateFin);
    return { dateDebut, dateFin };
  }

  /** L'IA peut isoler une expression, pas inventer une date ni ignorer d'autres nombres. */
  static fromQuote(
    text: string,
    quote: string,
    boundary: DateBoundary
  ): string | null {
    const index = text.indexOf(quote);
    if (
      !quote ||
      index < 0 ||
      /\d/.test(text.slice(0, index) + text.slice(index + quote.length))
    )
      return null;
    return DocumentDates.parse(quote, boundary)?.date ?? null;
  }

  static parseDateValue(
    text: string,
    { serial = false }: { serial?: boolean } = {}
  ): string | null {
    const value = text.trim();
    if (serial && SERIAL_DATE.test(value)) {
      return new Date(EXCEL_EPOCH_MS + Number(value) * DAY_MS)
        .toISOString()
        .slice(0, 10);
    }
    const iso = value.match(ISO_DATE);
    if (iso) return this.date(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const french = value.match(FRENCH_DATE);
    return french
      ? this.date(Number(french[3]), Number(french[2]), Number(french[1]))
      : null;
  }

  static parse(
    text: string,
    boundary: DateBoundary,
    options: { serial?: boolean } = {}
  ): ParsedDocumentDate | null {
    const result = (
      date: string | null,
      precision: ParsedDocumentDate['precision']
    ): ParsedDocumentDate | null => (date ? { date, precision } : null);
    const full = this.parseDateValue(text, options);
    if (full) return result(full, 'day');
    const value = DocumentLabels.normalize(text);
    const short = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2})$/);
    if (short)
      return result(
        this.date(2000 + Number(short[3]), Number(short[2]), Number(short[1])),
        'day'
      );
    const named = value.match(
      /^(?:(\d{1,2})\s+)?([\p{L}.]+)\s+(\d{2}|\d{4})$/u
    );
    if (named) {
      const month = this.month(named[2]);
      const year =
        named[3].length === 2 ? 2000 + Number(named[3]) : Number(named[3]);
      if (month)
        return named[1]
          ? result(this.date(year, month, Number(named[1])), 'day')
          : result(this.period(year, month, 1, boundary), 'month');
    }
    const numericMonth = value.match(/^(\d{1,2})\/(\d{4})$/);
    if (numericMonth)
      return result(
        this.period(
          Number(numericMonth[2]),
          Number(numericMonth[1]),
          1,
          boundary
        ),
        'month'
      );
    const period = value.match(/^([ts])([1-4])\s+(\d{4})$/);
    if (period) {
      const width = period[1] === 't' ? 3 : 6;
      const ordinal = Number(period[2]);
      return ordinal * width <= 12
        ? result(
            this.period(
              Number(period[3]),
              (ordinal - 1) * width + 1,
              width,
              boundary
            ),
            period[1] === 't' ? 'quarter' : 'semester'
          )
        : null;
    }
    return /^\d{4}$/.test(value)
      ? result(this.period(Number(value), 1, 12, boundary), 'year')
      : null;
  }

  private static month(text: string): number | null {
    const value = text.replace(/\.$/, '');
    for (let month = 1; month <= 12; month++) {
      const date = new Date(Date.UTC(2000, month - 1, 1));
      if (
        (['long', 'short'] as const).some(
          (length) =>
            DocumentLabels.normalize(
              new Intl.DateTimeFormat('fr', {
                month: length,
                timeZone: 'UTC',
              }).format(date)
            ).replace(/\.$/, '') === value
        )
      )
        return month;
    }
    return null;
  }

  static period(
    year: number,
    month: number,
    width: number,
    boundary: DateBoundary
  ): string | null {
    if (month < 1 || month > 12 || width < 1 || month + width - 1 > 12)
      return null;
    const endMonth = month + width - 1;
    return boundary === 'start'
      ? this.date(year, month, 1)
      : this.date(
          year,
          endMonth,
          new Date(Date.UTC(year, endMonth, 0)).getUTCDate()
        );
  }

  private static date(year: number, month: number, day: number): string | null {
    const date = `${String(year).padStart(4, '0')}-${String(month).padStart(
      2,
      '0'
    )}-${String(day).padStart(2, '0')}`;
    return z.iso.date().safeParse(date).success ? date : null;
  }
}
