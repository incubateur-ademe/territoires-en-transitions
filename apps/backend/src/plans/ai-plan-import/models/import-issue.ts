import type { ImportReport } from './import-report';

/** Signalement d'import partagé par tous les profils (lecture, configuration, traitement). */
export type ImportIssue = ImportReport['issues'][number];

type ImportIssueMessages = Record<
  string,
  Pick<ImportIssue, 'kind' | 'message'>
>;

/** Construit les diagnostics de chaque profil et des règles communes à partir de leurs messages. */
export function createIssueFactory<T extends ImportIssueMessages>(messages: T) {
  return (code: keyof T & string, location?: string): ImportIssue => ({
    code,
    ...messages[code],
    ...(location ? { location } : {}),
  });
}
