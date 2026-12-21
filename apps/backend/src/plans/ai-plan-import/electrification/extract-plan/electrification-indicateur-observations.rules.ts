import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import {
  DocumentObservation,
  DocumentObservations,
} from '../../pipeline/document/document-observations.rules';
import { DocumentValues } from '../../pipeline/document/document-values.rules';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import {
  ElectrificationDocumentSource as Source,
  ElectrificationExtractionResponse,
} from './electrification-extraction.schema';
import { ElectrificationIndicateurCells } from './electrification-indicateur-cells.types';
import { DocumentValueInterpretationRules as Interpretation } from '../../pipeline/document/document-value-interpretation.rules';
import {
  ElectrificationValueContext,
  ElectrificationValueRequest,
} from './electrification-value-interpretation.schema';

type Indicateur =
  ElectrificationExtractionResponse['fiches'][number]['indicateurs'][number];
type IdentityFields = 'source' | 'reference' | 'titre';
type Observations =
  | Omit<Extract<Indicateur, { type: 'booleen' }>, IdentityFields>
  | (Omit<
      Extract<Indicateur, { type: 'quantitatif' }>,
      IdentityFields | 'unite' | 'periodicite'
    > & { units: (string | null)[] });
type ReadOptions = {
  label: string;
  unit: string | null;
  declaredBoolean: boolean;
  declaredQuantitative: boolean;
};

/** Lit les observations datées et vérifie leur nature commune, sans convertir les valeurs. */
export class ElectrificationIndicateurObservationsRules {
  static read(
    cells: ElectrificationIndicateurCells,
    options: ReadOptions,
    context?: ElectrificationValueContext
  ): Observations {
    const resultat = this.readCell(
      cells.resultat,
      'resultat',
      null,
      options,
      context
    );
    const objectif = this.readCell(
      cells.objectif,
      'objectif',
      electrificationIndicateursDocument.fields.objectif.annee,
      options,
      context
    );
    const supplement =
      cells.objectifComplementaire &&
      !Interpretation.isAbsent(cells.objectifComplementaire, context)
        ? this.readCell(
            cells.objectifComplementaire,
            'objectif',
            null,
            options,
            context
          )
        : null;
    const entries = [
      { source: cells.resultat, observation: resultat },
      { source: cells.objectif, observation: objectif },
      ...(supplement && cells.objectifComplementaire
        ? [{ source: cells.objectifComplementaire, observation: supplement }]
        : []),
    ];
    const hasNumbers = entries.some(
      ({ observation }) => typeof observation.value === 'number'
    );
    const hasBooleans = entries.some(
      ({ observation }) => typeof observation.value === 'boolean'
    );
    const units = new Set(
      entries
        .filter(({ observation }) => observation.value !== null)
        .map(({ observation }) => observation.unit)
        .filter(Boolean)
    );
    for (const { source, observation } of entries) {
      if (observation.value === null && units.size) observation.unit = null;
      // Ne pas choisir arbitrairement une unité ni convertir un nombre en Oui/Non.
      if ((hasNumbers && hasBooleans) || (units.size > 1 && observation.unit)) {
        if (observation.value !== null) this.omit(source, context);
        observation.value = observation.year = observation.unit = null;
      }
    }
    return this.assemble(
      { resultat, objectif, supplement },
      options.declaredBoolean
    );
  }

  private static omit(
    source: Source,
    context?: ElectrificationValueContext
  ): DocumentObservation {
    context?.onWarning?.(Errors.valueIssue('OMITTED_INDICATEUR_VALUE', source));
    return { value: null, year: null, unit: null };
  }

  private static readCell(
    source: Source,
    field: 'resultat' | 'objectif',
    defaultYear: number | null,
    { label, unit, declaredBoolean, declaredQuantitative }: ReadOptions,
    context?: ElectrificationValueContext
  ): DocumentObservation {
    const request: ElectrificationValueRequest = {
      kind: 'observation',
      field,
      valueType: declaredBoolean ? 'booleen' : 'quantitatif',
      source,
      label,
      unit,
      year: defaultYear,
      keys: ['valeur'],
    };
    const result = DocumentObservations.read(request, context);
    if (
      !result.success ||
      (declaredQuantitative && typeof result.data.value === 'boolean') ||
      (unit && result.data.unit && result.data.unit !== unit)
    )
      return this.omit(source, context);
    const observation = result.data;
    if (observation.value === null) return observation;
    // Une quantité non datée peut tout de même préciser l'unité d'un indicateur libre.
    if (observation.year === null)
      return { ...this.omit(source, context), unit: observation.unit };
    if (defaultYear !== null && observation.year !== defaultYear) {
      const issue = Errors.valueIssue('INDICATEUR_OBJECTIF_YEAR', source);
      context?.onWarning?.({
        ...issue,
        message: `${issue.message} Objectif retenu en ${defaultYear}.`,
      });
      observation.year = defaultYear;
    }
    if (field === 'objectif') {
      const reading = context?.interpretations?.find(
        ({ sourceId }) => source.id === sourceId
      );
      if (
        reading?.status === 'extracted' &&
        DocumentValues.isRange(source.text, reading.values[0].yearId)
      ) {
        const issue = Errors.valueIssue('INDICATEUR_OBJECTIF_RANGE', source);
        context?.onWarning?.({
          ...issue,
          message: `${issue.message} Objectif retenu : ${observation.value}.`,
        });
      }
    }
    return observation;
  }

  private static assemble(
    {
      resultat,
      objectif,
      supplement,
    }: {
      resultat: DocumentObservation;
      objectif: DocumentObservation;
      supplement: DocumentObservation | null;
    },
    declaredBoolean: boolean
  ): Observations {
    const resultValue = resultat.value;
    const targetValue = objectif.value;
    const otherTargetValue = supplement?.value ?? null;
    const units = [resultat.unit, objectif.unit, supplement?.unit ?? null];
    if (
      declaredBoolean ||
      typeof resultValue === 'boolean' ||
      typeof targetValue === 'boolean' ||
      typeof otherTargetValue === 'boolean'
    ) {
      // Les observations de types incompatibles ont déjà été écartées.
      return {
        type: 'booleen',
        resultat: typeof resultValue === 'boolean' ? resultValue : null,
        anneeResultat: resultat.year,
        objectif: typeof targetValue === 'boolean' ? targetValue : null,
        anneeObjectif: objectif.year,
        ...(supplement
          ? {
              objectifComplementaire: {
                valeur:
                  typeof otherTargetValue === 'boolean'
                    ? otherTargetValue
                    : null,
                annee: supplement.year,
              },
            }
          : {}),
      };
    }
    return {
      type: 'quantitatif',
      units,
      resultat: {
        valeur: resultValue,
        periode: resultat.year?.toString() ?? null,
      },
      objectif: {
        valeur: targetValue,
        periode: objectif.year?.toString() ?? null,
      },
      ...(supplement
        ? {
            objectifComplementaire: {
              valeur: otherTargetValue,
              periode: supplement.year?.toString() ?? null,
            },
          }
        : {}),
    };
  }
}
