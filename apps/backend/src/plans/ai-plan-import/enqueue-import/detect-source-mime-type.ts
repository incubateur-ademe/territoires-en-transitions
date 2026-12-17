import { inspectOoxmlKind } from './validate-ooxml-archive';
import {
  AI_PLAN_IMPORT_DOCUMENT_FORMATS,
  AiPlanImportSourceMimeType,
} from '@tet/domain/plans';

const PDF_MIME = AI_PLAN_IMPORT_DOCUMENT_FORMATS.pdf.mimeTypes[0];
export const XLSX_MIME = AI_PLAN_IMPORT_DOCUMENT_FORMATS.xlsx.mimeTypes[0];
export const DOCX_MIME = AI_PLAN_IMPORT_DOCUMENT_FORMATS.docx.mimeTypes[0];
const CSV_MIME = AI_PLAN_IMPORT_DOCUMENT_FORMATS.csv.mimeTypes[0];

export type SourceMimeType = AiPlanImportSourceMimeType;

// Certains outils ajoutent des octets avant la signature (un BOM UTF-8, par
// exemple). Les lecteurs PDF la cherchent dans le premier kilo-octet. Après du
// texte lisible, même à la ligne, elle n'est qu'une citation (dans un CSV).
const PDF_SIGNATURE = /^[^\x21-\x7e]*%PDF-/;
const PDF_HEADER_BYTES = 1024;

// 'PK\x03\x04' : un .xlsx ou un .docx est une archive ZIP (Office Open XML),
// il n'existe pas de magic number propre à Excel ni à Word.
const ZIP_CONTAINER_MAGIC_BYTES = [0x50, 0x4b, 0x03, 0x04];

// Fenêtre conventionnelle du sniff texte/binaire (même ordre de grandeur
// que git et file(1)) : les formats binaires contiennent quasi toujours
// des octets nuls dès leurs premiers blocs.
const PLAIN_TEXT_SNIFF_BYTES = 8192;

// Le MIME déclaré vient du client et dépend de l'OS/navigateur :
// un CSV arrive souvent en text/plain, voire application/csv, et sous
// Windows avec Excel installé en application/vnd.ms-excel. Un vrai .xls
// (binaire OLE2) échoue ensuite au sniff des octets nuls.
const CSV_DECLARED_MIME_TYPES = [
  ...AI_PLAN_IMPORT_DOCUMENT_FORMATS.csv.mimeTypes,
  'text/plain',
  'application/vnd.ms-excel',
];

export const detectSourceMimeType = (
  buffer: Buffer,
  declaredMimeType: string
): SourceMimeType | null => {
  if (looksLikeZip(buffer)) {
    const kind = inspectOoxmlKind(buffer);
    return kind === 'xlsx' ? XLSX_MIME : kind === 'docx' ? DOCX_MIME : null;
  }
  // Après le ZIP : une archive peut contenir un PDF dès ses premiers octets.
  if (looksLikePdf(buffer)) {
    return PDF_MIME;
  }
  if (looksLikeCsv(buffer, declaredMimeType)) {
    return CSV_MIME;
  }
  return null;
};

const looksLikePdf = (buffer: Buffer): boolean =>
  PDF_SIGNATURE.test(buffer.toString('latin1', 0, PDF_HEADER_BYTES));

// Un ZIP quelconque passe ce test : c'est son répertoire qui dit s'il
// s'agit d'un classeur ou d'un document Word. La taille décompressée est
// contrôlée par validateOoxmlArchive côté service.
const looksLikeZip = (buffer: Buffer): boolean =>
  startsWithBytes(buffer, ZIP_CONTAINER_MAGIC_BYTES);

// Le CSV n'a pas de signature binaire : on croise le MIME déclaré
// (compatible texte) avec l'absence d'octets nuls dans l'échantillon,
// pour rejeter un binaire renommé en .csv.
const looksLikeCsv = (buffer: Buffer, declaredMimeType: string): boolean =>
  CSV_DECLARED_MIME_TYPES.includes(declaredMimeType) &&
  isPlainText(buffer.subarray(0, PLAIN_TEXT_SNIFF_BYTES));

const startsWithBytes = (buffer: Buffer, magicBytes: number[]): boolean =>
  buffer.length >= magicBytes.length &&
  magicBytes.every((byte, index) => buffer[index] === byte);

const NULL_BYTE = 0;

// Un fichier texte (UTF-8, latin-1…) ne contient jamais d'octet nul.
const isPlainText = (sample: Buffer): boolean => !sample.includes(NULL_BYTE);
