import { Workbook, type Worksheet } from 'exceljs';
import { describe, expect, it } from 'vitest';
import { ExclusionReasonEnum } from './export-dossiers.rules';
import {
  makeDepot,
  makeIndicateur,
  makeLigne,
} from './export-dossiers.test-fixture';
import { exportDossiersXLSX } from './export-dossiers.xlsx';

const load = async (buffer: Buffer) => {
  const workbook = new Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return workbook;
};

const rows = (worksheet: Worksheet): unknown[][] => {
  const values: unknown[][] = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    values.push((row.values as unknown[]).slice(1));
  });
  return values;
};

const DATE = new Date('2026-12-07T09:30:00Z');

describe('exportDossiersXLSX', () => {
  it('un onglet par onglet de l’écran, encadré par Périmètre, Comparaison de données et Vulnérabilité', async () => {
    const workbook = await load(
      await exportDossiersXLSX({
        date: DATE,
        filters: [],
        included: [],
        excluded: [],
        warnings: [],
      })
    );
    expect(workbook.worksheets.map(({ name }) => name)).toEqual([
      'Périmètre',
      'Émissions GES',
      'Polluants atmosphériques',
      'Séquestration carbone',
      'Consommation énergétique finale',
      'Énergies renouvelables',
      'Comparaison de données',
      'Vulnérabilité',
    ]);
  });

  it('se somme : une ligne par collectivité, vide ≠ 0, non applicable à part', async () => {
    const indicateur = (
      valeurs: {
        annee: number;
        resultat: number | null;
        objectif: number | null;
      }[],
      applicable = true
    ) => makeIndicateur({ valeurs, applicable });
    const workbook = await load(
      await exportDossiersXLSX({
        date: DATE,
        filters: ['Statuts : Adopté'],
        included: [
          makeDepot({
            nom: 'CA Alpha',
            collectiviteId: 1,
            indicateurs: [
              indicateur([
                { annee: 2021, resultat: 0, objectif: null },
                { annee: 2030, resultat: null, objectif: 80 },
              ]),
            ],
          }),
          makeDepot({
            nom: 'CA Beta',
            collectiviteId: 2,
            indicateurs: [indicateur([], false)],
          }),
        ],
        excluded: [
          {
            ligne: makeLigne({ nom: 'CC Gamma', demarcheId: null }),
            reason: ExclusionReasonEnum.AUCUN_DEPOT,
          },
        ],
        warnings: [],
      })
    );

    const ges = rows(workbook.getWorksheet('Émissions GES') as Worksheet);
    // Ni section ni groupe dans cet onglet : pas de colonne.
    expect(ges[0]).toEqual([
      'Collectivité',
      'SIREN',
      'Département',
      'Dépôt',
      'Statut',
      'Données',
      'Ligne',
      'ID indicateur',
      'Unité',
      'Année de référence',
      'Valeur de référence',
      'Objectif 2030',
      'Objectif 2036',
      'Objectif 2050',
      'Non applicable',
    ]);
    expect(
      ges.slice(1).map((row) => row.slice(0, 1).concat(row.slice(6)))
    ).toEqual([
      // Un résultat nul est une valeur, et non une cellule vide.
      ['CA Alpha', 'Résidentiel', 'cae_1.c', 'kteq CO2', 2021, 0, 80],
      [
        'CA Beta',
        'Résidentiel',
        'cae_1.c',
        'kteq CO2',
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        'Oui',
      ],
    ]);

    const donnees = rows(workbook.getWorksheet('Comparaison de données') as Worksheet);
    expect(donnees.slice(1).map((row) => [row[0], ...row.slice(12)])).toEqual([
      ['CA Alpha', undefined, 2021, 'Résultat', 0],
      ['CA Alpha', undefined, 2030, 'Objectif', 80],
      ['CA Beta', 'Oui'],
    ]);

    const perimetre = rows(workbook.getWorksheet('Périmètre') as Worksheet).map(
      (row) => row.join(' | ')
    );
    expect(perimetre).toEqual(
      expect.arrayContaining([
        'Statuts : Adopté',
        'Dépôts exportés (2)',
        'Dossiers non exportés (1)',
        expect.stringMatching(
          /^CC Gamma \| 54 \| PCAET \| Adopté \| Aucun dépôt$/
        ),
        'Aucune alerte',
      ])
    );
  });

  it('ajoute section et groupe à l’onglet qui en a', async () => {
    const workbook = await load(
      await exportDossiersXLSX({
        date: DATE,
        filters: [],
        included: [
          makeDepot({
            indicateurs: [
              makeIndicateur({
                identifiant: 'cae_3.ag',
                label: 'Biomasse solide',
                volet: 'Énergies renouvelables',
                section: "Production d'énergie",
                table: 'Chaleur',
              }),
            ],
          }),
        ],
        excluded: [],
        warnings: [],
      })
    );
    const [enTete, ligne] = rows(
      workbook.getWorksheet('Énergies renouvelables') as Worksheet
    );
    expect(enTete.slice(6, 9)).toEqual(['Section', 'Groupe', 'Ligne']);
    expect(ligne.slice(6, 9)).toEqual([
      "Production d'énergie",
      'Chaleur',
      'Biomasse solide',
    ]);
  });
});
