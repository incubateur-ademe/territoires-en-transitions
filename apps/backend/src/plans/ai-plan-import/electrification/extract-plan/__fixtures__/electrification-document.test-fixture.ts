import { Document, Packer, Paragraph, Table, TableCell, TableRow } from 'docx';
import template from './electrification-v4.template.json';
import {
  buildTestPdf,
  TestPdfPage,
} from '../../../pipeline/__fixtures__/build-test-pdf';

/** Une fiche à cheval sur deux pages. Modèle scripté, sans réseau. */
export function buildElectrificationPdfFixture(
  referenceTarget?: string,
  layout: 'texte' | 'grille' | 'mixte' | 'scan' = 'texte'
) {
  const titleEnd = ['', 'synthétique'];
  const indicators = ['Indicateurs de suivi'];
  const pageBreak = layout === 'texte' ? titleEnd : indicators;
  const sections = [
    {
      heading: template.sections[0].heading,
      rows: [
        template.sections[0].rows[0].map((cell) => cell.text),
        ['Axe 1', template.sections[0].rows[1][1].text, 'Oui', '0'],
      ],
    },
    {
      heading: template.sections[1].heading,
      rows: [
        ['Rattachement'],
        ['Axe', '1'],
        [
          "Intitulé de l'action",
          layout === 'texte' ? 'Action PDF' : 'Action PDF synthétique',
        ],
        ...(layout === 'texte' ? [titleEnd] : []),
        ["Description de l'action", 'Rénover les bâtiments du territoire'],
        ['Date de début prévisionnelle', '2026-01-01'],
        ...(referenceTarget
          ? [
              [
                "Code de l'action de référence ou URL de l'action (facultatif)",
                'Fiche existante',
              ],
            ]
          : []),
        ['Sous-actions (facultatif)'],
        ['Intitulé de la sous-action', 'Date de fin'],
        ['Préparer les travaux', '2028-06-30'],
        indicators,
        [
          "Code ou URL de l'indicateur (facultatif)",
          "Intitulé de l'indicateur",
          'Valeur de résultat (avec son année de référence)',
          "Valeur d'objectif à 2030",
        ],
        ['', 'Bâtiments rénovés (unité : nb)', '0 (2026)', '5'],
      ],
    },
  ];
  const thirdFiche = ['Rattachement'];
  if (layout === 'grille') {
    const rows = sections[1].rows;
    // L'intitulé précède l'axe dans les deux premières fiches.
    [rows[1], rows[2]] = [rows[2], rows[1]];
    // Sous-actions et indicateurs déplacés, y compris la colonne de référence vide.
    for (const row of rows.slice(-5)) row.reverse();
    // Une deuxième fiche sans séparateur, puis une troisième en haut de page.
    rows.push(
      ["Intitulé de l'action", 'Suite sur la même page'],
      ['Axe', '1'],
      ['Sous-actions (facultatif)'],
      ['Intitulé de la sous-action', 'Date de fin'],
      ['Pilotage', ''],
      ['Axe', '2029-01-15'],
      ["Intitulé de l'action", '2029-02-15'],
      thirdFiche,
      ["Description de l'action", 'Description de la troisième fiche'],
      ['Axe', '1'],
      ["Intitulé de l'action", 'Nouvelle fiche en haut de page']
    );
  }
  if (layout === 'scan') {
    // L'exemple C reprend le titre B et contient une fiche complète.
    sections.push({
      heading: template.sections[2].heading,
      rows: [
        [template.sections[1].heading],
        ['Axe', '1'],
        ["Intitulé de l'action", 'Exemple à exclure'],
      ],
    });
  }
  const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
  const pages: TestPdfPage[] = [{ kind: 'text', blocks: [], annotations: [] }];
  let y = 780;
  const draw = (text: string, col = 0) => {
    const page = pages.at(-1);
    if (page?.kind !== 'text') throw new Error('Page texte attendue');
    const x = 25 + col * 140;
    page.blocks.push({ text: normalize(text), x, y, size: 2 });
    if (referenceTarget && text === 'Fiche existante') {
      page.annotations ??= [];
      page.annotations.push({
        target: referenceTarget,
        rect: [x, y - 1, x + 40, y + 3],
      });
    }
  };
  for (const section of sections) {
    draw(section.heading);
    y -= 25;
    for (const row of section.rows) {
      if (row === pageBreak || row === thirdFiche) {
        pages.push({ kind: 'text', blocks: [] });
        y = 780;
      }
      if (layout === 'grille' || (layout === 'mixte' && pages.length === 1)) {
        const page = pages.at(-1);
        if (page?.kind === 'text') {
          page.cells ??= [];
          for (const [col] of row.entries())
            page.cells.push([23 + col * 140, y - 5, 140, 25]);
        }
      }
      row.forEach((text, col) => {
        if (text.trim()) draw(text, col);
      });
      y -= 25;
    }
  }
  return {
    buffer: buildTestPdf(pages),
    transcription: sections
      .map((section) =>
        [
          '| ' + section.heading + ' | | | |',
          ...section.rows.map((row) =>
            row.length === 1 ? `| ${row[0]} | |` : `| ${row.join(' | ')} |`
          ),
        ].join('\n')
      )
      .join('\n'),
    layout: (fragments: { id: number; text: string }[]) => {
      const available = [...fragments];
      const ids = (text: string) => {
        if (!text.trim()) return [];
        const index = available.findIndex(
          (fragment) => normalize(fragment.text) === normalize(text)
        );
        if (index < 0) throw new Error(`Fragment de test absent : ${text}`);
        return [available.splice(index, 1)[0].id];
      };
      const split = sections[1].rows.indexOf(pageBreak);
      if (fragments[0]?.text === pageBreak.find(Boolean)) {
        return {
          blocks: [
            {
              type: 'table',
              rows: sections[1].rows.slice(split).map((row) => row.map(ids)),
            },
          ],
        };
      }
      return {
        blocks: sections.flatMap((section) => [
          { type: 'paragraph', fragments: ids(section.heading) },
          {
            type: 'table',
            rows: (section === sections[1]
              ? section.rows.slice(0, split)
              : section.rows
            ).map((row) => row.map(ids)),
          },
        ]),
      };
    },
  };
}

