import { electrificationImportLabels as labels } from '@tet/backend/plans/plans/electrification/config/electrification-import.config';

/** Libellés du compte rendu ; les coordonnées originales restent dans le checkpoint. */
export class ElectrificationImportLocations {
  static entity(
    kind: keyof typeof labels.entities,
    title: string | null | undefined,
    fallback?: string
  ): string {
    const label = title?.replace(/\s+/g, ' ').trim();
    const entityLabel = labels.entities[kind];
    return label
      ? `${entityLabel} "${label}"`
      : this.field(entityLabel, fallback);
  }

  static field(location: string, field?: string): string {
    return field ? `${location} > ${field}` : location;
  }

  static axe(
    kind: 'axe' | 'sousAxe',
    numero: string | number | null,
    title: string | null,
    fallback?: string
  ): string {
    const label = [
      ...new Set([numero?.toString(), title].filter(Boolean)),
    ].join(' - ');
    return this.entity(kind, label, fallback);
  }

  static table(index: number): string {
    return `Tableau ${index + 1}`;
  }

  static cell(
    tableLocation: string,
    row: number | undefined,
    column: number | undefined
  ): string {
    return `${tableLocation}, ligne ${row}, cellule ${column}`;
  }
}
