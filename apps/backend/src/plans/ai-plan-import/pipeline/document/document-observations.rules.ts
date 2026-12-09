import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  DocumentValueContext,
  DocumentValueRequest,
} from './document-value.schema';
import { DocumentValueInterpretationRules as Interpretation } from './document-value-interpretation.rules';
import { DocumentValues } from './document-values.rules';

export type DocumentObservation = {
  value: number | boolean | null;
  year: number | null;
  unit: string | null;
};

/** Lit une observation datée sans confondre nombre, Oui/Non et absence. */
export class DocumentObservations {
  static read<
    Request extends Extract<DocumentValueRequest, { kind: 'observation' }>
  >(
    request: Request,
    context?: DocumentValueContext<Request>
  ): Result<
    DocumentObservation,
    'invalid-value' | 'invalid-boolean' | 'missing-year'
  > {
    const { source, year: defaultYear, valueType } = request;
    if (Interpretation.isAbsent(source, context))
      return success({ value: null, year: defaultYear, unit: null });
    const text = source.text.trim();
    const date = text.match(/\s*\((\d{4})\)\s*$/);
    const value = date ? text.slice(0, date.index).trim() : text;
    const boolean = DocumentValues.boolean(value);
    if (boolean !== null) {
      const year = date ? Number(date[1]) : defaultYear;
      if (year === 0 || (date && defaultYear !== null && year !== defaultYear))
        return failure('invalid-value');
      return year === null
        ? failure('missing-year')
        : success({ value: boolean, year, unit: null });
    }
    const declaredBoolean = valueType === 'booleen';
    if (declaredBoolean && DocumentValues.numbers(text).length > 0)
      return failure('invalid-boolean');
    const values = Interpretation.read(request, context);
    if (!values || values.length !== 1) return failure('invalid-value');
    if (declaredBoolean) return failure('invalid-boolean');
    const parsed = values[0];
    const year = parsed.year ?? defaultYear;
    return year === null
      ? failure('missing-year')
      : success({ value: parsed.value, year, unit: parsed.unit });
  }
}
