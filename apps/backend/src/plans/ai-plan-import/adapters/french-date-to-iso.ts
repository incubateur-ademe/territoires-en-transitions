import { DocumentDates } from '../pipeline/document/document-dates.rules';

const FRENCH_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** "JJ/MM/AAAA" tel que les prompts le demandent → "AAAA-MM-JJ", sinon null. */
export const frenchDateToIso = (value: string): string | null => {
  return FRENCH_DATE.test(value.trim())
    ? DocumentDates.parseDateValue(value)
    : null;
};
