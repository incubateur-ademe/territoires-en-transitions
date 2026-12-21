/**
 * Écrit un PDF 1.4 minimal, non compressé, pour les tests : du texte en
 * Helvetica posé où on veut, ou une page qui n'est qu'une image JPEG (page
 * « scannée »). Rien à committer en binaire, tout est déterministe.
 */
export type TestPdfPage = (
  | {
      kind: 'text';
      cells?: [number, number, number, number][];
      /** Lignes posées de haut en bas, une par bloc. */
      blocks: { text: string; x?: number; y?: number; size?: number }[];
    }
  | { kind: 'image'; jpeg: Buffer; width: number; height: number }
  | { kind: 'ccitt'; data: Buffer; width: number; height: number }
) & {
  /** Coordonnées PDF natives, depuis le coin inférieur gauche. */
  annotations?: { target: string; rect: [number, number, number, number] }[];
};

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

export const buildTestPdf = (pages: TestPdfPage[]): Buffer => {
  const objects: Buffer[] = [];
  const add = (body: Buffer | string): number => {
    objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, 'latin1'));
    return objects.length;
  };

  const catalogId = add('<< /Type /Catalog /Pages 2 0 R >>');
  const pagesId = add(''); // rempli une fois les pages connues
  const fontId = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  );

  const pageIds = pages.map((page) => {
    const annotations = (page.annotations ?? []).map(({ target, rect }) =>
      add(
        `<< /Type /Annot /Subtype /Link /Rect [${rect.join(
          ' '
        )}] /Border [0 0 0] /A << /S /URI /URI (${escapeString(target)}) >> >>`
      )
    );
    const annotationReferences =
      annotations.length > 0
        ? `/Annots [${annotations.map((id) => `${id} 0 R`).join(' ')}]`
        : '';
    if (page.kind === 'text') {
      const grid = (page.cells ?? [])
        .map((rect) => 'q 0.9 g ' + rect.join(' ') + ' re f Q')
        .join('\n');
      const content =
        grid +
        '\n' +
        page.blocks
          .map(({ text, x = 50, y = PAGE_HEIGHT - 80, size = 12 }) => {
            const escaped = escapeString(text);
            return `BT /F1 ${size} Tf ${x} ${y} Td (${escaped}) Tj ET`;
          })
          .join('\n');
      const contentId = add(stream(Buffer.from(content, 'latin1')));
      return add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R ${annotationReferences} >>`
      );
    }
    const data = page.kind === 'image' ? page.jpeg : page.data;
    const encoding =
      page.kind === 'image'
        ? '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'
        : `/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns ${page.width} /Rows ${page.height} >>`;
    const imageId = add(
      Buffer.concat([
        Buffer.from(
          `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ${encoding} /Length ${data.length} >>\nstream\n`,
          'latin1'
        ),
        data,
        Buffer.from('\nendstream', 'latin1'),
      ])
    );
    const contentId = add(
      stream(
        Buffer.from(
          `q ${PAGE_WIDTH} 0 0 ${PAGE_HEIGHT} 0 0 cm /Im1 Do Q`,
          'latin1'
        )
      )
    );
    return add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /XObject << /Im1 ${imageId} 0 R >> >> /Contents ${contentId} 0 R ${annotationReferences} >>`
    );
  });

  objects[pagesId - 1] = Buffer.from(
    `<< /Type /Pages /Kids [${pageIds
      .map((id) => `${id} 0 R`)
      .join(' ')}] /Count ${pageIds.length} >>`,
    'latin1'
  );

  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets: number[] = [];
  let position = parts[0].length;
  objects.forEach((body, index) => {
    offsets.push(position);
    const object = Buffer.concat([
      Buffer.from(`${index + 1} 0 obj\n`, 'latin1'),
      body,
      Buffer.from('\nendobj\n', 'latin1'),
    ]);
    parts.push(object);
    position += object.length;
  });
  const xref = [
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`,
    ...offsets.map(
      (offset) => `${String(offset).padStart(10, '0')} 00000 n \n`
    ),
    `trailer\n<< /Size ${
      objects.length + 1
    } /Root ${catalogId} 0 R >>\nstartxref\n${position}\n%%EOF\n`,
  ].join('');
  parts.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(parts);
};

const escapeString = (text: string): string =>
  text.replace(/[\\()]/g, (character) => `\\${character}`);

const stream = (content: Buffer): Buffer =>
  Buffer.concat([
    Buffer.from(`<< /Length ${content.length} >>\nstream\n`, 'latin1'),
    content,
    Buffer.from('\nendstream', 'latin1'),
  ]);
