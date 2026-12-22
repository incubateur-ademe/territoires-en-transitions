import { electrificationCatalogueFixture } from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.test-fixture';
import assert from 'node:assert';
import { describe, expect, it, vi } from 'vitest';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { FakeLlmRepository } from '@tet/backend/utils/llm/repositories/fake/fake-llm.repository';
import { emptyTokenUsage } from '@tet/backend/utils/llm/token-usage';
import { success } from '@tet/backend/utils/result.type';
import { sleep } from '@tet/backend/utils/sleep.utils';
import { readDocument } from '../../pipeline/read-document/read-document';
import {
  buildElectrificationDocument,
  buildElectrificationPdfFixture,
} from './__fixtures__/electrification-document.test-fixture';
import { ExtractElectrificationPlan } from './extract-electrification-plan';
import { InterpretElectrificationValues } from './interpret-electrification-values';
import { ReadElectrificationPdf } from './read-electrification-pdf';
import template from './__fixtures__/electrification-v4.template.json';
import {
  buildDocument,
  buildPage,
  ReadDocument,
} from '../../pipeline/document/document-page';
import { DocumentLinksRules } from '../../pipeline/document/document-links.rules';

async function readPdf(document: ReadDocument, blocks: unknown[]) {
  const repository = new FakeLlmRepository();
  const complete = vi
    .spyOn(repository, 'complete')
    .mockImplementation(async () =>
      success({
        completed: true,
        text: JSON.stringify({
          blocks: Array.isArray(blocks[0]) ? blocks.shift() : blocks,
        }),
        usage: emptyTokenUsage(),
      })
    );
  const result = await ReadElectrificationPdf.run({
    document,
    llm: new LlmService(repository),
  });
  return { result, calls: complete.mock.calls.length };
}

function ocrPage(pageIndex: number, rows: string[][]) {
  return buildPage(
    pageIndex,
    rows.map((row) => ({ text: row.join(' | ') })),
    {
      source: 'ocr',
      columnCounts: rows.map((row) => row.length),
      fragments: rows.flatMap((row, lineIndex) =>
        row
          .map((text, col) => ({
            text,
            links: [],
            location: {
              pageIndex,
              lineIndex,
              col: row.length > 1 ? col + 1 : undefined,
            },
          }))
          .filter((cell) => cell.text)
      ),
    }
  );
}

