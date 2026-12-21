import {
  ElectrificationConfig,
  ElectrificationImportFormatRules,
} from '@tet/domain/plans';
import { electrificationEngagementsDocument } from '@tet/backend/plans/plans/electrification/config/electrification-engagements-document.config';
import type { DocumentValueRejection } from '../../pipeline/document/document-value.schema';
import { electrificationFichesErrors } from '../resolve-fiches/electrification-fiches.errors';
import {
  createIssueFactory,
  type ImportIssue,
} from '../../models/import-issue';
import { aiPlanImportJobErrorMessages } from '../../ai-plan-import.errors';
import { ElectrificationImportLocations as Locations } from '../electrification-import-locations';
import type { ElectrificationDocumentSource } from './electrification-extraction.schema';
import type { ReadDocumentError } from '../../pipeline/read-document/read-document';
import { ImportGenerationErrors } from '../../generate-import-draft/generate-import.errors';

export const electrificationExtractionErrors = {
  INVALID_INDICATEUR_TYPE: electrificationFichesErrors.INVALID_INDICATEUR_TYPE,
  INTERPRETED_ELECTRIFICATION_UNIT: {
    kind: 'warning',
    message:
      "Unité déduite du titre avec l'aide de l'IA. Vérifiez l'unité retenue.",
  },
  MISSING_INDICATEUR_UNIT: {
    kind: 'document-error',
    message:
      'L\'unité ne peut pas être déduite du titre sans ambiguïté. Précisez-la dans le titre, par exemple "Consommation (unité : kWh)", ou dans les valeurs.',
  },
  AI_UNIT_INTERPRETATION_FAILED: {
    kind: 'processing-error',
    message:
      "L'aide à la lecture de l'unité n'a pas abouti. Réessayez l'import ou précisez l'unité dans le titre de l'indicateur.",
  },
  REVIEW_ELECTRIFICATION_NAMES: {
    kind: 'warning',
    message:
      "Vérifiez les organismes importés. La liste n'a pas pu être interprétée avec certitude.",
  },
  OMITTED_ELECTRIFICATION_DATE: {
    kind: 'warning',
    message:
      "Date non importée : aucune date unique et certaine n'a été identifiée. Vous pourrez la renseigner dans le plan.",
  },
  REVIEW_ELECTRIFICATION_DATE: {
    kind: 'warning',
    message: "Date ancienne importée. Vérifiez l'année.",
  },
  INTERPRETED_ELECTRIFICATION_DATE: {
    kind: 'warning',
    message: "Date lue avec l'aide de l'IA. Vérifiez la date retenue.",
  },
  OMITTED_ELECTRIFICATION_TARGET: {
    kind: 'warning',
    message:
      'Engagement importé sans cible chiffrée : la valeur saisie ne permet pas de retenir un objectif certain.',
  },
  QUALITATIVE_ELECTRIFICATION_TARGET: {
    kind: 'warning',
    message:
      "Cet engagement n'attend pas de cible chiffrée. Le texte saisi est conservé dans la description de l'action créée.",
  },
  INTERPRETED_ELECTRIFICATION_LABEL: {
    kind: 'warning',
    message: 'Libellé rapproché du canevas.',
  },
  INTERPRETED_ELECTRIFICATION_STATUS: {
    kind: 'warning',
    message:
      "L'avancement saisi a été traduit en statut de la fiche. Vérifiez le statut retenu.",
  },
  CONFLICTING_ELECTRIFICATION_STATUS: {
    kind: 'warning',
    message:
      "L'avancement indiqué dans le calendrier diffère du statut explicite. Le statut explicite est conservé.",
  },
  AI_FIELD_INTERPRETATION_FAILED: {
    kind: 'processing-error',
    message:
      "L'aide à la lecture des libellés n'a pas abouti. Réessayez l'import ou rétablissez les libellés du canevas.",
  },
  APPROXIMATE_ELECTRIFICATION_VALUE: {
    kind: 'document-error',
    message:
      'La valeur est approximative. Saisissez un nombre précis, par exemple "12 (2026)".',
  },
  CONTRADICTORY_ELECTRIFICATION_VALUE: {
    kind: 'document-error',
    message:
      'La cellule contient des informations contradictoires. Corrigez-les pour indiquer une valeur certaine.',
  },
  CONDITIONAL_ELECTRIFICATION_VALUE: {
    kind: 'document-error',
    message:
      "La valeur dépend d'une condition. Renseignez une valeur retenue sans condition et reportez les réserves dans la description de l'action.",
  },
  INSTRUCTIONS_IN_ELECTRIFICATION_VALUE: {
    kind: 'document-error',
    message:
      'La cellule contient une consigne à interpréter. Remplacez-la par la valeur à importer.',
  },
  UNRESOLVED_ELECTRIFICATION_VALUE: {
    kind: 'document-error',
    message:
      "Cette cellule ne permet pas d'identifier une valeur certaine pour chaque cible. Précisez les quantités, leurs unités et leurs échéances, sans condition ni approximation.",
  },
  MISSING_INDICATEUR_YEAR: electrificationFichesErrors.MISSING_INDICATEUR_YEAR,
  SOURCE_UNREADABLE: {
    kind: 'processing-error',
    message: aiPlanImportJobErrorMessages.SOURCE_UNREADABLE,
  },
  AI_VALUE_INTERPRETATION_FAILED: {
    kind: 'processing-error',
    message:
      "L'aide à la lecture de cette valeur n'a pas abouti. Réessayez l'import ou simplifiez la cellule indiquée.",
  },
  AI_ENGAGEMENT_INTERPRETATION_FAILED: {
    kind: 'processing-error',
    message:
      "Le rapprochement de cet engagement avec le catalogue n'a pas abouti. Réessayez l'import.",
  },
  INVALID_ELECTRIFICATION_VALUE_INTERPRETATION: {
    kind: 'document-error',
    message:
      "La valeur ne peut pas être interprétée sans ambiguïté. Renseignez explicitement le nombre, son unité et l'année dans la cellule indiquée.",
  },
  UNSUPPORTED_ELECTRIFICATION_DOCUMENT: {
    kind: 'document-error',
    message: `Utilisez le canevas Électrification au format ${ElectrificationImportFormatRules.label}.`,
  },
  ELECTRIFICATION_PDF_PAGE_NUMBER_ONLY: {
    kind: 'document-error',
    message:
      'Seul le numéro de cette page est lisible. Vérifiez le scan ou retirez la page si elle est vide.',
  },
  INCOMPLETE_ELECTRIFICATION_PDF: {
    kind: 'document-error',
    message:
      "Certaines pages du PDF sont vides ou n'ont pas pu être lues. Fournissez un PDF lisible sans pages vides, ou le document Word d'origine.",
  },
  AI_ELECTRIFICATION_PDF_LAYOUT_FAILED: {
    kind: 'processing-error',
    message:
      "La lecture des tableaux du PDF n'a pas abouti. Réessayez l'import ou utilisez le document Word d'origine.",
  },
  ELECTRIFICATION_PDF_LAYOUT_TIMEOUT: {
    kind: 'processing-error',
    message:
      'La lecture du tableau a dépassé le délai prévu. Réessayez avec un PDF plus lisible ou le fichier Word.',
  },
  ELECTRIFICATION_PDF_LAYOUT_TRUNCATED: {
    kind: 'processing-error',
    message:
      "La lecture du tableau s'est interrompue avant sa dernière ligne. Utilisez le document Word si possible.",
  },
  INVALID_ELECTRIFICATION_PDF_LAYOUT: {
    kind: 'document-error',
    message:
      "Les tableaux du PDF ne peuvent pas être reconstitués intégralement. Vérifiez le document ou utilisez le fichier Word d'origine.",
  },
  ELECTRIFICATION_PDF_LAYOUT_INTERPRETED: {
    kind: 'warning',
    message:
      'Les tableaux ont été reconstitués à partir du PDF. Vérifiez les engagements, les fiches et les valeurs importés avec votre document.',
  },
  UNSUPPORTED_ELECTRIFICATION_STRUCTURE: {
    kind: 'document-error',
    message:
      "La structure du formulaire n'est pas reconnue. Conservez les sections et les tableaux du canevas Électrification.",
  },
  INVALID_ELECTRIFICATION_FIELD: {
    kind: 'document-error',
    message:
      'Le champ est manquant, répété ou illisible. Vérifiez la cellule indiquée dans le document.',
  },
  MISSING_ELECTRIFICATION_AXIS: {
    kind: 'document-error',
    message:
      "Renseignez l'axe de l'action (exemple : 1 ou Axe 1), ou le titre d'un axe propre au territoire.",
  },
  INVALID_ELECTRIFICATION_AXIS: {
    kind: 'document-error',
    message:
      "Le champ Axe attend un numéro d'axe seul (exemple : 1). Pour un sous-axe, utilisez le champ Sous-axe.",
  },
  OMITTED_ELECTRIFICATION_STATUS: {
    kind: 'warning',
    message: 'Statut non reconnu. Vérifiez le statut de la fiche après import.',
  },
  DUPLICATE_ELECTRIFICATION_FIELD: {
    kind: 'document-error',
    message:
      'Ce champ est renseigné plusieurs fois. Gardez une seule ligne pour ce champ.',
  },
  MISSING_ELECTRIFICATION_SOUS_ACTION_TITLE: {
    kind: 'document-error',
    message:
      "L'intitulé de la sous-action est vide. Renseignez-le ou retirez la ligne.",
  },
  INVALID_ELECTRIFICATION_BOOLEAN: {
    kind: 'document-error',
    message:
      "Cet indicateur attend Oui ou Non, avec l'année du résultat. Une valeur numérique ne peut pas être utilisée.",
  },
  CONFLICTING_INDICATEUR_UNITS: {
    kind: 'document-error',
    message:
      "Des unités différentes sont indiquées. Gardez une seule unité, celle du catalogue si l'indicateur est référencé par code.",
  },
  CORRECTED_ELECTRIFICATION_DATES: {
    kind: 'warning',
    message: "Calendrier corrigé pendant l'import.",
  },
  DEFERRED_ELECTRIFICATION_DATES: {
    kind: 'warning',
    message:
      'Calendrier à compléter sur la fiche. Les dates initiales étaient inversées.',
  },
  ANNEXE_ELECTRIFICATION_ENGAGEMENT: {
    kind: 'warning',
    message:
      'Formulation reconnue dans le catalogue. Vérifiez le périmètre et les cibles avec la convention.',
  },
  CONFIRMED_ELECTRIFICATION_ENGAGEMENT: {
    kind: 'warning',
    message:
      "Engagement confirmé pendant l'import. Vérifiez le périmètre et les cibles avec la convention.",
  },
  INVALID_ELECTRIFICATION_DATES: {
    kind: 'document-error',
    message:
      'La date de fin est antérieure à la date de début. Corrigez les dates de cette action.',
  },
  INVALID_ELECTRIFICATION_INDICATEUR: {
    kind: 'document-error',
    message:
      "La valeur de l'indicateur est ambiguë. Renseignez une valeur numérique ou Oui/Non, avec l'année du résultat et une unité explicite.",
  },
  INVALID_ELECTRIFICATION_ENGAGEMENT_TABLE: {
    kind: 'document-error',
    message: `Tableau des engagements : les titres de colonnes ont été modifiés. Colonnes attendues : ${Object.values(
      electrificationEngagementsDocument.columns
    ).join(', ')}. Ne modifiez pas la ligne d'en-tête.`,
  },
  CONFLICTING_ELECTRIFICATION_ENGAGEMENTS: {
    kind: 'document-error',
    message:
      'Plusieurs lignes ne peuvent pas être rattachées à des engagements distincts. Vérifiez les doublons, les axes et les valeurs des engagements retenus.',
  },
  INVALID_ELECTRIFICATION_ENGAGEMENT: {
    kind: 'document-error',
    message:
      "Cet engagement n'a pas été reconnu. Ne modifiez pas la phrase de la colonne Engagement du programme. Contactez-nous avec votre document.",
  },
  INTERPRETED_ELECTRIFICATION_ENGAGEMENT: {
    kind: 'warning',
    message:
      "Rapprochement à vérifier. Le libellé du document a été rapproché par IA d'un engagement du catalogue, sans garantie d'équivalence de périmètre. Les cibles renseignées sont rattachées sans conversion. Vérifiez que ce rattachement correspond à votre intention.",
  },
  UNTOLERATED_ELECTRIFICATION_ENGAGEMENT: {
    kind: 'document-error',
    message:
      "Ce libellé nécessite un rapprochement par IA, dont la tolérance est désactivée. Utilisez le code ou le libellé de l'engagement du catalogue.",
  },
  INVALID_ELECTRIFICATION_SELECTION: {
    kind: 'document-error',
    message:
      'Indiquez Oui ou Non pour sélectionner un engagement du tableau A.',
  },
  INVALID_ELECTRIFICATION_TARGET: {
    kind: 'document-error',
    message:
      "La cible renseignée ne peut pas être importée. Saisissez une valeur en chiffres par cible renseignée, sans alternative, en respectant l'unité et l'échéance attendues.",
  },
  INCOMPATIBLE_ELECTRIFICATION_CHECKPOINT: {
    kind: 'processing-error',
    message:
      'Le point de reprise ne correspond pas au contrat ou au catalogue Électrification actuel.',
  },
  INVALID_ELECTRIFICATION_DOCUMENT: {
    kind: 'document-error',
    message:
      "Aucun engagement retenu dans le tableau A ni action renseignée dans la section B n'a été trouvé. Vérifiez que vous avez importé l'annexe remplie et non le canevas vierge.",
  },
  INVALID_ELECTRIFICATION_EXTRACTION: {
    kind: 'document-error',
    message: 'Les données extraites sont incomplètes ou invalides.',
  },
  INVALID_EXTRACTION_SOURCE: {
    kind: 'document-error',
    message:
      'La source citée ne correspond pas à la section attendue du document.',
  },
  INVALID_INTERPRETATION_SOURCE: {
    kind: 'processing-error',
    message:
      'Les interprétations doivent citer les valeurs originales du document.',
  },
  INVALID_EXTRACTION_PARENT: {
    kind: 'document-error',
    message: "L'action ne cite pas un axe ou sous-axe extrait du document.",
  },
  INVALID_EXTRACTION_REFERENCE: {
    kind: 'document-error',
    message: "Le code ou l'URL extrait n'est pas justifié par la source citée.",
  },
  CONFLICTING_EXTRACTION_REFERENCES: {
    kind: 'document-error',
    message:
      'Le champ de référence contient plusieurs références contradictoires.',
  },
  UNREADABLE_EXTRACTION_REFERENCE: {
    kind: 'document-error',
    message:
      "La destination du lien est illisible. Renseignez le code ou l'URL dans le document.",
  },
} as const satisfies Record<string, Pick<ImportIssue, 'kind' | 'message'>>;

