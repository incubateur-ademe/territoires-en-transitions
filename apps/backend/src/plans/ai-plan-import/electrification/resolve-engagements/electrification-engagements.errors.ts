import {
  createIssueFactory,
  type ElectrificationIssue,
} from '../electrification-issue';

export const electrificationEngagementsErrors = {
  DUPLICATE_CATALOGUE_REFERENCE: {
    kind: 'configuration-error',
    message:
      "Le catalogue Électrification contient des références dupliquées. Aucune modification de votre document n'est attendue : contactez le support TeT, puis relancez l'import avec le même document.",
  },
  INVALID_CATALOGUE_PARENT: {
    kind: 'configuration-error',
    message:
      "Le catalogue Électrification contient un rattachement axe/sous-axe invalide. Aucune modification de votre document n'est attendue : contactez le support TeT, puis relancez l'import avec le même document.",
  },
  INVALID_ENGAGEMENT_MAPPING: {
    kind: 'configuration-error',
    message:
      "La configuration des engagements est incohérente dans le catalogue Électrification. Aucune modification de votre document n'est attendue : contactez le support TeT, puis relancez l'import avec le même document.",
  },
  DUPLICATE_SOURCE_KEY: {
    kind: 'document-error',
    message: 'Une clé de source est utilisée plusieurs fois dans le document.',
  },
  DUPLICATE_ENGAGEMENT: {
    kind: 'document-error',
    message: 'Un engagement est sélectionné plusieurs fois.',
  },
  UNKNOWN_ENGAGEMENT: {
    kind: 'document-error',
    message: "Le code d'engagement ne figure pas dans le catalogue.",
  },
  DUPLICATE_TARGET_KEY: {
    kind: 'document-error',
    message: 'Une cible est renseignée plusieurs fois pour cet engagement.',
  },
  UNKNOWN_TARGET_KEY: {
    kind: 'document-error',
    message: "Cette cible ne correspond pas à l'engagement sélectionné.",
  },
  UNKNOWN_AXIS: {
    kind: 'document-error',
    message:
      "Le numéro d'axe ne figure pas dans le catalogue. Vérifiez le numéro dans le champ Axe de l'action à partir du référentiel fourni avec le canevas.",
  },
  FREE_ELECTRIFICATION_AXIS: {
    kind: 'warning',
    message:
      "Aucun numéro d'axe n'est renseigné : ce libellé crée un axe libre, distinct des axes du catalogue, même si leurs intitulés sont proches. Pour rattacher l'action à un axe du catalogue, renseignez son numéro dans le champ Axe.",
  },
  FREE_ELECTRIFICATION_SUB_AXIS: {
    kind: 'warning',
    message:
      "Aucun numéro de sous-axe n'est renseigné : ce libellé crée un sous-axe libre sous l'axe indiqué. Pour utiliser un sous-axe du catalogue, renseignez son numéro dans le champ Sous-axe (exemple : 1.1) et celui de son axe parent dans le champ Axe.",
  },

  UNKNOWN_SUB_AXIS: {
    kind: 'document-error',
    message:
      "Le numéro de sous-axe ne figure pas dans le catalogue. Vérifiez le numéro dans le champ Sous-axe de l'action à partir du référentiel fourni avec le canevas (format attendu : 1.1).",
  },
  INVALID_SUB_AXIS_PARENT: {
    kind: 'document-error',
    message:
      "Le sous-axe ne dépend pas de l'axe indiqué dans le document. Vérifiez le rattachement des champs Axe et Sous-axe de l'action à partir du référentiel fourni avec le canevas.",
  },
  INVALID_ELECTRIFICATION_INPUT: {
    kind: 'document-error',
    message: "Les données extraites de l'annexe sont incomplètes ou invalides.",
  },
  UNAUTHORIZED: {
    kind: 'processing-error',
    message: "Vous n'avez pas les droits nécessaires pour importer ce plan.",
  },
  ELECTRIFICATION_CATALOGUE_UNREADABLE: {
    kind: 'processing-error',
    message:
      'Le catalogue Électrification ne peut pas être chargé pour le moment. Réessayez plus tard ; le document est conservé.',
  },
  UNSUPPORTED_ELECTRIFICATION_CATALOGUE: {
    kind: 'configuration-error',
    message:
      "Cette version du catalogue Électrification est indisponible. Contactez le support TeT pour rétablir son accès, puis relancez l'import avec le même document.",
  },
  INDICATEUR_RESOLUTION_FAILED: {
    kind: 'processing-error',
    message: "Les indicateurs n'ont pas pu être vérifiés. Réessayez plus tard.",
  },
  MISSING_ENGAGEMENT_INDICATEUR: {
    kind: 'configuration-error',
    message:
      "Un indicateur d'engagement attendu est absent ou inaccessible dans le catalogue. Contactez le support TeT pour le vérifier, puis relancez l'import avec le même document.",
  },
  UNVALIDATED_ENGAGEMENT_INDICATEUR: {
    kind: 'configuration-error',
    message:
      "La correspondance de cet indicateur d'engagement n'est pas encore validée dans le catalogue. Contactez le support TeT pour la faire valider, puis relancez l'import avec le même document.",
  },
  INCOMPATIBLE_ENGAGEMENT_INDICATEUR: {
    kind: 'configuration-error',
    message:
      "L'unité ou la périodicité de cet indicateur est incohérente dans le catalogue. Contactez le support TeT pour la corriger, puis relancez l'import avec le même document.",
  },
  INVALID_ENGAGEMENT_UNIT: {
    kind: 'document-error',
    message: "L'unité de la cible ne correspond pas à celle de l'engagement.",
  },
  INVALID_ENGAGEMENT_PERIOD: {
    kind: 'document-error',
    message:
      "La cible doit utiliser l'unité et l'année attendues dans le catalogue.",
  },
  INVALID_ENGAGEMENT_VALUE: {
    kind: 'document-error',
    message:
      'La valeur doit respecter les bornes définies pour cette cible dans le catalogue.',
  },
  EMPTY_ENGAGEMENT_TARGET: {
    kind: 'warning',
    message: "La cible de cet engagement n'est pas renseignée.",
  },
  INCONSISTENT_ENGAGEMENT_TARGETS: {
    kind: 'document-error',
    message: 'La valeur dépasse celle de la cible qui définit son plafond.',
  },
} as const satisfies Record<
  string,
  Pick<ElectrificationIssue, 'kind' | 'message'>
