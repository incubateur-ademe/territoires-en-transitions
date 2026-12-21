import { DocumentValues } from './document-values.rules';
import {
  DocumentInterpretedValue,
  DocumentValueContext,
  DocumentValueInterpretation,
  DocumentValueRequest,
  DocumentValueResponse,
} from './document-value.schema';
import { DocumentLabels } from './document-labels.rules';

type InterpretedValues = DocumentValueInterpretation | DocumentValueResponse;

const literalPattern = new RegExp(
  `^(${DocumentValues.NUMBER_LITERAL})(?:\\s+(${DocumentValues.UNIT_TOKEN})|\\s*(%))?(?:\\s*\\((\\d{4})\\))?$`,
  'u'
);

/** Lit les quantités explicites et vérifie les preuves des interprétations restantes. */
export class DocumentValueInterpretationRules {
  static isAbsent(
    source: DocumentValueRequest['source'],
    context?: Pick<DocumentValueContext, 'interpretations'>
  ): boolean {
    const interpretation = context?.interpretations?.find(
      ({ sourceId }) => sourceId === source.id
    );
    return (
      DocumentValues.isEmpty(source.text) ||
      (interpretation?.status === 'absent' &&
        DocumentValues.hasEvidence(source.text, interpretation))
    );
  }

  static read<Request extends DocumentValueRequest>(
    request: Request,
    context?: DocumentValueContext<Request>
  ): DocumentInterpretedValue[] | null {
    const interpretation = context?.interpretations?.find(
      ({ sourceId }) => sourceId === request.source.id
    );
    if (interpretation) return this.resolve(request, interpretation);
    const text = request.source.text.trim();
    if (DocumentValues.isEmpty(text)) return [];
    // Une seule cible identifiable et un littéral complet n'exigent aucune lecture sémantique.
    const qualitative = request.kind === 'target' && !request.targets.length;
    if (
      qualitative &&
      (DocumentValues.boolean(text) !== null ||
        DocumentValues.numbers(text).length > 0)
    )
      return [];
    const literal =
      request.keys.length === 1 ? text.match(literalPattern) : null;
    if (literal) {
      const value = DocumentValues.number(literal[1]);
      if (value === null) return null;
      const result = {
        key: request.keys[0],
        value,
        unit: literal[2] ?? literal[3] ?? null,
        year: literal[4] ? Number(literal[4]) : null,
      };
      // Un mot après le nombre peut être une réserve. Seule une unité déclarée
      // permet de rester déterministe ; le texte libre passe par l'assistance.
      const units =
        request.kind === 'target'
          ? request.targets.flatMap(({ unit, units }) => [unit, ...units])
          : [request.unit, '%'];
      if (result.unit === null || units.includes(result.unit))
        return this.accepts(request, result) ? [result] : null;
    }
    if (request.kind === 'target' && !qualitative) {
      const labelled = this.readLabelledTargets(request);
      if (labelled !== null) return labelled;
    }
    const numbers = DocumentValues.numbers(text);
    if (
      !request.source.links.length &&
      text.length <= 2000 &&
      numbers.length <= 100
    )
      context?.onUnparsedValue?.(request);
    return null;
  }

