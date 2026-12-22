import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationConfig } from '@tet/domain/plans';
import { electrificationEngagementsDocument } from '@tet/backend/plans/plans/electrification/config/electrification-engagements-document.config';
import { ElectrificationCatalogueRules } from '@tet/backend/plans/plans/electrification/publish-electrification-data/electrification-catalogue.rules';
import { DocumentValues } from '../../pipeline/document/document-values.rules';
import { DocumentLabels } from '../../pipeline/document/document-labels.rules';
import { ImportIssue } from '../../models/import-issue';
import { ElectrificationImportLocations as Locations } from '../electrification-import-locations';
import { ElectrificationEngagementValuesRules } from '../resolve-engagements/electrification-engagement-values.rules';
import { ElectrificationEngagementsErrors } from '../resolve-engagements/electrification-engagements.errors';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import {
  ElectrificationDocumentSource,
  ElectrificationExtractionResponse,
} from './electrification-extraction.schema';
import { DocumentValueInterpretationRules as Interpretation } from '../../pipeline/document/document-value-interpretation.rules';
import {
  ElectrificationValueContext,
  ElectrificationValueRequest,
} from './electrification-value-interpretation.schema';

type TargetRequest = Extract<ElectrificationValueRequest, { kind: 'target' }>;
type Definition = ElectrificationConfig['engagements'][number];
type Table = ElectrificationDocumentSource[][];
type Engagement = ElectrificationExtractionResponse['engagements'][number];
type Columns = {
  axe: number;
  engagement: number;
  selection: number;
  cible: number;
};

