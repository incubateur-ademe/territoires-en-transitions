import { electrificationCatalogueFixture } from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.test-fixture';
import assert from 'node:assert';
import { describe, expect, it, vi } from 'vitest';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { FakeLlmRepository } from '@tet/backend/utils/llm/repositories/fake/fake-llm.repository';
import { emptyTokenUsage } from '@tet/backend/utils/llm/token-usage';
import { success } from '@tet/backend/utils/result.type';
import { readDocument } from '../../pipeline/read-document/read-document';
import {
  buildElectrificationDocument,
  buildElectrificationPdfFixture,
} from './__fixtures__/electrification-document.test-fixture';
import { ExtractElectrificationPlan } from './extract-electrification-plan';
import { InterpretElectrificationValues } from './interpret-electrification-values';
import { ReadElectrificationPdf } from './read-electrification-pdf';
import {
  buildDocument,
  buildPage,
} from '../../pipeline/document/document-page';
import { DocumentLinksRules } from '../../pipeline/document/document-links.rules';

describe('ExtractElectrificationPlan', () => {
  it.each([false, true])(
    'rattache une annotation OCR au tableau avant le titre suivant, déplacement vers une autre page : %s',
    async (moveToAnotherPage) => {
      const target =
        'https://app.territoiresentransitions.fr/collectivite/1/plans/fiches/123';
      const document = buildDocument('pdf', [
        buildPage(0, [{ text: 'Fiche existante\nC. Exemples' }], {
          source: 'ocr',
          fragments: ['Fiche existante', 'C. Exemples'].map(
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
      const repository = new FakeLlmRepository();
      vi.spyOn(repository, 'complete').mockResolvedValue(
        success({
          completed: true,
          text: JSON.stringify({
            blocks: [
              { type: 'table', rows: [[moveToAnotherPage ? [0] : [0, 2]]] },
              { type: 'paragraph', fragments: [1] },
              { type: 'table', rows: [[moveToAnotherPage ? [3, 2] : [3]]] },
            ],
          }),
          usage: emptyTokenUsage(),
        })
      );
      const result = await ReadElectrificationPdf.run({
        document,
        llm: new LlmService(repository),
      });
      if (moveToAnotherPage) {
        expect(result).toMatchObject({
          success: false,
          error: [{ code: 'INVALID_ELECTRIFICATION_PDF_LAYOUT' }],
        });
        return;
      }
      assert(result.success, JSON.stringify(result));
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
      const repository = new FakeLlmRepository();
      vi.spyOn(repository, 'complete').mockResolvedValue(
        success({
          completed: true,
          text: JSON.stringify({ blocks: [{ type: 'table', rows: [[[0]]] }] }),
          usage: emptyTokenUsage(),
        })
      );
      const result = await ReadElectrificationPdf.run({
        document,
        llm: new LlmService(repository),
      });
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
    const repository = new FakeLlmRepository();
    vi.spyOn(repository, 'complete').mockResolvedValue(
      success({
        completed: true,
        text: JSON.stringify({
          blocks: [{ type: 'paragraph', fragments: [0, 1] }],
        }),
        usage: emptyTokenUsage(),
      })
    );
    const result = await ReadElectrificationPdf.run({
      document,
      llm: new LlmService(repository),
    });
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
          const table = layout.blocks.at(-1);
          assert(table?.rows);
          const last = table.rows.at(-1);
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

  it.each(['page vide', 'échec OCR'] as const)(
    'refuse une lecture PDF incomplète (%s) avant la reconstruction',
    async (kind) => {
      const pdf = buildElectrificationPdfFixture();
      const read = await readDocument({
        buffer: pdf.buffer,
        mimeType: 'application/pdf',
      });
      assert(read.success);
      if (kind === 'page vide') read.data.pages[1].source = 'empty';
      else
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
        error: [{ code: 'INCOMPLETE_ELECTRIFICATION_PDF' }],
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