  /** Les libellés et la relation total/sous-ensemble viennent du catalogue publié. */
  private static readLabelledTargets(
    request: Extract<DocumentValueRequest, { kind: 'target' }>
  ): DocumentInterpretedValue[] | null {
    const text = request.source.text.trim();
    const included = text.split(/\s+dont\s+/iu);
    const parts = included.length === 2 ? included : text.split(/\s*;\s*/u);
    if (included.length > 2) return null;
    const result: DocumentInterpretedValue[] = [];
    for (const part of parts) {
      const match = part.match(
        new RegExp(
          `^(?:([^:;]+):\\s*(${DocumentValues.NUMBER_LITERAL})|(${DocumentValues.NUMBER_LITERAL})\\s+([^:;]+?))(?:\\s*\\((\\d{4})\\))?$`,
          'u'
        )
      );
      if (!match) return null;
      const value = DocumentValues.number(match[2] ?? match[3]);
      if (value === null) return null;
      const label = DocumentLabels.normalize(match[1] ?? match[4]);
      const candidates = request.targets.filter((target) => {
        const labels = [target.key, ...target.labels];
        const units = [target.unit, ...target.units];
        const names = [
          ...labels,
          ...units.flatMap((unit) => labels.map((name) => `${unit} ${name}`)),
        ];
        // "100 bornes dont 20 rapides" : l'unité seule identifie le total
        // uniquement si la relation d'inclusion est confirmée ensuite.
        if (included.length === 2 && result.length === 0) names.push(...units);
        return names.some((name) => DocumentLabels.normalize(name) === label);
      });
      // Une unité commune seule ne désigne pas la sous-cible. Le parent est
      // identifiable par la relation publiée, sans supposer l'ordre du catalogue.
      const matches =
        candidates.length > 1 && included.length === 2 && result.length === 0
          ? candidates.filter((candidate) =>
              request.targets.some(
                (target) => target.ceilingKey === candidate.key
              )
            )
          : candidates;
      if (matches.length !== 1) return null;
      const target = matches[0];
      const quantity = {
        key: target.key,
        value,
        unit: null,
        year: match[5] ? Number(match[5]) : null,
      };
      if (
        result.some(({ key }) => key === target.key) ||
        !this.accepts(request, quantity)
      )
        return null;
      result.push(quantity);
    }
    if (
      included.length === 2 &&
      request.targets.find(({ key }) => key === result[1].key)?.ceilingKey !==
        result[0].key
    )
      return null;
    return result;
  }

  static resolve(
    request: DocumentValueRequest,
    response: InterpretedValues
  ): DocumentInterpretedValue[] | null {
    if (
      !DocumentValues.hasEvidence(
        request.source.text,
        response,
        request.kind === 'observation' ? request.field : undefined
      )
    )
      return null;
    if (response.status === 'absent') return [];
    if (response.status === 'retained')
      return request.kind === 'target' && !request.targets.length ? [] : null;
    const numbers = DocumentValues.numbers(request.source.text);
    const values: DocumentInterpretedValue[] = [];
    for (const value of response.values) {
      const number = DocumentValues.number(numbers[value.numberId].text);
      if (number === null) return null;
      const result = {
        key: value.key,
        value: number,
        unit: value.unit,
        year: value.yearId === null ? null : Number(numbers[value.yearId].text),
      };
      if (!this.accepts(request, result)) return null;
      values.push(result);
    }
    if (
      request.kind === 'observation' &&
      (values.length !== 1 || (values[0].year ?? request.year) === null)
    )
      return null;
    return values;
  }

  /** Vérifie les sources et les preuves conservées avant une reprise. */
  static hasValidSources({
    interpretations,
    sources,
    isObservation,
  }: {
    isObservation?: (sourceId: string) => boolean;
    interpretations: readonly DocumentValueInterpretation[];
    sources: readonly Pick<DocumentValueRequest['source'], 'id' | 'text'>[];
  }): boolean {
    return (
      new Set(interpretations.map(({ sourceId }) => sourceId)).size ===
        interpretations.length &&
      interpretations.every((interpretation) => {
        const source = sources.find(({ id }) => id === interpretation.sourceId);
        return (
          source &&
          (interpretation.status === 'unresolved'
            ? interpretation.values.length === 0
            : DocumentValues.hasEvidence(
                source.text,
                interpretation,
                isObservation?.(source.id) ? 'objectif' : undefined
              ))
        );
      })
    );
  }

  private static accepts(
    request: DocumentValueRequest,
    value: DocumentInterpretedValue
  ): boolean {
    if (
      !Number.isFinite(value.value) ||
      (value.year !== null && (value.year < 1000 || value.year > 9999))
    )
      return false;
    if (request.kind === 'observation') {
      return value.key === 'valeur';
    }
    const target = request.targets.find(({ key }) => key === value.key);
    return (
      !!target &&
      (value.unit === null ||
        [target.unit, ...target.units].includes(value.unit)) &&
      (value.year === null || value.year === target.year)
    );
  }
}
