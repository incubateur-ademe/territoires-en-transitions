import { ElectrificationDocumentLabels as Labels } from './electrification-document-labels.rules';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';
import {
  electrificationDocumentFormats,
  ElectrificationDocumentFormat,
} from '@tet/backend/plans/plans/electrification/config/electrification-document-formats.config';
import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { ElectrificationImportLocations as Locations } from '../electrification-import-locations';
import { DocumentValues as Values } from '../../pipeline/document/document-values.rules';
import { ElectrificationDocumentSource as Source } from './electrification-extraction.schema';
import { ElectrificationIndicateurCells } from './electrification-indicateur-cells.types';

/** Adapte la grille Word d'un format reconnu vers les cellules du lecteur commun. */
export class ElectrificationIndicateursTableAdapter {
  private constructor(
    readonly documentFormat: ElectrificationDocumentFormat,
    private readonly indices: number[],
    private readonly width: number
  ) {}

  static fromHeader(
    row: Source[],
    context?: ElectrificationValueContext
  ): ElectrificationIndicateursTableAdapter | null {
    const cells = row.flatMap((cell, index) =>
      row.findIndex((item) => item.id === cell.id) === index
        ? [{ cell, index }]
        : []
    );
    let match: ElectrificationIndicateursTableAdapter | null = null;
    for (const format of Object.values(electrificationDocumentFormats)) {
      const labels = format.indicateurs.columns.map(({ label }) => label);
      if (labels.length !== cells.length) continue;
      const detected = cells.map(({ cell }) =>
        Labels.read(cell, labels, context)
      );
      const indices = labels.map(
        (label) => cells[detected.indexOf(label)]?.index
      );
      if (indices.every((index) => index !== undefined)) {
        if (match) return null;
        match = new ElectrificationIndicateursTableAdapter(
          format,
          indices,
          row.length
        );
      }
    }
    return match;
  }

  private get format() {
    return this.documentFormat.indicateurs;
  }

  read(
    row: Source[],
    actionLocation: string,
    indicatorIndex: number
  ): ElectrificationIndicateurCells | null {
    const cells = this.readCells(row);
    if (!cells) return null;
    const { fields } = electrificationIndicateursDocument;
    const location = Locations.field(
      actionLocation,
      Locations.entity(
        'indicateur',
        Values.text(cells.titre, fields.titre.placeholder) ||
          cells.reference.text.trim(),
        `n°${indicatorIndex}`
      )
    );
    for (const { field, label } of this.format.columns) {
      const cell = cells[field];
      if (cell)
        cells[field] = { ...cell, location: Locations.field(location, label) };
    }
    return cells;
  }

  private readCells(row: Source[]): ElectrificationIndicateurCells | null {
    if (row.length !== this.width) return null;
    const selected = this.indices.map((index) => row[index]);
    if (selected.some((cell) => !cell)) return null;
    const fields: Partial<ElectrificationIndicateurCells> = {};
    this.format.columns.forEach(({ field }, index) => {
      fields[field] = selected[index];
    });
    const { reference, titre, resultat, objectif, objectifComplementaire } =
      fields;
    if (!reference || !titre || !resultat || !objectif) return null;
    const mergedTitle = reference.id === titre.id;
    if (mergedTitle && !this.format.allowMergedReferenceAndTitle) return null;
    const expectedIds = new Set(selected.map((cell) => cell.id));
    if (
      expectedIds.size !== selected.length - Number(mergedTitle) ||
      row.some((cell) => !expectedIds.has(cell.id))
    )
      return null;
    return {
      reference: this.withoutPlaceholder(reference),
      titre: this.withoutPlaceholder(titre),
      resultat,
      objectif,
      objectifComplementaire,
    };
  }

  private withoutPlaceholder(cell: Source): Source {
    if (cell.links.length) return cell;
    const placeholders = Object.values(this.format.placeholders).flat();
    return Values.text(cell, placeholders) === null
      ? { ...cell, text: '' }
      : cell;
  }
}
