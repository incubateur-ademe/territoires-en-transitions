import {
  mapProgressValue,
  mapTabularStatut,
} from '../../pipeline/analyze-workbook/map-tabular-statut';
import { ElectrificationDocumentDates as Dates } from './electrification-document-dates.rules';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationConfig, FicheImportRules } from '@tet/domain/plans';
import { ImportIssue } from '../../models/import-issue';
import { electrificationFichesDocument } from '@tet/backend/plans/plans/electrification/config/electrification-fiches-document.config';
import { DocumentFieldInterpretationRules } from '../../pipeline/document/document-field-interpretation.rules';
import { DocumentValues as Values } from '../../pipeline/document/document-values.rules';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import {
  ElectrificationDocumentSource as Source,
  ElectrificationExtractionResponse as Response,
} from './electrification-extraction.schema';
import {
  ElectrificationFicheFieldName,
  ElectrificationFicheFields,
  ElectrificationFicheFormRules as FormRules,
} from './electrification-fiche-form.rules';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';

type Fiche = Response['fiches'][number];
type Axe = Response['axes'][number];

export class ElectrificationFichesDocumentRules {
  static parse(
    rows: Source[][],
    catalogue: ElectrificationConfig,
    valueContext?: ElectrificationValueContext
  ): Result<{ axe: Axe; fiche: Fiche } | null, ImportIssue[]> {
    const form = FormRules.read(rows, catalogue, valueContext);
    if (!form.issues.length && FormRules.isEmpty(form)) return success(null);

    const axe = this.parseAxe(form.fields, rows[0]?.[0]);
    const champs = this.parseFields(form.fields, valueContext);
    const issues = [
      ...form.issues,
      ...(!axe.success &&
      !form.issues.some(
        ({ code }) => code === 'UNSUPPORTED_ELECTRIFICATION_STRUCTURE'
      )
        ? axe.error
        : []),
      ...(!champs.success ? champs.error : []),
    ];
    if (!axe.success || !champs.success || issues.length)
      return failure(issues);

    const reference = form.fields.get('reference');
    return success({
      axe: axe.data,
      fiche: {
        source: form.fields.get('titre')?.source.id ?? axe.data.source,
        axeSourceKey: axe.data.sousAxes[0]?.source ?? axe.data.source,
        reference: reference
          ? Values.reference({
              ...reference.source,
              text: reference.value ?? '',
            })
          : { sourceId: null, value: null },
        champs: champs.data,
        sousActions: form.sousActions,
        indicateurs: form.indicateurs,
      },
    });
  }

  private static parseAxe(
    fields: ElectrificationFicheFields,
    fallbackSource: Source | undefined
  ): Result<Axe, ImportIssue[]> {
    const axe = fields.get('axe');
    if (!axe || axe.value === null) {
      return failure([
        Errors.issue(
          'MISSING_ELECTRIFICATION_AXIS',
          axe?.source.location ?? fallbackSource?.location
        ),
      ]);
    }
    const match = axe.value.match(
      /^(?:axe\s+)?(\d+)(?:[.)–—-]\s*|(?:(?:[.):–—-]\s+|\s+)(.+)))?$/i
    );
    if (/^(?:axe\s*)?\d/i.test(axe.value) && !match) {
      return failure([
        Errors.valueIssue('INVALID_ELECTRIFICATION_AXIS', axe.source),
      ]);
    }
    const sousAxe = this.parseSousAxe(fields);
    if (!sousAxe.success) return sousAxe;
    return success({
      source: axe.source.id,
      numero: match ? Number(match[1]) : null,
      titre: match?.[2]?.trim() || axe.value,
      sousAxes: sousAxe.data ? [sousAxe.data] : [],
    });
  }

  private static parseSousAxe(
    fields: ElectrificationFicheFields
  ): Result<Axe['sousAxes'][number] | null, ImportIssue[]> {
    const field = fields.get('sousAxe');
    if (!field?.value) return success(null);
    const match = field.value.match(
      /^(?:sous[- ]axe\s+)?(\d+\.\d+)(?:(?:[.:–—-]\s+|\s+)(.+))?$/i
    );
    return success({
      source: field.source.id,
      numero: match?.[1] ?? null,
      titre: match?.[2]?.trim() || field.value,
    });
  }

  private static parseFields(
    fields: ElectrificationFicheFields,
    context?: ElectrificationValueContext
  ): Result<Fiche['champs'], ImportIssue[]> {
    const get = (key: ElectrificationFicheFieldName) =>
      fields.get(key)?.value ?? null;
    const readNames = (key: 'structures' | 'partenaires') => {
      const field = fields.get(key);
      if (!field?.value) return null;
      const reading = DocumentFieldInterpretationRules.readNames(
        {
          kind: 'names',
          source: field.source,
          field: electrificationFichesDocument.fields[key].label,
          groups: Values.nameGroups(field.value, context?.documentKind),
        },
        context
      );
      if (reading.uncertain)
        context?.onWarning?.(
          Errors.valueIssue('REVIEW_ELECTRIFICATION_NAMES', field.source)
        );
      return reading.names;
    };
    const champs: Fiche['champs'] = {
      ...FormRules.createEmptyFields(),
      titre: get('titre'),
      description: get('description'),
      objectifs: get('objectifs'),
      structures: readNames('structures'),
      partenaires: readNames('partenaires'),
    };
    const issues: ImportIssue[] = [];
    const status = fields.get('statut');
    const label = status?.value;
    // Seul un pourcentage explicite est un taux d'avancement.
    const progress = label?.endsWith('%') ? mapProgressValue(label) : null;
    const explicitStatut = progress ?? (label ? mapTabularStatut(label) : null);
    champs.statut = explicitStatut;
    if (status?.value && (progress || !explicitStatut)) {
      context?.onWarning?.(
        Errors.valueIssue(
          progress
            ? 'INTERPRETED_ELECTRIFICATION_STATUS'
            : 'OMITTED_ELECTRIFICATION_STATUS',
          status.source
        )
      );
    }
    for (const key of ['dateDebut', 'dateFin'] as const) {
      const field = fields.get(key);
      if (!field?.value) continue;
      const statut = mapTabularStatut(field.value);
      if (statut) {
        const conflict = explicitStatut !== null && champs.statut !== statut;
        if (explicitStatut === null) champs.statut = statut;
        context?.onWarning?.(
          Errors.valueIssue(
            conflict
              ? 'CONFLICTING_ELECTRIFICATION_STATUS'
              : 'INTERPRETED_ELECTRIFICATION_STATUS',
            field.source
          )
        );
      } else {
        champs[key] = Dates.read(
          field.source,
          key === 'dateDebut' ? 'start' : 'end',
          context
        );
      }
    }
    if (
      FicheImportRules.validateFields(champs).includes('INVALID_FICHE_DATES')
    ) {
      const source = fields.get('titre')?.source ?? fields.get('axe')?.source;
      if (context?.review && source && champs.dateDebut && champs.dateFin) {
        context.review.items.push({
          id: source.id,
          kind: 'dates',
          label: champs.titre || source.location,
          start: champs.dateDebut,
          end: champs.dateFin,
        });
        champs.dateDebut = null;
        champs.dateFin = null;
      } else
        issues.push(
          Errors.invalidDates(
            get('dateDebut'),
            get('dateFin'),
            fields.get('dateFin')?.source.location
          )
        );
    }
    return issues.length ? failure(issues) : success(champs);
  }
}