export class ElectrificationExtractionErrors {
  static issue = createIssueFactory(electrificationExtractionErrors);

  static fromDocument(error: ReadDocumentError): ImportIssue {
    return {
      code: `ELECTRIFICATION_DOCUMENT_${error.kind.toUpperCase()}`,
      kind:
        error.kind === 'ocr_failed' || error.kind === 'timeout'
          ? 'processing-error'
          : 'document-error',
      message: `${ImportGenerationErrors.fromDocument(
        error
      )}. Réessayez avec un PDF lisible ou le document Word d'origine.`,
    };
  }

  static invalidDates(
    debut: string | null,
    fin: string | null,
    location?: string
  ): ImportIssue {
    return this.valueIssue('INVALID_ELECTRIFICATION_DATES', {
      text: `début : ${debut}, fin : ${fin}`,
      location,
    });
  }

  static unexpectedLabel(
    source: ElectrificationDocumentSource,
    expected: readonly string[]
  ): ImportIssue {
    return {
      ...this.issue('UNSUPPORTED_ELECTRIFICATION_STRUCTURE', source.location),
      message: `Libellé trouvé : "${source.text}". ${
        expected.length === 1 ? 'Libellé attendu' : 'Libellés possibles'
      } : ${expected
        .map((label) => `"${label}"`)
        .join(', ')}. Rétablissez le libellé du canevas Électrification.`,
    };
  }

