import { z } from 'zod';
import { electrificationDateInterpretationSchema } from './electrification-field-interpretation.schema';
import {
  DocumentDates,
  DateBoundary,
} from '../../pipeline/document/document-dates.rules';
import { ElectrificationDocumentValues as Values } from './electrification-document-values.rules';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';

/** Les périodes donnent leurs bornes, jamais une date choisie au milieu du texte. */
export class ElectrificationDocumentDates {
  static read(
    source: Source,
    boundary: DateBoundary,
    context?: ElectrificationValueContext
  ): string | null {
    if (Values.isEmpty(source.text)) return null;
    const direct = DocumentDates.parse(source.text, boundary)?.date ?? null;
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
    boundary: DateBoundary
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
}