/** Lecture du tableau A et adaptation des valeurs extraites vers les cibles du catalogue. */
export class ElectrificationEngagementsDocumentRules {
  static parse(
    table: Table,
    catalogue: ElectrificationConfig,
    valueContext?: ElectrificationValueContext
  ): Result<Engagement[], ImportIssue[]> {
    const columns = this.getColumns(table[0] ?? []);
    if (!columns) {
      return failure([
        Errors.issue(
          'INVALID_ELECTRIFICATION_ENGAGEMENT_TABLE',
          table[0]?.[0]?.location
        ),
      ]);
    }

    const engagements: Engagement[] = [];
    const issues: ImportIssue[] = [];
    const selectedCodes = new Set<string>();
    let axe = '';
    for (const row of table.slice(1)) {
      if (row.every((cell) => !cell.text.trim())) continue;
      if (this.getColumns(row)) continue; // En-tête répété après un saut de page.
      const axeCell = row[columns.axe];
      const location = Locations.entity(
        'engagement',
        row[columns.engagement]?.text,
        row[0]?.location
      );
      const locate = (column: keyof Columns) => {
        const cell = row[columns[column]];
        return (
          cell && {
            ...cell,
            location: Locations.field(
              location,
              electrificationEngagementsDocument.columns[column]
            ),
          }
        );
      };
      const engagement = locate('engagement');
      const selection = locate('selection');
      const cible = locate('cible');
      if (row.length !== 4 || !axeCell || !engagement || !selection || !cible) {
        issues.push(
          Errors.issue(
            'INVALID_ELECTRIFICATION_ENGAGEMENT_TABLE',
            row[0]?.location
          )
        );
        continue;
      }
      if (this.isSocleCommun(axeCell.text, selection.text)) continue;
      if (axeCell.text.trim()) axe = axeCell.text;

      const selectionText = this.normalize(selection.text);
      const retained = DocumentValues.boolean(selectionText);
      if (retained === false) continue;
      if (!selectionText && !cible.text.trim()) continue;
      if (retained !== true) {
        issues.push(
          Errors.issue('INVALID_ELECTRIFICATION_SELECTION', selection.location)
        );
        continue;
      }

      const axeNumero = axe.match(/^\s*Axe\s+(\d+)(?:[. :]|$)/i)?.[1];
      const identified = catalogue.engagements.find(
        ({ code }) => code === engagement.text.trim()
      );
      const label = ElectrificationCatalogueRules.normalizeEngagementLabel(
        engagement.text
      );
      const onAxis = catalogue.engagements.filter(
        (item) => item.axeNumero === Number(axeNumero)
      );
      const matchesLabel = (text: string) =>
        ElectrificationCatalogueRules.normalizeEngagementLabel(text) === label;
      // Un alias local ne peut pas masquer un libellé officiel d'un autre axe.
      const official = catalogue.engagements.filter((item) =>
        matchesLabel(item.libelleSource)
      );
      const candidates = official.length
        ? official.filter((item) => item.axeNumero === Number(axeNumero))
        : onAxis.filter((item) => item.libellesAnnexe?.some(matchesLabel));
      const match = valueContext?.engagementInterpretations?.find(
        ({ sourceId }) => sourceId === engagement.id
      );
      if (
        valueContext?.pendingEngagements?.sources.has(engagement.id) &&
        valueContext.review
      ) {
        const options: { value: string; label: string }[] = [];
        const requested = new Set<string>();
        let rejection: ImportIssue | undefined;
        for (const candidate of onAxis) {
          const request = this.targetRequest(candidate, cible, engagement.text);
          // Une même cellule peut avoir plusieurs lectures selon les cibles
          // publiées. Deux candidats aux mêmes règles partagent un seul appel.
          const candidateKey = JSON.stringify([cible.id, request.targets]);
          const interpretation =
            valueContext.pendingEngagements.interpretations.get(candidateKey);
          if (interpretation === 'contradiction') {
            rejection = Errors.rejectedValue(interpretation, cible);
            continue;
          }
          const warnings: ImportIssue[] = [];
          const parsed = this.readEngagement(
            candidate,
            engagement.id,
            request,
            {
              ...valueContext,
              interpretations: interpretation
                ? [interpretation]
                : valueContext.interpretations,
              onWarning: (issue) => warnings.push(issue),
              onUnparsedValue: valueContext.onUnparsedValue
                ? (value) => {
                    if (requested.has(candidateKey)) return;
                    requested.add(candidateKey);
                    valueContext.onUnparsedValue?.({ ...value, candidateKey });
                  }
                : undefined,
            }
          );
          if (!parsed.success) {
            rejection ??= parsed.error[0];
            continue;
          }
          options.push({
            value: candidate.code,
            label: candidate.libelleSource,
          });
          valueContext.review.candidates.push({
            ...parsed.data,
            warnings,
            interpretation,
          });
        }
        if (requested.size) {
          issues.push(
            Errors.issue('INVALID_ELECTRIFICATION_TARGET', cible.location)
          );
          continue;
        }
        if (options.length) {
          valueContext.review.items.push({
            kind: 'selection',
            id: engagement.id,
            label: [axe, engagement.text, cible.text.trim()]
              .filter(Boolean)
              .join(' - '),
            options,
          });
          continue;
        }
        if (rejection) {
          issues.push(rejection);
          continue;
        }
      }
      const definition =
        identified ??
        (candidates.length === 1
          ? candidates[0]
          : match?.quote === engagement.text
          ? catalogue.engagements.find(({ code }) => code === match.code)
          : undefined);
      if (
        !identified &&
        !candidates.length &&
        !official.length &&
        !match &&
        engagement.text.trim() &&
        engagement.text.length <= 2000 &&
        !engagement.links.length
      ) {
        const available = onAxis.map(({ code, libelleSource }) => ({
          code,
          label: libelleSource,
        }));
        if (available.length)
          valueContext?.onUnmatchedEngagement?.({
            source: engagement,
            candidates: available,
          });
      }
      if (
        !definition ||
        Number(axeNumero) !== definition.axeNumero ||
        !catalogue.axes.some(({ numero }) => numero === definition.axeNumero)
      ) {
        issues.push(
          Errors.issue(
            'INVALID_ELECTRIFICATION_ENGAGEMENT',
            engagement.location
          )
        );
        continue;
      }

      if (
        !identified &&
        !match &&
        label !==
          ElectrificationCatalogueRules.normalizeEngagementLabel(
            definition.libelleSource
          )
      ) {
        valueContext?.onWarning?.(
          Errors.engagementMatch(
            'ANNEXE_ELECTRIFICATION_ENGAGEMENT',
            engagement,
            definition
          )
        );
      }
      if (selectedCodes.has(definition.code)) {
        issues.push(
          ElectrificationEngagementsErrors.duplicate(
            definition.code,
            engagement.location
          )
        );
      }
      selectedCodes.add(definition.code);
      const parsed = this.readEngagement(
        definition,
        engagement.id,
        this.targetRequest(definition, cible, engagement.text),
        valueContext
      );
      if (!parsed.success) issues.push(...parsed.error);
      else engagements.push(parsed.data);
    }
    return issues.length ? failure(issues) : success(engagements);
  }

