import { DocumentLabels } from '../../pipeline/document/document-labels.rules';
import { ElectrificationImportLocations as Locations } from '../electrification-import-locations';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ReadDocument } from '../../pipeline/document/document-page';
import { ImportIssue } from '../../models/import-issue';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import { ElectrificationDocumentSource } from './electrification-extraction.schema';
import {
  electrificationImportDocumentKindSchema,
  ElectrificationImportDocumentKind,
} from '@tet/domain/plans';

type Section = 'A' | 'B' | 'excluded';
type DocumentTable = {
  section: 'A' | 'B';
  rows: ElectrificationDocumentSource[][];
};

/** Sélectionne les tableaux A/B et conserve une source par cellule d'origine. */
export class ElectrificationDocumentRules {
  static read(document: ReadDocument): Result<
    {
      documentKind: ElectrificationImportDocumentKind;
      sources: ElectrificationDocumentSource[];
      tables: DocumentTable[];
    },
    ImportIssue[]
  > {
    const documentKind = electrificationImportDocumentKindSchema.safeParse(
      document.kind
    );
    if (!documentKind.success)
      return failure([Errors.issue('UNSUPPORTED_ELECTRIFICATION_DOCUMENT')]);
    if (!document.blocks?.length)
      return failure([Errors.issue('UNSUPPORTED_ELECTRIFICATION_STRUCTURE')]);
    const tables: DocumentTable[] = [];
    const sources = new Map<string, ElectrificationDocumentSource>();
    let section: Section = 'excluded';
    for (const block of document.blocks) {
      if (block.type === 'paragraph') {
        const nextSection = this.section(block.text, document.kind);
        // Une fois les sections utiles terminées, un exemple peut reprendre
        // leurs propres titres. Ne pas rouvrir A ou B à l'intérieur de l'exemple.
        if (
          nextSection?.name === 'excluded' &&
          (nextSection.explicit || section !== 'excluded')
        )
          break;
        if (
          document.kind === 'pdf' &&
          section !== 'excluded' &&
          !nextSection &&
          block.text.trim()
        )
          return failure([
            Errors.issue(
              'INVALID_ELECTRIFICATION_PDF_LAYOUT',
              `Page ${block.location.pageIndex + 1}`
            ),
          ]);
        section = nextSection?.name ?? section;
        continue;
      }
      if (section === 'excluded') continue;
      const location =
        document.kind === 'pdf'
          ? `Page ${block.location.pageIndex + 1}, ${Locations.table(
              block.location.tableIndex ?? 0
            )}`
          : Locations.table(block.location.tableIndex ?? 0);
      if (
        block.unsupportedReason ||
        block.rows.length === 0 ||
        block.location.tableIndex === undefined
      )
        return failure([
          Errors.issue('UNSUPPORTED_ELECTRIFICATION_STRUCTURE', location),
        ]);
      const selectedSection = section;
      const rows = block.rows.map((row) =>
        row.map((cell) => {
          const { tableIndex, row, col } = cell.location;
          const id = `t${tableIndex}:r${row}:c${col}`;
          const source: ElectrificationDocumentSource = {
            id,
            section: selectedSection,
            text: cell.text,
            location: Locations.cell(
              document.kind === 'pdf'
                ? `Page ${cell.location.pageIndex + 1}, ${Locations.table(
                    tableIndex ?? 0
                  )}`
                : location,
              row,
              col
            ),
            links: cell.links,
          };
          sources.set(id, source);
          return source;
        })
      );
      tables.push({ section, rows });
    }
    return tables.some((table) => table.section === 'A')
      ? success({
          documentKind: documentKind.data,
          sources: [...sources.values()],
          tables,
        })
      : failure([Errors.issue('UNSUPPORTED_ELECTRIFICATION_STRUCTURE')]);
  }

  static section(
    text: string,
    kind: ReadDocument['kind']
  ): { name: Section; explicit: boolean } | null {
    const heading = DocumentLabels.normalize(text)
      .replace(/^#{1,6}\s*/, '')
      .replace(/^\*\*(.+)\*\*$/, '$1');
    // Certaines conventions signées présentent directement les engagements
    // sous le titre de l'annexe, sans lettre A.
    if (
      kind === 'pdf' &&
      /^annexe\s*3\s*[.):\u2013\u2014-]\s*engagements?\b/.test(heading)
    )
      return { name: 'A', explicit: true };
    const match = heading.match(
      /^(?:(?:section|partie|tableau)\s+)?([a-z])(?:(?:\s*[.):–—-]\s*|\s+)(engagement|fiche|action|exemple)|\s*[.):–—-]|$)/
    );
    if (!match) return null;
    return {
      name: match[1] === 'a' ? 'A' : match[1] === 'b' ? 'B' : 'excluded',
      explicit: Boolean(match[2]),
    };
  }
}
