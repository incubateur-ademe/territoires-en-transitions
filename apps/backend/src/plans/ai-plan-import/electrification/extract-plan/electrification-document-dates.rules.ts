import { DateBoundary } from '../../pipeline/document/document-dates.rules';
import { DocumentFieldInterpretationRules } from '../../pipeline/document/document-field-interpretation.rules';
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
    const reading = DocumentFieldInterpretationRules.readDate(
      { kind: 'date', source, boundary },
      context
    );
    if (reading.status === 'absent') return null;
    if (reading.status === 'unresolved') {
      context?.onWarning?.(
        Errors.valueIssue('OMITTED_ELECTRIFICATION_DATE', source)
      );
      return null;
    }
    const date = reading.value;
    if (reading.interpreted)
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
}
