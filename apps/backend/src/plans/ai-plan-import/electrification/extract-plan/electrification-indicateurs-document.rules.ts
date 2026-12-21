import { DocumentIndicateurMetadata } from '../../pipeline/document/document-indicateur-metadata.rules';
import { electrificationIndicateursDocument } from '@tet/backend/plans/plans/electrification/config/electrification-indicateurs-document.config';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { ElectrificationConfig } from '@tet/domain/plans';
import { ImportReferenceRules } from '../../resolve-import-reference/import-reference.rules';
import { ImportIssue } from '../../models/import-issue';
import { DocumentValues as Values } from '../../pipeline/document/document-values.rules';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';
import { ElectrificationExtractionResponse } from './electrification-extraction.schema';
import { ElectrificationIndicateurCells } from './electrification-indicateur-cells.types';
import { ElectrificationIndicateurObservationsRules as Observations } from './electrification-indicateur-observations.rules';
import { ElectrificationIndicateurMetadataRules as Metadata } from './electrification-indicateur-metadata.rules';
import { DocumentValueInterpretationRules as Interpretation } from '../../pipeline/document/document-value-interpretation.rules';
import { ElectrificationValueContext } from './electrification-value-interpretation.schema';

type Indicateur =
  ElectrificationExtractionResponse['fiches'][number]['indicateurs'][number];

/** Assemble l'identité, les observations et l'unité d'une ligne d'indicateur. */
export class ElectrificationIndicateursDocumentRules {
  static parse(
    cells: ElectrificationIndicateurCells,
    catalogue: ElectrificationConfig,
    context?: ElectrificationValueContext
  ): Result<Indicateur | null, ImportIssue[]> {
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
    const metadata = Metadata.readTitle(cells.titre, identity.titre);
    if (!metadata.success) return metadata;
    const { unit: titleUnit, declaredBoolean } = metadata.data;
    if (
      definition &&
      ((declaredBoolean && definition.type !== 'booleen') ||
        (titleUnit !== null && definition.type === 'booleen'))
    )
      return failure([
        Errors.valueIssue('INVALID_INDICATEUR_TYPE', cells.titre),
      ]);
    const expectedUnit =
      definition?.type === 'quantitatif' ? definition.unite : titleUnit;
    const observations = Observations.read(
      cells,
      {
        label,
        unit: expectedUnit,
        declaredBoolean: definition?.type === 'booleen' || declaredBoolean,
      },
      context
    );
    if (!observations.success) return observations;
    if (observations.data.type === 'booleen') {
      if (titleUnit !== null)
        return failure([
          Errors.valueIssue('INVALID_ELECTRIFICATION_BOOLEAN', cells.titre),
        ]);
      return success({ ...identity, ...observations.data });
    }

    const { units: observationUnits, ...quantitatif } = observations.data;
    const unit = Metadata.resolveUnit(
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
    if (!unit.data && identity.titre && identity.reference.sourceId === null)
      context?.review?.items.push({
        kind: 'unit',
        id: identity.source,
        label: identity.titre,
      });
    if (identity.titre && titleUnit && !identity.reference.sourceId)
      identity.titre = DocumentIndicateurMetadata.withoutUnit(
        identity.titre,
        electrificationIndicateursDocument.fields.titre.unitLabel,
        titleUnit
      );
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