  static isClosingNote(text: string): boolean {
    const [label, ...content] = text.split(':');
    return (
      content.length > 0 &&
      this.normalize(label) ===
        this.normalize(electrificationEngagementsDocument.note)
    );
  }

  static isSocleCommun(axe: string, selection: string): boolean {
    const socle = electrificationEngagementsDocument.socleCommun;
    return (
      this.normalize(axe) === this.normalize(socle.axe) &&
      this.normalize(selection) === this.normalize(socle.selection)
    );
  }

  static getColumns(row: { text: string }[]): Columns | null {
    const labels = row.map((cell) => this.normalize(cell.text));
    const expected = electrificationEngagementsDocument.columns;
    const columns = {
      axe: labels.findIndex((label) =>
        label.startsWith(this.normalize(expected.axe))
      ),
      engagement: labels.findIndex(
        (label) => label === this.normalize(expected.engagement)
      ),
      selection: labels.findIndex((label) =>
        label.startsWith(this.normalize(expected.selection))
      ),
      cible: labels.findIndex((label) =>
        label.startsWith(this.normalize(expected.cible))
      ),
    };
    return Object.values(columns).every((index) => index >= 0) &&
      row.length === 4
      ? columns
      : null;
  }

  private static readEngagement(
    definition: Definition,
    source: string,
    request: TargetRequest,
    context?: ElectrificationValueContext
  ): Result<Engagement, ImportIssue[]> {
    const targets = this.parseTargets(definition, request, context);
    if (!targets.success) return targets;
    const issues = ElectrificationEngagementValuesRules.validate(
      definition,
      targets.data.map((target) => ({
        ...target,
        location: request.source.location,
      }))
    );
    if (issues.length) return failure(issues);
    return success({
      code: definition.code,
      source,
      cibles: targets.data,
      ...(!definition.cibles.length &&
      !Interpretation.isAbsent(request.source, context)
        ? { description: request.source.text.trim() }
        : {}),
    });
  }

  private static targetRequest(
    definition: Definition,
    source: ElectrificationDocumentSource,
    label: string
  ): TargetRequest {
    const targets: TargetRequest['targets'] = [];
    for (const cible of definition.cibles) {
      const rules = cible.reglesImport;
      targets.push({
        key: cible.key,
        unit: cible.uniteImport,
        year: rules.annee,
        ceilingKey: rules.plafondCible,
        labels: rules.libelles,
        units: rules.unites,
      });
    }
    return {
      kind: 'target',
      source,
      label,
      targets,
      unit: targets.every(({ unit }) => unit === targets[0].unit)
        ? targets[0]?.unit ?? null
        : null,
      year: targets.every(({ year }) => year === targets[0].year)
        ? targets[0]?.year ?? null
        : null,
      keys: targets.map(({ key }) => key),
    };
  }

  private static parseTargets(
    definition: Definition,
    request: TargetRequest,
    context?: ElectrificationValueContext
  ): Result<Engagement['cibles'], ImportIssue[]> {
    const { source, targets } = request;
    let pending = false;
    const values = Interpretation.isAbsent(source, context)
      ? []
      : Interpretation.read(request, {
          ...context,
          onUnparsedValue: context?.onUnparsedValue
            ? (request) => {
                pending = true;
                context.onUnparsedValue?.(request);
              }
            : undefined,
        });
    if (
      pending ||
      (values === null &&
        DocumentValues.numbers(source.text).length > 0 &&
        !context?.interpretations?.some(
          (item) => item.sourceId === source.id && item.status === 'unresolved'
        ))
    )
      return failure([Errors.invalidTarget(source, definition.cibles)]);
    if (!targets.length) {
      if (!Interpretation.isAbsent(source, context))
        context?.onWarning?.(
          Errors.valueIssue('QUALITATIVE_ELECTRIFICATION_TARGET', source)
        );
      return success([]);
    }
    if (
      values === null ||
      (Interpretation.isAbsent(source, context) && source.text.trim())
    )
      context?.onWarning?.(
        Errors.valueIssue('OMITTED_ELECTRIFICATION_TARGET', source)
      );
    return success(
      targets.map(({ key, unit, year }) => ({
        key,
        valeur:
          (values ?? []).find((value) => value.key === key)?.value ?? null,
        unite: unit,
        annee: year,
        source: source.id,
      }))
    );
  }

  private static normalize(text: string): string {
    return DocumentLabels.normalize(text)
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }
}