  static interpretedUnit(
    source: ElectrificationDocumentSource,
    unit: string
  ): ImportIssue {
    const issue = this.issue(
      'INTERPRETED_ELECTRIFICATION_UNIT',
      source.location
    );
    return {
      ...issue,
      message: `${issue.message} Titre : "${source.text}". Unité retenue : "${unit}".`,
    };
  }

  static interpretedLabel(
    source: ElectrificationDocumentSource,
    label: string
  ): ImportIssue {
    return {
      ...this.issue('INTERPRETED_ELECTRIFICATION_LABEL', source.location),
      message: `Libellé "${source.text}" lu comme "${label}".`,
    };
  }

  static invalidTableHeader(
    cells: ElectrificationDocumentSource[],
    expected: readonly (readonly string[])[],
    location: string
  ): ImportIssue {
    const found = cells.map(({ text }) => `"${text}"`).join(' | ');
    const headers = expected
      .map((labels) => labels.map((label) => `"${label}"`).join(' | '))
      .join('\nou\n');
    return {
      ...this.issue('UNSUPPORTED_ELECTRIFICATION_STRUCTURE', location),
      message: `En-tête trouvé : ${found}.\nColonnes attendues :\n${headers}.\nRétablissez l'en-tête du canevas Électrification.`,
    };
  }

