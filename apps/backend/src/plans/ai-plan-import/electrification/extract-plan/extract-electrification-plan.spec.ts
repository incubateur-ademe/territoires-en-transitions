import { electrificationCatalogueFixture } from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-data.test-fixture';
import assert from 'node:assert';
import { describe, expect, it } from 'vitest';
import { readDocument } from '../../pipeline/read-document/read-document';
import { buildElectrificationDocument } from './__fixtures__/electrification-document.test-fixture';
import { ExtractElectrificationPlan } from './extract-electrification-plan';

describe('ExtractElectrificationPlan', () => {
  it('accepte les variantes communes de libellés et dates sans interprétation IA', async () => {
    const isoDate = '2026-10-20T08:30:00.000Z';
    const read = await readDocument({
      buffer: await buildElectrificationDocument({
        fields: {
          'Date de début prévisionnelle': isoDate,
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
          row[0].text = 'INTITULÉ DE L`ACTION';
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
        dateDebut: '2026-10-20',
        dateFin: '2028-02-29',
      },
      sousActions: [{ champs: { dateFin: '2028-06-30' } }],
    });
    expect(extracted.data.warnings).toEqual([]);
    expect(extracted.data.sources).toContainEqual(
      expect.objectContaining({ text: isoDate })
    );
  });
});
