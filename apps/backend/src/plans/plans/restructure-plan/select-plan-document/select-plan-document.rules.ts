import { AI_PLAN_IMPORT_MAX_SOURCE_BYTES } from '@tet/backend/plans/ai-plan-import/ai-plan-import.constants';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { PlanDocumentOrigin } from '../models/plan-restructuration';

export type PlanDocumentCandidate = {
  fichierId: number;
  filename: string;
  hash: string;
  slot: 'pcaet_plan_actions' | 'pcaet_document_global' | 'additionnel';
  etape: 'amont' | 'aval';
  sizeBytes: number | null;
};

export type SelectedPlanDocument = PlanDocumentCandidate & {
  origin: PlanDocumentOrigin;
};

export type SelectPlanDocumentError =
  | 'sans_document'
  | 'format_non_lu'
  | 'document_trop_gros';

const READABLE_EXTENSIONS = ['pdf', 'xlsx', 'csv', 'docx'];
const SPREADSHEET_EXTENSIONS = ['xlsx', 'xls', 'csv', 'ods'];

const PROGRAMME_NAME =
  /plan.{0,4}action|programme.{0,4}action|fiches?.{0,3}action/;
const PCAET_NAME = /pcaet|plan climat|rapport final|dossier complet/;
const EXCLUDED_NAME = /delib|avis|synthese|avancement|bilan|qualite.{0,4}air/;

const normalizeName = (filename: string) =>
  filename.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

const extensionOf = (filename: string) =>
  filename.includes('.') ? (filename.split('.').pop() ?? '').toLowerCase() : '';

type Ranked = {
  candidate: PlanDocumentCandidate;
  origin: PlanDocumentOrigin;
  rank: number;
};

/** Plus petit = prioritaire ; null : le candidat n'entre pas en lice. */
const rankCandidate = (candidate: PlanDocumentCandidate): Ranked | null => {
  const aval = candidate.etape === 'aval' ? 0 : 1;
  if (candidate.slot === 'pcaet_plan_actions') {
    return { candidate, origin: 'case_programme', rank: aval };
  }
  if (candidate.slot === 'pcaet_document_global') {
    return { candidate, origin: 'case_global', rank: 2 + aval };
  }

  const name = normalizeName(candidate.filename);
  if (EXCLUDED_NAME.test(name)) return null;
  const isSpreadsheet = SPREADSHEET_EXTENSIONS.includes(
    extensionOf(candidate.filename)
  );
  if (isSpreadsheet) {
    return name.includes('action')
      ? { candidate, origin: 'additionnel_tableur', rank: 5 }
      : null;
  }
  if (PROGRAMME_NAME.test(name)) {
    return { candidate, origin: 'additionnel_programme', rank: 4 };
  }
  if (PCAET_NAME.test(name)) {
    return { candidate, origin: 'additionnel_pcaet', rank: 6 };
  }
  return null;
};

export const selectPlanDocument = (
  candidates: PlanDocumentCandidate[]
): Result<SelectedPlanDocument, SelectPlanDocumentError> => {
  const ranked = candidates
    .map(rankCandidate)
    .filter((entry): entry is Ranked => entry !== null)
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        (b.candidate.sizeBytes ?? 0) - (a.candidate.sizeBytes ?? 0)
    );

  if (ranked.length === 0) return failure('sans_document');

  const best = ranked.find(({ candidate }) =>
    READABLE_EXTENSIONS.includes(extensionOf(candidate.filename))
  );
  if (!best) return failure('format_non_lu');
  if ((best.candidate.sizeBytes ?? 0) > AI_PLAN_IMPORT_MAX_SOURCE_BYTES) {
    return failure('document_trop_gros');
  }
  return success({ ...best.candidate, origin: best.origin });
};
