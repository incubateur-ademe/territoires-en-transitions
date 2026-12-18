import { failure, Result, success } from '@tet/backend/utils/result.type';
import { DocumentLabels } from './document-labels.rules';
import { DocumentValues } from './document-values.rules';

/** Lit les déclarations de type et d'unité présentes dans un document. */
export class DocumentIndicateurMetadata {
  static readTitle(
    title: string | null,
    unitLabel: string
  ): { declaredBoolean: boolean; units: (string | null)[] } {
    const annotations = [...(title ?? '').matchAll(/\(([^()]*)\)/g)].map(
      (match) => match[1].trim()
    );
    const declaredBoolean = annotations.some((annotation) => {
      const alternatives = annotation
        .split('/')
        .map((value) => DocumentValues.boolean(value));
      return (
        alternatives.length === 2 &&
        alternatives.includes(true) &&
        alternatives.includes(false)
      );
    });
    const units = annotations.map((annotation) =>
      this.readUnit(annotation, unitLabel)
    );
    return { declaredBoolean, units };
  }

  private static readUnit(annotation: string, label: string): string | null {
    const separator = annotation.indexOf(':');
    if (
      separator < 0 ||
      DocumentLabels.normalize(annotation.slice(0, separator)) !==
        DocumentLabels.normalize(label)
    )
      return null;
    return annotation.slice(separator + 1).trim() || null;
  }

  /** Retire uniquement la déclaration explicite déjà lue, jamais une précision du titre. */
  static withoutUnit(title: string, label: string, unit: string): string {
    const cleaned = title.replace(
      /\(([^()]+)\)/gu,
      (annotation, content: string) =>
        this.readUnit(content, label) === unit ? '' : annotation
    );
    return cleaned.replace(/\s+/gu, ' ').trim() || title;
  }

  /** Compare les unités telles quelles, sans conversion ni normalisation. */
  static resolveUnit(
    units: readonly (string | null)[]
  ): Result<string | null, string[]> {
    const distinctUnits = [...new Set(units.filter((unit) => unit !== null))];
    return distinctUnits.length > 1
      ? failure(distinctUnits)
      : success(distinctUnits[0] ?? null);
  }
}