  static invalidTarget(
    source: ElectrificationDocumentSource,
    targets: ElectrificationConfig['engagements'][number]['cibles']
  ): ImportIssue {
    const issue = this.valueIssue('INVALID_ELECTRIFICATION_TARGET', source);
    const expected = targets.map(
      ({ libelleSource, uniteImport, reglesImport }) =>
        `- "${libelleSource}" : unité ${uniteImport}, année ${reglesImport.annee}.`
    );
    return {
      ...issue,
      message: `${issue.message}\nCibles attendues :\n${expected.join('\n')}`,
    };
  }

  static engagementMatch(
    code:
      | 'ANNEXE_ELECTRIFICATION_ENGAGEMENT'
      | 'INTERPRETED_ELECTRIFICATION_ENGAGEMENT'
      | 'UNTOLERATED_ELECTRIFICATION_ENGAGEMENT',
    source: Pick<ElectrificationDocumentSource, 'text' | 'location'>,
    engagement: { code: string; libelleSource: string }
  ): ImportIssue {
    const issue = this.issue(
      code,
      Locations.entity('engagement', source.text, source.location)
    );
    return {
      ...issue,
      message: `${issue.message} Document : "${source.text}". Catalogue (${engagement.code}) : "${engagement.libelleSource}".`,
    };
  }

  static rejectedValue(
    reason: DocumentValueRejection['reason'],
    source: ElectrificationDocumentSource
  ): ImportIssue {
    const codes = {
      approximation: 'APPROXIMATE_ELECTRIFICATION_VALUE',
      ambiguity: 'UNRESOLVED_ELECTRIFICATION_VALUE',
      contradiction: 'CONTRADICTORY_ELECTRIFICATION_VALUE',
      source_contradiction: 'CONTRADICTORY_ELECTRIFICATION_VALUE',
      condition: 'CONDITIONAL_ELECTRIFICATION_VALUE',
      instruction: 'INSTRUCTIONS_IN_ELECTRIFICATION_VALUE',
    } as const satisfies Record<
      DocumentValueRejection['reason'],
      keyof typeof electrificationExtractionErrors
    >;
    return this.valueIssue(codes[reason], source);
  }

  static valueIssue(
    code: keyof typeof electrificationExtractionErrors,
    source: Pick<ElectrificationDocumentSource, 'text'> & { location?: string }
  ): ImportIssue {
    const issue = this.issue(code, source.location);
    return {
      ...issue,
      message: `${issue.message} Valeur saisie : "${source.text}".`,
    };
  }
}
