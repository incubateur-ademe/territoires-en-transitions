import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationConfig } from '@tet/domain/plans';
import { ImportReferenceRules } from '../../resolve-import-reference/import-reference.rules';
import { ElectrificationIssue } from '../electrification-issue';
import { ElectrificationDocumentValues as Values } from './electrification-document-values.rules';
import { ElectrificationExtractionResponse } from './electrification-extraction.schema';
import { ElectrificationIndicateurCells } from './electrification-indicateur-cells.types';
import { ElectrificationIndicateurObservationsRules as Observations } from './electrification-indicateur-observations.rules';
import { ElectrificationIndicateurUnitsRules as Units } from './electrification-indicateur-units.rules';
import { ElectrificationValueInterpretationRules as Interpretation } from './electrification-value-interpretation.rules';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';

type Indicateur =
  ElectrificationExtractionResponse['fiches'][number]['indicateurs'][number];

/** Assemble l'identité, les observations et l'unité d'une ligne d'indicateur. */
export class ElectrificationIndicateursDocumentRules {
  static parse(
    cells: ElectrificationIndicateurCells,
    catalogue: ElectrificationConfig,
    context?: ElectrificationValueContext
  ): Result<Indicateur | null, ElectrificationIssue[]> {
    const { identity, definition } = this.readIdentity(cells, catalogue);
    if (
      identity.reference.sourceId === null &&
      identity.titre === null &&
      Interpretation.isAbsent(cells.resultat, context) &&
      Interpretation.isAbsent(cells.objectif, context) &&
      (!cells.objectifComplementaire ||
        Interpretation.isAbsent(cells.objectifComplementaire, context))
    )
      return success(null);

    const label =
      identity.titre ??
      (definition?.type === 'booleen' ? definition.titre : '');
    const titleUnit = Units.readTitle(identity.titre);
    const expectedUnit =
      titleUnit ??
      (definition?.type === 'quantitatif' ? definition.unite : null);
    const observations = Observations.read(
      cells,
      {
        label,
        unit: expectedUnit,
        declaredBoolean:
          definition?.type === 'booleen' || /\(oui\s*\/\s*non\)/i.test(label),
      },
      context
    );
    if (!observations.success) return observations;
    if (observations.data.type === 'booleen')
      return success({ ...identity, ...observations.data });

    const { units: observationUnits, ...quantitatif } = observations.data;
    const unit = Units.resolve(
      {
        source: cells.titre,
        titleUnit,
        expectedUnit,
        observationUnits,
        canInferFromTitle:
          identity.reference.sourceId === null && identity.titre !== null,
      },
      context
    );
    if (!unit.success) return unit;
    return success({
      ...identity,
      ...quantitatif,
      unite: unit.data,
      periodicite: 'annuelle',
    });
  }

  private static readIdentity(
    { reference, titre }: ElectrificationIndicateurCells,
    catalogue: ElectrificationConfig
  ) {
    const { fields } = electrificationIndicateursDocument;
    const referenceValue = Values.reference(
      reference,
      fields.reference.placeholder
    );
    const definition = catalogue.fiches.indicateurs.find(
      ({ code }) => code === referenceValue.value
    );
    const mergedTitle = reference.id === titre.id;
    const carriesReference =
      definition !== undefined ||
      reference.links.length > 0 ||
      ImportReferenceRules.isUrlReference(referenceValue.value);
    // Une cellule fusionnée conserve son code ou son lien ; sinon elle porte
    // le titre d'un indicateur libre, comme dans le canevas V1.
    return {
      definition,
      identity: {
        source: reference.id,
        reference:
          mergedTitle && !carriesReference
            ? { sourceId: null, value: null }
            : referenceValue,
        titre:
          mergedTitle && carriesReference
            ? null
            : Values.text(titre, fields.titre.placeholder),
      },
    };
  }
}
