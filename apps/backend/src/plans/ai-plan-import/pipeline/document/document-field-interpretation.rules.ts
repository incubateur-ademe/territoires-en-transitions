import type { DocumentKind } from './document-page';
import { DocumentDates } from './document-dates.rules';
import {
  DocumentFieldContext,
  DocumentFieldInterpretation,
  DocumentFieldRequest,
} from './document-field.schema';
import { DocumentLabels } from './document-labels.rules';
import { DocumentValues } from './document-values.rules';

/** Lit les champs et rejoue les décisions liées à leur cellule originale. */
export class DocumentFieldInterpretationRules {
  static readLabel<
    Request extends Extract<DocumentFieldRequest, { kind: 'label' }>
  >(
    request: Request,
    context?: DocumentFieldContext<Request>
  ): { value: string; interpreted: boolean } | null {
    const { source, labels } = request;
    const normalized = DocumentLabels.normalize(source.text);
    const exact = labels.find(
      (label) => DocumentLabels.normalize(label) === normalized
    );
    if (exact) return { value: exact, interpreted: false };
    if (normalized.endsWith(':')) {
      const key = normalized.slice(0, -1).trimEnd();
      const matches = labels.filter(
        (label) => DocumentLabels.normalize(label) === key
      );
      if (matches.length === 1) return { value: matches[0], interpreted: true };
    }
    const interpretation = this.find(source, 'label', context);
    const label =
      interpretation?.value && labels.includes(interpretation.value)
        ? interpretation.value
        : null;
    if (label) return { value: label, interpreted: true };
    if (
      !interpretation &&
      source.text.trim() &&
      source.text.length <= 500 &&
      !source.links.length
    )
      context?.onUnparsedField?.(request);
    return null;
  }

  static readNames<
    Request extends Extract<DocumentFieldRequest, { kind: 'names' }>
  >(request: Request, context?: DocumentFieldContext<Request>) {
    const { source, groups } = request;
    // Un sigle seul ne nécessite ni découpage ni développement du nom.
    const labels = groups.map(DocumentValues.cleanName).filter(Boolean);
    if (labels.every((group) => DocumentValues.isAcronym(group)))
      return { names: DocumentValues.names(groups), uncertain: false };
    const interpretation = this.find(source, 'names', context);
    if (!interpretation && !source.links.length && source.text.length <= 1000)
      context?.onUnparsedField?.(request);
    const items = interpretation?.items;
    return {
      names: DocumentValues.names(groups, items),
      uncertain:
        !items ||
        items.some(
          (item) =>
            item.status === 'unresolved' && DocumentValues.cleanName(item.quote)
        ),
    };
  }

  static readDate<
    Request extends Extract<DocumentFieldRequest, { kind: 'date' }>
  >(
    request: Request,
    context?: DocumentFieldContext<Request>
  ):
    | { status: 'extracted'; value: string; interpreted: boolean }
    | { status: 'absent'; value: null }
    | { status: 'unresolved'; value: null } {
    const { source, boundary } = request;
    if (DocumentValues.isEmpty(source.text))
      return { status: 'absent', value: null };
    const direct = DocumentDates.parse(source.text, boundary)?.date ?? null;
    const interpretation = this.find(source, 'date', context);
    if (
      interpretation?.status === 'absent' &&
      interpretation.value &&
      DocumentValues.hasAbsenceEvidence(source.text, interpretation.value)
    )
      return { status: 'absent', value: null };
    const date =
      direct ??
      (interpretation?.status === 'extracted' && interpretation.value
        ? DocumentDates.fromQuote(source.text, interpretation.value, boundary)
        : null);
    if (date) return { status: 'extracted', value: date, interpreted: !direct };
    if (
      !interpretation &&
      source.text.length <= 500 &&
      !source.links.length &&
      /\p{L}/u.test(source.text) &&
      (source.text.match(/\d+/g)?.length ?? 0) <= 3
    )
      context?.onUnparsedField?.(request);
    return { status: 'unresolved', value: null };
  }

  static readUnit<
    Request extends Extract<DocumentFieldRequest, { kind: 'unit' }>
  >(
    request: Request,
    context?: DocumentFieldContext<Request>
  ): Extract<DocumentFieldInterpretation, { kind: 'unit' }> | undefined {
    const interpretation = this.find(request.source, 'unit', context);
    if (!interpretation) context?.onUnparsedField?.(request);
    return interpretation;
  }

  /** Vérifie les sources et les preuves conservées avant une reprise. */
  static hasValidSources({
    interpretations,
    sources,
    documentKind,
  }: {
    documentKind: DocumentKind;
    interpretations: readonly DocumentFieldInterpretation[];
    sources: readonly Pick<DocumentFieldRequest['source'], 'id' | 'text'>[];
  }): boolean {
    return (
      new Set(interpretations.map(({ sourceId }) => sourceId)).size ===
        interpretations.length &&
      interpretations.every(
        (interpretation) =>
          sources.some(
            (source) =>
              source.id === interpretation.sourceId &&
              source.text === interpretation.text
          ) &&
          (interpretation.kind !== 'names' ||
            interpretation.items === null ||
            DocumentValues.hasNameEvidence(
              DocumentValues.nameGroups(interpretation.text, documentKind),
              interpretation.items
            )) &&
          (interpretation.kind !== 'date' ||
            interpretation.status !== 'absent' ||
            (interpretation.value !== null &&
              DocumentValues.hasAbsenceEvidence(
                interpretation.text,
                interpretation.value
              )))
      )
    );
  }

  private static find<Kind extends DocumentFieldInterpretation['kind']>(
    source: DocumentFieldRequest['source'],
    kind: Kind,
    context?: Pick<DocumentFieldContext, 'fieldInterpretations'>
  ): Extract<DocumentFieldInterpretation, { kind: Kind }> | undefined {
    return context?.fieldInterpretations?.find(
      (item): item is Extract<DocumentFieldInterpretation, { kind: Kind }> =>
        item.kind === kind &&
        item.sourceId === source.id &&
        item.text === source.text
    );
  }
}
