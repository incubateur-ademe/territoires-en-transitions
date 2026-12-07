import { failure, Result, success } from '@tet/backend/utils/result.type';
import { escapeRegExp } from 'es-toolkit';
import type { DocumentTableCell } from '../pipeline/document/document-page';
import { ImportReferenceRules } from './import-reference.rules';

type ReferenceEvidenceError =
  | 'invalid'
  | 'unreadable-link'
  | 'conflicting-links'
  | 'multiple-codes';

/** Vérifie le code ou la destination réelle des liens avant toute résolution TeT. */
export class ImportReferenceEvidence {
  static resolve(
    value: string | null,
    source: Pick<DocumentTableCell, 'text' | 'links'>
  ): Result<string, ReferenceEvidenceError> {
    if (source.links.some((link) => link.target === null))
      return failure('unreadable-link');
    const targets = [...new Set(source.links.map((link) => link.target))];
    if (targets.length > 1) return failure('conflicting-links');
    const target = targets[0];
    if (target) {
      if (
        value !== null &&
        value !== target &&
        !source.links.some((link) => link.text.trim() === value)
      )
        return failure('conflicting-links');
      return success(target);
    }
    // Ne pas accepter "A-1" comme preuve lorsque le document porte "A-10".
    const codeBoundary = '[^\\p{L}\\p{N}_./-]';
    if (
      value === null ||
      !new RegExp(
        `(?:^|${codeBoundary})${escapeRegExp(value)}(?:$|${codeBoundary})`,
        'u'
      ).test(source.text)
    )
      return failure('invalid');
    if (
      !ImportReferenceRules.isUrlReference(value) &&
      /\s+[/|]\s+|[,;]/u.test(value)
    )
      return failure('multiple-codes');
    return success(value);
  }
}
