import {
  toPcaetDiagnosticExport,
  type PcaetDiagnosticExport,
} from '@tet/domain/demarches';
import { Workbook } from 'exceljs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exportDiagnosticXLSX } from '../build-workbooks/export-diagnostic.xlsx';
import {
  diagnostic,
  nonApplicable,
  second,
} from './parse-diagnostic.test-fixture';
import { parseDiagnosticXLSX } from './parse-diagnostic.xlsx';

/** Relit un classeur avec les thématiques du diagnostic témoin. */
const parse = (buffer: Buffer) =>
  parseDiagnosticXLSX(buffer, {
    thematiques: diagnostic.vulnerabilite.thematiques,
  });

const toBuffer = async (workbook: Workbook) =>
  Buffer.from(await workbook.xlsx.writeBuffer());

/** Le classeur du diagnostic témoin, une cellule remplacée. */
const renderWithCell = async (
  sheet: string,
  address: string,
  value: string
) => {
  const workbook = new Workbook();
  await workbook.xlsx.load(
    (await exportDiagnosticXLSX(
      toPcaetDiagnosticExport(diagnostic)
    )) as unknown as ArrayBuffer
  );
  const worksheet = workbook.getWorksheet(sheet);
  if (!worksheet) throw new Error(`Onglet « ${sheet} » absent`);
  worksheet.getCell(address).value = value;
  return toBuffer(workbook);
};

describe('parseDiagnosticXLSX', () => {
  // Le témoin doit avoir de quoi tromper le parseur : sans cela, les tests
  // d'aller-retour passent sur un classeur presque vide.
  it('le diagnostic témoin couvre les formes de valeurs', () => {
    const { indicateurs } = toPcaetDiagnosticExport(diagnostic);
    const valeurs = indicateurs.flatMap((indicateur) => indicateur.valeurs);

    expect(indicateurs.length).toBeGreaterThan(80);
    expect(valeurs.length).toBeGreaterThan(100);
    expect([...new Set(valeurs.map(({ annee }) => annee))].sort()).toEqual([
      2015, 2018, 2021, 2030, 2050,
    ]);
    // Résultat seul, objectif seul, les deux ; décimales, négatifs, zéros.
    expect(valeurs).toContainEqual(
      expect.objectContaining({ resultat: null, objectif: expect.any(Number) })
    );
    expect(valeurs).toContainEqual(
      expect.objectContaining({ resultat: expect.any(Number), objectif: null })
    );
    expect(valeurs.some(({ resultat }) => (resultat ?? 0) < 0)).toBe(true);
    expect(
      valeurs.some(({ objectif }) => objectif !== null && objectif % 1 !== 0)
    ).toBe(true);
    expect(valeurs).toContainEqual({ annee: 2018, resultat: 0, objectif: 0 });
    // Les valeurs du total et du non-applicable ne sont pas exportées.
    expect(valeurs).not.toContainEqual(
      expect.objectContaining({ resultat: 999 })
    );
    expect(valeurs).not.toContainEqual(
      expect.objectContaining({ resultat: 42 })
    );
  });

  // `parse-diagnostic.legacy.xlsx` est le classeur du diagnostic témoin rendu
  // par le code de 5ccc70c1e5, celui qui a figé les classeurs que la reprise
  // relit : la preuve que le parseur lit les vrais classeurs, et pas seulement
  // ceux du rendu actuel.
  it("relit un classeur rendu par l'ancien code", async () => {
    const legacy = await readFile(
      join(__dirname, 'parse-diagnostic.legacy.xlsx')
    );

    expect(await parse(legacy)).toEqual(toPcaetDiagnosticExport(diagnostic));
  });

  it('retrouve les données dont le classeur a été rendu', async () => {
    const data = toPcaetDiagnosticExport(diagnostic);

    const parsed = await parse(await exportDiagnosticXLSX(data));

    expect(parsed).toEqual(data);
    // Le cas témoin a bien de quoi se tromper.
    expect(parsed.indicateurs.length).toBeGreaterThan(80);
    expect(
      parsed.indicateurs.find((i) => i.identifiant === nonApplicable)
    ).toMatchObject({ applicable: false, valeurs: [] });
    expect(
      parsed.indicateurs.find((i) => i.identifiant === second)?.valeurs
    ).toEqual([{ annee: 2018, resultat: 0, objectif: 0 }]);
  });

  it("refuse une catégorie qui n'est pas celle de l'écran", async () => {
    await expect(
      parse(await renderWithCell('Indicateurs', 'C2', 'Autre'))
    ).rejects.toThrow(/catégorie « Autre »/);
  });

  it('refuse un niveau de vulnérabilité inconnu', async () => {
    await expect(
      parse(await renderWithCell('Vulnérabilité', 'C2', 'Extrême'))
    ).rejects.toThrow(/niveau « Extrême » inconnu/);
  });

  it('reprend le code du socle et refuse une thématique inconnue de la démarche', async () => {
    const { vulnerabilite } = await parse(
      await exportDiagnosticXLSX(toPcaetDiagnosticExport(diagnostic))
    );
    expect(
      vulnerabilite.map(({ code, thematique, sousThematique }) => [
        code,
        thematique,
        sousThematique,
      ])
    ).toEqual([
      ['ressource_eau', 'Ressource en eau', null],
      ['risques_naturels', 'Risques naturels', null],
      [null, 'Risques naturels', 'Inondations'],
      [null, 'Tourisme', null],
    ]);

    await expect(
      parse(await renderWithCell('Vulnérabilité', 'A2', 'Ressource en air'))
    ).rejects.toThrow(/thématique « Ressource en air » inconnue/);
  });

  it('refuse une cellule renseignée au-delà du dernier en-tête', async () => {
    await expect(
      parse(await renderWithCell('Indicateurs', 'AZ2', 'x'))
    ).rejects.toThrow(/Ligne 2 de « Indicateurs » : cellule renseignée hors/);
    await expect(
      parse(await renderWithCell('Vulnérabilité', 'Z2', 'x'))
    ).rejects.toThrow(/Ligne 2 de « Vulnérabilité » : cellule renseignée hors/);
  });

  it('refuse deux colonnes pour la même année et le même type', async () => {
    const workbook = new Workbook();
    await workbook.xlsx.load(
      (await exportDiagnosticXLSX(
        toPcaetDiagnosticExport(diagnostic)
      )) as unknown as ArrayBuffer
    );
    const header = workbook.getWorksheet('Indicateurs')?.getRow(1);
    if (!header) throw new Error('Onglet « Indicateurs » absent');
    const resultats = (header.values as unknown[]).flatMap((value, column) =>
      typeof value === 'string' && value.endsWith(' Résultat') ? [column] : []
    );
    expect(resultats.length).toBeGreaterThan(1);
    header.getCell(resultats[1]).value = header.getCell(resultats[0]).value;

    await expect(parse(await toBuffer(workbook))).rejects.toThrow(
      /Colonne en double dans « Indicateurs »/
    );
  });

  it('refuse un classeur qui ne suit pas la mise en page', async () => {
    const workbook = new Workbook();
    workbook.addWorksheet('Feuille 1').addRow(['Identifiant']);

    await expect(parse(await toBuffer(workbook))).rejects.toThrow(
      /Onglets inattendus/
    );
  });

  it('lit un classeur sans valeur ni vulnérabilité', async () => {
    const empty: PcaetDiagnosticExport = {
      version: 1,
      indicateurs: [],
      vulnerabilite: [],
    };
    expect(await parse(await exportDiagnosticXLSX(empty))).toEqual(empty);
  });
});