>;

export type ElectrificationEngagementsErrorCode =
  keyof typeof electrificationEngagementsErrors;

export const electrificationEngagementsIssue = createIssueFactory(
  electrificationEngagementsErrors
);

/** Messages contextualisés des contrôles d'engagements. */
export class ElectrificationEngagementsErrors {
  static unknownAxis(
    numero: number,
    available: readonly number[],
    location?: string
  ): ElectrificationIssue {
    return {
      ...electrificationEngagementsIssue('UNKNOWN_AXIS', location),
      message: `L'axe ${numero} ne figure pas dans le catalogue. Axes disponibles : ${available.join(
        ', '
      )}. Vérifiez le champ Axe dans le référentiel fourni avec le canevas.`,
    };
  }

  static unknownSubAxis(
    numero: string,
    available: readonly string[],
    location?: string
  ): ElectrificationIssue {
    return {
      ...electrificationEngagementsIssue('UNKNOWN_SUB_AXIS', location),
      message: `Le sous-axe ${numero} ne figure pas dans le catalogue. Sous-axes disponibles pour cet axe : ${
        available.join(', ') || 'aucun'
      }. Vérifiez le champ Sous-axe dans le référentiel fourni avec le canevas.`,
    };
  }

  static invalidUnit(unit: string, location?: string): ElectrificationIssue {
    return {
      ...electrificationEngagementsIssue('INVALID_ENGAGEMENT_UNIT', location),
      message: `Renseignez la cible en ${unit}.`,
    };
  }

  static invalidPeriod(
    unit: string,
    year: number,
    location?: string
  ): ElectrificationIssue {
    return {
      ...electrificationEngagementsIssue('INVALID_ENGAGEMENT_PERIOD', location),
      message: `Renseignez la cible en ${unit} pour l'année ${year}.`,
    };
  }

  static freeAxis(
    code: 'FREE_ELECTRIFICATION_AXIS' | 'FREE_ELECTRIFICATION_SUB_AXIS',
    titre: string,
    location?: string
  ): ElectrificationIssue {
    const issue = electrificationEngagementsIssue(code, location);
    return {
      ...issue,
      message: `${issue.message} Libellé saisi : "${titre}".`,
    };
  }

  static duplicate(code: string, location?: string): ElectrificationIssue {
    return {
      ...electrificationEngagementsIssue('DUPLICATE_ENGAGEMENT', location),
      message: `L'engagement ${code} est sélectionné plusieurs fois. Gardez une seule ligne pour cet engagement.`,
    };
  }

  static outOfBounds(
    {
      value,
      unit,
      minimum,
      maximum,
    }: {
      value: number;
      unit: string;
      minimum: number | null;
      maximum: number | null;
    },
    location?: string
  ): ElectrificationIssue {
    const bounds =
      minimum !== null && maximum !== null
        ? `entre ${minimum} et ${maximum}`
        : minimum !== null
        ? `supérieure ou égale à ${minimum}`
        : `inférieure ou égale à ${maximum}`;
    return {
      ...electrificationEngagementsIssue('INVALID_ENGAGEMENT_VALUE', location),
      message: `Vous avez saisi ${value} ${unit}. Renseignez une valeur ${bounds} ${unit}.`,
    };
  }

  static inconsistentTargets(
    {
      value,
      unit,
      ceilingLabel,
      ceilingValue,
    }: {
      value: number;
      unit: string;
      ceilingLabel: string;
      ceilingValue: number;
    },
    location?: string
  ): ElectrificationIssue {
    return {
      ...electrificationEngagementsIssue(
        'INCONSISTENT_ENGAGEMENT_TARGETS',
        location
      ),
      message: `La valeur saisie (${value} ${unit}) ne peut pas dépasser la cible "${ceilingLabel}" (${ceilingValue} ${unit}).`,
    };
  }
}
