import { z } from 'zod';
import { electrificationDateInterpretationSchema } from './electrification-field-interpretation.schema';
import { parseDateValue } from '../../pipeline/analyze-workbook/profile-columns';
import { ElectrificationDocumentValues as Values } from './electrification-document-values.rules';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';

type Boundary = 'start' | 'end';

/** Les périodes donnent leurs bornes, jamais une date choisie au milieu du texte. */
export class ElectrificationDocumentDates {
  static read(
    source: Source,
    boundary: Boundary,
    context?: ElectrificationValueContext
  ): string | null {
    if (Values.isEmpty(source.text)) return null;
    const direct = this.parse(source.text, boundary);
    const interpretation = context?.fieldInterpretations?.find(
      ({ sourceId, kind, text }) =>
        sourceId === source.id && kind === 'date' && text === source.text
    );
    if (
      interpretation?.kind === 'date' &&
      interpretation.status === 'absent' &&
      interpretation.value &&
      Values.hasAbsenceEvidence(source.text, interpretation.value)
    )
      return null;
    const date =
      direct ??
      (interpretation?.kind === 'date' &&
      interpretation.status === 'extracted' &&
      interpretation.value
        ? this.fromQuote(source.text, interpretation.value, boundary)
        : null);
    if (!date) {
      if (
        !interpretation &&
        source.text.length <= 500 &&
        !source.links.length &&
        /\p{L}/u.test(source.text) &&
        (source.text.match(/\d+/g)?.length ?? 0) <= 3
      )
        context?.onUnparsedField?.({ kind: 'date', source, boundary });
      context?.onWarning?.(
        Errors.valueIssue('OMITTED_ELECTRIFICATION_DATE', source)
      );
      return null;
    }
    if (!direct)
      context?.onWarning?.(
        Errors.valueIssue('INTERPRETED_ELECTRIFICATION_DATE', {
          ...source,
          text: source.text + ' → ' + date,
        })
      );
    if (Number(date.slice(0, 4)) < new Date().getUTCFullYear() - 10)
      context?.onWarning?.(
        Errors.valueIssue('REVIEW_ELECTRIFICATION_DATE', source)
      );
    return date;
  }

  static interpret(
    text: string,
    response: z.infer<typeof electrificationDateInterpretationSchema>,
    boundary: Boundary
  ): z.infer<typeof electrificationDateInterpretationSchema> {
    if (
      response.value &&
      (response.status === 'absent'
        ? Values.hasAbsenceEvidence(text, response.value)
        : response.status === 'extracted' &&
          this.fromQuote(text, response.value, boundary))
    )
      return response;
    return { status: 'unresolved', value: null };
  }

  /** L'IA peut isoler une expression, pas inventer une date ni ignorer d'autres nombres. */
  static fromQuote(
    text: string,
    quote: string,
    boundary: Boundary
  ): string | null {
    const index = text.indexOf(quote);
    if (
      !quote ||
      index < 0 ||
      /\d/.test(text.slice(0, index) + text.slice(index + quote.length))
    )
      return null;
    return this.parse(quote, boundary);
  }

  static parse(text: string, boundary: Boundary): string | null {
    const value = Values.normalize(text);
    const full = parseDateValue(value);
    if (full && z.iso.date().safeParse(full).success) return full;
    const short = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2})$/);
    if (short)
      return this.date(
        2000 + Number(short[3]),
        Number(short[2]),
        Number(short[1])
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
          ? this.date(year, month, Number(named[1]))
          : this.period(year, month, 1, boundary);
    }
    const numericMonth = value.match(/^(\d{1,2})\/(\d{4})$/);
    if (numericMonth)
      return this.period(
        Number(numericMonth[2]),
        Number(numericMonth[1]),
        1,
        boundary
      );
    const period = value.match(/^([ts])([1-4])\s+(\d{4})$/);
    if (period) {
      const width = period[1] === 't' ? 3 : 6;
      const ordinal = Number(period[2]);
      return ordinal * width <= 12
        ? this.period(
            Number(period[3]),
            (ordinal - 1) * width + 1,
            width,
            boundary
          )
        : null;
    }
    return /^\d{4}$/.test(value)
      ? this.period(Number(value), 1, 12, boundary)
      : null;
  }

  private static month(text: string): number | null {
    const value = text.replace(/\.$/, '');
    for (let month = 1; month <= 12; month++) {
      const date = new Date(Date.UTC(2000, month - 1, 1));
      if (
        (['long', 'short'] as const).some(
          (length) =>
            Values.normalize(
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

  private static period(
    year: number,
    month: number,
    width: number,
    boundary: Boundary
  ): string | null {
    if (month < 1 || month > 12) return null;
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
    const date = `${year}-${String(month).padStart(2, '0')}-${String(
      day
    ).padStart(2, '0')}`;
    return z.iso.date().safeParse(date).success ? date : null;
  }
}