describe('ExtractElectrificationPlan', () => {
  it("lit l'annexe 3 scannée au milieu d'une convention sans reconstruire ses pages par IA", async () => {
    const [header, fioul, gaz] = template.sections[0].rows;
    const pages = [
      'Convention',
      'Diagnostic territorial',
      'Annexe 2 - Partenaires',
      [
        'Partenaires de la démarche',
        '## Annexe 3 - Engagements retenus par le territoire',
        `| ${header.map((cell) => cell.text).join(' | ')} |`,
        '| --- | --- | --- | --- |',
        `| Axe 1 | ${fioul[1].text} | Oui | 85 |`,
      ].join('\n'),
      [
        `| | ${gaz[0].text} | Oui | 0 |`,
        '| Aucun axe dédié | Socle commun | Oui (socle commun) | Sans objet |',
        'Important : le plan détaillé sera proposé ultérieurement.',
      ].join('\n'),
      '', // Le scan se termine sur une page portant uniquement le pied de page.
    ];
    const read = await readDocument(
      { buffer: Buffer.alloc(0), mimeType: 'application/pdf' },
      {
        pdfReader: async () => pages.map((_, index) => buildPage(index, [])),
        renderPage: async (pageIndex) => ({
          pageIndex,
          mimeType: 'image/jpeg',
          data: Buffer.alloc(0),
          width: 1,
          height: 1,
        }),
        ocr: {
          ocrPage: async ({ pageIndex }) =>
            success(`${pages[pageIndex]}\nSigné le 7 décembre 2026`),
        },
      }
    );
    assert(read.success);
    const { result, calls } = await readPdf(read.data, []);
    expect(calls).toBe(0);
    assert(result.success, JSON.stringify(result));
    const extracted = ExtractElectrificationPlan.run({
      document: result.data.document,
      catalogue: electrificationCatalogueFixture,
    });
    assert(extracted.success, JSON.stringify(extracted));
    expect(extracted.data.response.engagements).toMatchObject([
      { code: 'E01', cibles: [{ valeur: 85 }] },
      { code: 'E02', cibles: [{ valeur: 0 }] },
    ]);
  });

  it.each(['42', '42 kWh'])(
    'garde la valeur isolée %s après le socle dans les fragments à reconstruire',
    async (value) => {
      const header = template.sections[0].rows[0].map((cell) => cell.text);
      const page = ocrPage(0, [
        ['Annexe 3 - Engagements retenus'],
        header,
        ['Axe 1', 'E01', 'Oui', '85'],
        ['Aucun axe dédié', 'Socle commun', 'Oui (socle commun)', 'Sans objet'],
        ['Important : le plan détaillé sera proposé ultérieurement.'],
        [value],
      ]);
      const { result, calls } = await readPdf(buildDocument('pdf', [page]), [
        { type: 'paragraph', fragments: [0] },
        {
          type: 'table',
          rows: [
            [[1], [2], [3], [4]],
            [[5], [6], [7], [8]],
            [[9], [10], [11], [12]],
          ],
        },
        { type: 'paragraph', fragments: [13, 14] },
      ]);
      expect(calls).toBe(1);
      assert(result.success);
      expect(result.data.document.blocks?.at(-1)).toMatchObject({
        text: expect.stringContaining(value),
      });
    }
  );

  it.each([
    { waitMs: 40_000, readMs: 40_000, succeeds: true, calls: 2 },
    { waitMs: 61_000, readMs: 0, succeeds: false, calls: 1 },
    { waitMs: 0, readMs: 61_000, succeeds: false, calls: 2 },
  ])(
    'borne séparément la file ($waitMs ms) et la reconstruction PDF ($readMs ms)',
    async ({ waitMs, readMs, succeeds, calls }) => {
      vi.useFakeTimers();
      try {
        const repository = Object.assign(new FakeLlmRepository(), {
          maxConcurrentCalls: 1,
        });
        const complete = vi
          .spyOn(repository, 'complete')
          .mockImplementation(async ({ prompt, signal }) => {
            await sleep(prompt === 'autre import' ? waitMs : readMs, signal);
            return success({
              completed: true,
              text: JSON.stringify({
                blocks: [{ type: 'paragraph', fragments: [0] }],
              }),
              usage: emptyTokenUsage(),
            });
          });
        const llm = new LlmService(repository);
        const other = llm.generateText({ prompt: 'autre import' });
        const reading = ReadElectrificationPdf.run({
          document: buildDocument('pdf', [ocrPage(0, [['A. Engagements']])]),
          llm,
        });
        await vi.advanceTimersByTimeAsync(waitMs + readMs + 1);
        await other;
        const result = await reading;
        expect(complete).toHaveBeenCalledTimes(calls);
        expect(result.success).toBe(succeeds);
        if (!succeeds)
          expect(result).toMatchObject({
            error: [
              {
                code: 'ELECTRIFICATION_PDF_LAYOUT_TIMEOUT',
                location: 'Page 1',
              },
            ],
          });
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it.each([
    ['A. Engagements', 'paragraph', 0],
    ['C. Exemples', 'paragraph', 0],
    ['A. Martin', 'table', 1],
  ] as const)(
    'distingue un titre de section et une donnée dans une grille partiellement vide (%s)',
    async (text, type, expectedCalls) => {
      const document = buildDocument('pdf', [
        buildPage(0, [{ text }], {
          cellRectangles: [
            [0, 0, 80, 20],
            [80, 0, 160, 20],
          ],
          fragments: [
            {
              text,
              links: [],
              location: { pageIndex: 0, rect: [1, 2, 70, 18] },
            },
          ],
        }),
      ]);
      const { result, calls } = await readPdf(document, [
        { type: 'table', rows: [[[0], []]] },
      ]);
      assert(result.success, JSON.stringify(result));
      expect(result.data.document.blocks).toMatchObject([{ type }]);
      expect(calls).toBe(expectedCalls);
    }
  );

  it('garde le premier champ de la page suivante séparé du titre de la fiche', async () => {
    const document = buildDocument('pdf', [
      ocrPage(0, [
        ['B. Fiches actions'],
        ['Axe', '1'],
        ["Intitulé de l'action", 'Rénovation'],
      ]),
      ocrPage(1, [["Description de l'action", 'Rénover les écoles']]),
    ]);
    const { result, calls } = await readPdf(document, []);
    assert(result.success);
    const table = result.data.document.blocks?.[1];
    assert(table?.type === 'table');
    expect(table.rows.slice(-2)).toMatchObject([
      [{ text: "Intitulé de l'action" }, { text: 'Rénovation' }],
      [{ text: "Description de l'action" }, { text: 'Rénover les écoles' }],
    ]);
    expect(calls).toBe(0);
  });

  it('conserve les sous-actions après un titre qui ressemble à la section C en haut de page', async () => {
    const document = buildDocument('pdf', [
      ocrPage(0, [
        ['B. Fiches actions'],
        ['Axe', '1'],
        ["Intitulé de l'action", 'Rénovation'],
        ['Sous-actions (facultatif)', ''],
        ['Intitulé de la sous-action', 'Date de fin'],
      ]),
      ocrPage(1, [
        ['C. Exemple de déploiement', ''],
        ['Suivre les travaux', '2029'],
      ]),
    ]);
    const { result, calls } = await readPdf(document, [
      {
        type: 'table',
        rows: [
          [[0], []],
          [[1], [2]],
        ],
      },
    ]);
    assert(result.success, JSON.stringify(result));
    const table = result.data.document.blocks?.[1];
    assert(table?.type === 'table');
    expect(table.rows.slice(-2)).toMatchObject([
      [{ text: 'C. Exemple de déploiement' }, { text: '' }],
      [{ text: 'Suivre les travaux' }, { text: '2029' }],
    ]);
    expect(calls).toBe(1);
  });

  it.each([false, true])(
    'respecte la limite reconstruite après des sous-actions ambiguës (nouvelle fiche %s)',
    async (nouvelleFiche) => {
      const rows = [
        ['B. Fiches actions'],
        ['Axe', '1'],
        ["Intitulé de l'action", 'Rénovation'],
        ['Sous-actions (facultatif)'],
        ['Intitulé de la sous-action', 'Date de fin'],
        ['Axe', nouvelleFiche ? '2' : 'après validation'],
        [
          "Intitulé de l'action",
          nouvelleFiche ? 'Mobilité' : 'après notification',
        ],
      ];
      const document = buildDocument('pdf', [ocrPage(0, rows)]);
      let id = 0;
      const [heading, ...fields] = rows.map((row) => row.map(() => [id++]));
      const tables = nouvelleFiche
        ? [fields.slice(0, 4), fields.slice(4)]
        : [fields];
      const { result, calls } = await readPdf(document, [
        { type: 'paragraph', fragments: heading[0] },
        ...tables.map((rows) => ({ type: 'table', rows })),
      ]);
      assert(result.success, JSON.stringify(result));
      expect(calls).toBe(1);
      const blocks = result.data.document.blocks?.filter(
        (block) => block.type === 'table'
      );
      expect(blocks?.map((block) => block.rows.length)).toEqual(
        nouvelleFiche ? [4, 2] : [6]
      );
    }
  );

  it.each([false, true])(
    'conserve un axe fusionné sur deux lignes et reconstruit uniquement la grille ambiguë (bord décalé %s)',
    async (decale) => {
      const document = buildDocument('pdf', [
        buildPage(0, [{ text: 'Axe 1' }], {
          cellRectangles: [
            [0, decale ? 5 : 0, 10, 20],
            [10, 10, 20, 20],
            [10, 0, 20, 10],
            [20, 10, 30, 20],
            [20, 0, 30, 10],
            [30, 10, 40, 20],
            [30, 0, 40, 10],
          ],
          fragments: [
            {
              text: 'Axe 1',
              links: [],
              location: { pageIndex: 0, rect: [1, 12, 9, 18] },
            },
            {
              text: 'Isolation',
              links: [],
              location: { pageIndex: 0, rect: [11, 12, 19, 18] },
            },
            {
              text: 'Chauffage',
              links: [],
              location: { pageIndex: 0, rect: [11, 2, 19, 8] },
            },
          ],
        }),
      ]);
      const { result, calls } = await readPdf(document, [
        {
          type: 'table',
          rows: [
            [[0], [1], [], []],
            [[0], [2], [], []],
          ],
        },
      ]);
      assert(result.success, JSON.stringify(result));
      expect(calls).toBe(decale ? 1 : 0);
      const table = result.data.document.blocks?.[0];
      assert(table?.type === 'table');
      expect(table.rows[1][0]).toBe(table.rows[0][0]);
      expect(table.rows[1][1].text).toBe('Chauffage');
    }
  );

  it.each([false, true])(
    'rattache une annotation OCR au tableau avant le titre suivant, déplacement vers une autre page : %s',
    async (moveToAnotherPage) => {
      const target =
        'https://app.territoiresentransitions.fr/collectivite/1/plans/fiches/123';
      const document = buildDocument('pdf', [
        buildPage(0, [{ text: 'Fiche existante\nB. Fiches' }], {
          source: 'ocr',
          fragments: ['Fiche existante', 'B. Fiches'].map(
            (text, lineIndex) => ({
              text,
              links: [],
              location: { pageIndex: 0, lineIndex },
            })
          ),
          links: [
            {
              text: '',
              target,
              kind: 'hyperlink',
              location: { pageIndex: 0, rect: [100, 500, 300, 512] },
            },
          ],
        }),
        buildPage(1, [{ text: 'Autre fiche' }], {
          source: 'ocr',
          fragments: [
            {
              text: 'Autre fiche',
              links: [],
              location: { pageIndex: 1, lineIndex: 0 },
            },
          ],
        }),
      ]);
      const { result } = await readPdf(document, [
        [
          { type: 'table', rows: [[moveToAnotherPage ? [0] : [0, 2]]] },
          { type: 'paragraph', fragments: [1] },
        ],
        [{ type: 'table', rows: [[[], [0]]] }],
      ]);
      if (moveToAnotherPage) {
        expect(result).toMatchObject({
          success: false,
          error: [{ code: 'INVALID_ELECTRIFICATION_PDF_LAYOUT' }],
        });
        return;
      }
      assert(result.success, JSON.stringify(result));
      expect(result.data.document.blocks?.[2]).toMatchObject({
        location: { pageIndex: 1, tableIndex: 1 },
        rows: [
          [{ text: '', location: { pageIndex: 1 } }, { text: 'Autre fiche' }],
        ],
      });
      expect(result.data.document.blocks?.[0]).toMatchObject({
        type: 'table',
        rows: [
          [
            {
              text: 'Fiche existante\n',
              links: [{ target, kind: 'hyperlink' }],
            },
          ],
        ],
      });
    }
  );

  it.each(['text', 'ocr'] as const)(
    'conserve un zéro et retire la pagination explicite du PDF %s',
    async (source) => {
      const document = buildDocument('pdf', [
        buildPage(0, [{ text: '0' }], {
          height: 1000,
          source,
          fragments: [
            {
              text: '0',
              links: [],
              location:
                source === 'text'
                  ? { pageIndex: 0, rect: [100, 30, 130, 42] }
                  : { pageIndex: 0, lineIndex: 0, col: 1 },
            },
            {
              text: '1/1',
              links: [],
              location:
                source === 'text'
                  ? { pageIndex: 0, rect: [250, 10, 270, 22] }
                  : { pageIndex: 0, lineIndex: 1 },
            },
          ],
        }),
      ]);
      const { result } = await readPdf(document, [
        { type: 'table', rows: [[[0]]] },
      ]);
      assert(result.success, JSON.stringify(result));
      expect(result.data.document.blocks).toMatchObject([
        { type: 'table', rows: [[{ text: '0' }]] },
      ]);
    }
  );

  it('recompose une URL native coupée en fragments sans conserver de lien tronqué', async () => {
    const target =
      'https://app.territoiresentransitions.fr/collectivite/1/plans/fiches/123';
    const location = { pageIndex: 0, lineIndex: 0 };
    const document = buildDocument('pdf', [
      buildPage(0, [{ text: target }], {
        links: DocumentLinksRules.textLinks(target, location),
        fragments: [
          {
            text: 'https://app.',
            location: { ...location, rect: [0, 100, 100, 112] },
            links: DocumentLinksRules.textLinks('https://app.', location),
          },
          {
            text: target.slice('https://app.'.length),
            location: { ...location, rect: [100, 100, 300, 112] },
            links: [],
          },
        ],
      }),
    ]);
    const { result } = await readPdf(document, [
      { type: 'paragraph', fragments: [0, 1] },
    ]);
    assert(result.success, JSON.stringify(result));
    expect(result.data.document.blocks).toMatchObject([
      { text: target, links: [{ target, kind: 'text' }] },
    ]);
  });

  it.each([
    'omis',
    'inventé',
    'réutilisé',
    'hors tableau',
    'déplacé avant A',
  ] as const)(
    'refuse un fragment PDF %s sans accepter une extraction partielle',
    async (kind) => {
      const pdf = buildElectrificationPdfFixture();
      const read = await readDocument({
        buffer: pdf.buffer,
        mimeType: 'application/pdf',
      });
      assert(read.success);
      const repository = new FakeLlmRepository();
      const complete = vi
        .spyOn(repository, 'complete')
        .mockImplementation(async (request) => {
          const layout = pdf.layout(JSON.parse(request.prompt).fragments);
          const table = layout.blocks[1];
          assert(table?.rows);
          const last = table.rows[0];
          assert(last);
          if (kind === 'omis') last[3] = [];
          if (kind === 'inventé') last[3] = [999999];
          if (kind === 'réutilisé') last[3] = [...last[2], ...last[3]];
          if (kind === 'hors tableau') {
            layout.blocks.push({ type: 'paragraph', fragments: last[3] });
            last[3] = [];
          }
          if (kind === 'déplacé avant A') {
            layout.blocks.unshift({ type: 'paragraph', fragments: last[3] });
            last[3] = [];
          }
          return success({
            completed: true,
            text: JSON.stringify(layout),
            usage: emptyTokenUsage(),
          });
        });
      const result = await InterpretElectrificationValues.run({
        document: read.data,
        catalogue: electrificationCatalogueFixture,
        llm: new LlmService(repository),
      });
      expect(result).toMatchObject({
        success: false,
        error: expect.arrayContaining([
          expect.objectContaining({
            code: 'INVALID_ELECTRIFICATION_PDF_LAYOUT',
          }),
        ]),
      });
      expect(complete).toHaveBeenCalledOnce();
    }
  );

  it.each(['page vide', 'pagination seule', 'échec OCR'] as const)(
    'refuse une lecture PDF incomplète (%s) avant la reconstruction',
    async (kind) => {
      const pdf = buildElectrificationPdfFixture();
      const read = await readDocument({
        buffer: pdf.buffer,
        mimeType: 'application/pdf',
      });
      assert(read.success);
      if (kind === 'page vide') read.data.pages[1].source = 'empty';
      else if (kind === 'pagination seule') {
        read.data.pages[1] = buildPage(1, [{ text: 'Page 2 sur 2' }], {
          height: 1000,
          source: 'text',
          fragments: [
            {
              text: 'Page 2 sur 2',
              links: [],
              location: { pageIndex: 1, rect: [200, 10, 250, 22] },
            },
          ],
        });
      } else
        read.data.ocrFailures.push({
          pageIndex: 1,
          reason: 'transcription impossible',
        });
      const repository = new FakeLlmRepository();
      const complete = vi.spyOn(repository, 'complete');
      const result = await InterpretElectrificationValues.run({
        document: read.data,
        catalogue: electrificationCatalogueFixture,
        llm: new LlmService(repository),
      });
      expect(result).toMatchObject({
        success: false,
        error: [
          kind === 'pagination seule'
            ? {
                code: 'ELECTRIFICATION_PDF_PAGE_NUMBER_ONLY',
                location: 'Page 2',
              }
            : kind === 'échec OCR'
            ? {
                code: 'ELECTRIFICATION_DOCUMENT_OCR_FAILED',
                kind: 'processing-error',
                location: 'Page 2',
              }
            : { code: 'INCOMPLETE_ELECTRIFICATION_PDF', location: 'Page 2' },
        ],
      });
      expect(complete).not.toHaveBeenCalled();
    }
  );

  it("lit la ponctuation, les périodes et l'avancement sans appel IA", async () => {
    const isoDate = '2026-10-20T08:30:00.000Z';
    const read = await readDocument({
      buffer: await buildElectrificationDocument({
        fields: {
          'Date de début prévisionnelle': isoDate,
          'Partenaire(s) (parties prenantes) (facultatif)':
            'Agence locale de l’énergie\net du climat ; ADEME',
          "État d'avancement au moment de la signature": '50 %',
          'Date de fin prévisionnelle': 'févr. 2028',
        },
        sousActions: [{ titre: 'Préparer les travaux', dateFin: 'S1 2028' }],
      }),
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    assert(read.success);
    for (const block of read.data.blocks ?? []) {
      if (block.type !== 'table') continue;
      for (const row of block.rows) {
        if (row[0].text === "Intitulé de l'action")
          row[0].text = 'INTITULÉ DE L`ACTION :';
      }
    }

    const extracted = ExtractElectrificationPlan.run({
      document: read.data,
      catalogue: electrificationCatalogueFixture,
    });
    assert(extracted.success, JSON.stringify(extracted));
    expect(extracted.data.response.fiches[0]).toMatchObject({
      champs: {
        titre: 'Action synthétique',
        statut: 'En cours',
        dateDebut: '2026-10-20',
        dateFin: '2028-02-29',
      },
      sousActions: [{ champs: { dateFin: '2028-06-30' } }],
    });
    expect(extracted.data.warnings.map((issue) => issue.code)).toEqual([
      'INTERPRETED_ELECTRIFICATION_LABEL',
      'REVIEW_ELECTRIFICATION_NAMES',
      'INTERPRETED_ELECTRIFICATION_STATUS',
    ]);
    const pdf = ExtractElectrificationPlan.run({
      document: { ...read.data, kind: 'pdf' },
      catalogue: electrificationCatalogueFixture,
    });
    assert(pdf.success, JSON.stringify(pdf));
    expect(pdf.data.response.fiches[0].champs.partenaires).toEqual([
      'Agence locale de l’énergie et du climat',
      'ADEME',
    ]);
    expect(extracted.data.sources).toContainEqual(
      expect.objectContaining({ text: isoDate })
    );
  });
});