/** Document rempli synthétique ; les libellés viennent du canevas indépendant. */
export async function buildElectrificationDocument({
  fields = {},
  engagements,
  cibleRecharge,
  cibleGaz,
  indicateurs = [],
  sousActions = [],
}: {
  fields?: Record<string, string>;
  engagements?: { libelle: string; cible?: string }[];
  cibleRecharge?: string;
  cibleGaz?: string;
  indicateurs?: {
    titre: string;
    resultat: string;
    objectif?: string;
    reference?: string;
  }[];
  sousActions?: { titre: string; dateFin: string }[];
} = {}): Promise<Buffer> {
  const sections = structuredClone(template.sections);
  const engagementRows = sections[0].rows;
  const selectedEngagements = engagements ?? [
    { libelle: engagementRows[1][1].text, cible: '0' },
  ];
  for (const { libelle, cible = '' } of selectedEngagements) {
    const row = engagementRows.find((cells) =>
      cells.some(({ text }) => text === libelle)
    );
    if (!row) throw new Error(`Engagement absent : ${libelle}`);
    row[row.length - 2].text = 'Oui';
    row[row.length - 1].text = cible;
  }
  if (cibleGaz !== undefined) {
    engagementRows[2][1].text = 'Oui';
    engagementRows[2][2].text = cibleGaz;
  }
  if (cibleRecharge !== undefined) {
    engagementRows[7][2].text = 'Oui';
    engagementRows[7][3].text = cibleRecharge;
  }
  for (const [label, value] of Object.entries({
    Axe: '1',
    "Intitulé de l'action": 'Action synthétique',
    'Budget prévisionnel en € HT (facultatif)': '1000',
    ...fields,
  })) {
    const row = sections[1].rows.find((row) => row[0].text === label);
    if (!row || row.length < 2) throw new Error(`Champ absent : ${label}`);
    row[1].text = value;
  }
  for (const { heading, values } of [
    {
      heading: 'Sous-actions (facultatif)',
      values: sousActions.map(({ titre, dateFin }) => [titre, dateFin]),
    },
    {
      heading: 'Indicateurs de suivi',
      values: indicateurs.map(
        ({ reference = '', titre, resultat, objectif = '' }) => [
          reference,
          titre,
          resultat,
          objectif,
        ]
      ),
    },
  ]) {
    const rows = sections[1].rows;
    const placeholderIndex =
      rows.findIndex((row) => row[0].text === heading) + 2;
    const placeholder = rows[placeholderIndex];
    rows.splice(
      placeholderIndex,
      0,
      ...values.map((value) =>
        placeholder.map((cell, index) => ({ ...cell, text: value[index] }))
      )
    );
  }
  return Packer.toBuffer(
    new Document({
      sections: [
        {
          children: sections.flatMap(({ heading, rows }) => [
            new Paragraph(heading),
            new Table({
              rows: rows.map(
                (cells) =>
                  new TableRow({
                    children: cells.map(
                      (cell) =>
                        new TableCell({
                          ...cell,
                          children: cell.text
                            .split('\n')
                            .map((text) => new Paragraph(text)),
                        })
                    ),
                  })
              ),
            }),
          ]),
        },
      ],
    })
  );
}
