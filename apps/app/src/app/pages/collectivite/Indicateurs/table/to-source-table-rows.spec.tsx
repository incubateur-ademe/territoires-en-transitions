import { appLabels } from '@/app/labels/catalog';
import { IndicateurPeriodes } from '@tet/domain/indicateurs';
import { describe, expect, it, vi } from 'vitest';
import type { IndicateurTableSource } from './prepare-indicateur-table-data';
import { toSourceTableRows } from './to-source-table-rows';

const PERIODE = IndicateurPeriodes.fromYear(2022);

const toSource = (source: string): IndicateurTableSource =>
  ({
    key: source,
    source: { source, libelle: source, metadonnees: [], valeurs: [] },
    resultats: { source, libelle: source, metadonnees: [], valeurs: [] },
  } as unknown as IndicateurTableSource);

const toRows = (source: string) =>
  toSourceTableRows({
    sources: [toSource(source)],
    periodicite: 'annuelle',
    onSave: vi.fn(),
  });

describe('toSourceTableRows : case sans valeur', () => {
  it('affiche un tiret pour une source autre que la collectivité, au lieu de « Donnée indisponible »', () => {
    const [row] = toRows('atmo');

    expect(row.cellOf(PERIODE)).toMatchObject({
      kind: 'valeurs',
      emptyLabel: appLabels.indicateurValeurSourceAbsente,
    });
    expect(appLabels.indicateurValeurSourceAbsente).toBe('-');
  });

  it('garde le libellé habituel pour la collectivité', () => {
    const [row] = toRows('collectivite');

    expect(row.cellOf(PERIODE)).toMatchObject({
      emptyLabel: appLabels.indicateurValeurAbsente,
    });
  });
});
