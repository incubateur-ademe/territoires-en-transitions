import { extractReferencesFromExpression } from '@tet/backend/collectivites/personnalisations/services/personnalisation-expression-reference-extractor';
import { verifyPersonnalisationExpressionReferences } from '@tet/backend/collectivites/personnalisations/services/verify-personnalisation-expression-references';
import { ReferencedIndicateur } from '@tet/backend/indicateurs/valeurs/referenced-indicateur.dto';
import { regleTypeEnumValues } from '@tet/domain/collectivites';
import { ActionQuestion, ReferentielId } from '@tet/domain/referentiels';
import { uniqBy, upperFirst } from 'es-toolkit';
import { ImportActionDefinition } from './import-action-definition.dto';
import {
  ExpressionToVerify,
  IndicateurCibleLimiteReference,
  IndicateurForVerification,
  IndicateurReference,
  ScoreVerificationData,
  ParseExpression,
  QuestionForVerification,
  ScoreQuestionReference,
  VerifyReferentielExpressionsInput,
} from './verify-referentiel-expressions.types';

const REGLE_TYPE_LABELS: Record<string, string> = {
  score: 'score',
  desactivation: 'désactivation',
  reduction: 'réduction',
};

function getRuleTypeLabel(ruleType: string): string {
  return REGLE_TYPE_LABELS[ruleType] ?? ruleType;
}

const REFERENTIELS_WITH_LEGACY_TYPE_SYNDICAT: Set<ReferentielId> = new Set([
  'cae',
  'eci',
]);

export function normalizeTypeSyndicatExpressions(input: {
  referentielId: ReferentielId;
  expression: string;
}): string {
  const { referentielId, expression } = input;
  if (!REFERENTIELS_WITH_LEGACY_TYPE_SYNDICAT.has(referentielId)) {
    return expression;
  }
  /**
   * On remplace identite(type, syndicat) par identite(soustype, syndicat) pour les référentiels qui ont le sous-type syndicat
   * pour assurer la compatibilité avec les expressions de personnalisation existantes.
   */
  return expression.replaceAll(
    'identite(type, syndicat)',
    'identite(soustype, syndicat)'
  );
}

export function buildActionId(
  referentielId: ReferentielId,
  identifiant: string
): string {
  return `${referentielId}_${identifiant}`;
}

function buildExpressionsToVerify(
  referentielId: ReferentielId,
  actions: Array<
    Pick<
      ImportActionDefinition,
      'identifiant' | 'desactivation' | 'reduction' | 'score'
    >
  >
): ExpressionToVerify[] {
  return actions.flatMap((action) => {
    const actionId = buildActionId(referentielId, action.identifiant);
    return regleTypeEnumValues
      .filter((ruleType): ruleType is typeof ruleType & string =>
        Boolean(action[ruleType])
      )
      .map((ruleType) => ({
        actionId,
        ruleType,
        expression: String(action[ruleType]),
      }));
  });
}

type ExtractIndicateurs = (expression: string) => ReferencedIndicateur[] | null;

export function buildIndicateurReferences(input: {
  referentielId: ReferentielId;
  actions: Array<
    Pick<ImportActionDefinition, 'identifiant' | 'exprScore' | 'indicateurs'>
  >;
  extractIndicateurs: ExtractIndicateurs;
}): IndicateurReference[] {
  const { referentielId, actions, extractIndicateurs } = input;

  return actions.flatMap((action): IndicateurReference[] => {
    const actionId = buildActionId(referentielId, action.identifiant);

    const scoreReference = action.exprScore
      ? buildScoreIndicateurReference(
          actionId,
          action.exprScore,
          extractIndicateurs
        )
      : [];

    const listReference = action.indicateurs
      ? [
          {
            actionId,
            scoreExpression: null,
            referencedIndicateurs: action.indicateurs.map((identifiant) => ({
              identifiant,
              optional: false,
              tokens: [],
            })),
          },
        ]
      : [];

    return [...scoreReference, ...listReference];
  });
}

function buildScoreIndicateurReference(
  actionId: string,
  scoreExpression: string,
  extractIndicateurs: ExtractIndicateurs
): IndicateurReference[] {
  const referencedIndicateurs = extractIndicateurs(scoreExpression);
  if (!referencedIndicateurs) return [];

  return [
    {
      actionId,
      scoreExpression,
      referencedIndicateurs,
    },
  ];
}

type ExtractQuestions = (
  expression: string
) => ScoreQuestionReference['questions'] | null;

export function buildScoreQuestionReferences(input: {
  referentielId: ReferentielId;
  actions: Array<Pick<ImportActionDefinition, 'identifiant' | 'exprScore'>>;
  extractQuestions: ExtractQuestions;
}): ScoreQuestionReference[] {
  const { referentielId, actions, extractQuestions } = input;

  return actions.flatMap(({ identifiant, exprScore }) => {
    const questions = exprScore ? extractQuestions(exprScore) : null;
    return questions?.length
      ? [{ actionId: buildActionId(referentielId, identifiant), questions }]
      : [];
  });
}

/**
 * Lie les questions de personnalisation aux actions qu'elles affectent, via :
 * - les règles de personnalisation de l'action
 * - son `exprScore`
 * - les expressions cible/limite des indicateurs utilisés par son `exprScore`
 */
export function buildQuestionActionRelations(input: {
  referentielId: ReferentielId;
  actions: Array<
    Pick<
      ImportActionDefinition,
      'identifiant' | 'desactivation' | 'reduction' | 'score'
    >
  >;
  scoreVerificationData: ScoreVerificationData;
}): ActionQuestion[] {
  const { referentielId, actions, scoreVerificationData } = input;

  const actionExpressions = [
    ...buildExpressionsToVerify(referentielId, actions),
    ...buildIndicateurExpressions(scoreVerificationData),
  ];

  const relations = [
    ...actionExpressions.map(({ actionId, expression }) => ({
      actionId,
      questions: extractReferencesFromExpression(expression).questions,
    })),
    ...scoreVerificationData.scoreQuestionReferences,
  ].flatMap(({ actionId, questions }) =>
    questions.map(({ questionId }) => ({ actionId, questionId }))
  );

  return uniqBy(
    relations,
    ({ actionId, questionId }) => `${actionId}:${questionId}`
  );
}

function buildIndicateurExpressions({
  indicateurReferences,
  indicateurIdByIdentifiant,
  indicateurDefinitions,
}: ScoreVerificationData): Array<{
  actionId: string;
  expression: string;
}> {
  const { cible, limite } = buildCibleLimiteReferences(
    indicateurReferences,
    indicateurIdByIdentifiant
  );
  const indicateurById = new Map(
    indicateurDefinitions.map((indicateur) => [indicateur.id, indicateur])
  );

  return [
    ...cible.map(({ actionId, indicateurId }) => ({
      actionId,
      expression: indicateurById.get(indicateurId)?.exprCible,
    })),
    ...limite.map(({ actionId, indicateurId }) => ({
      actionId,
      expression: indicateurById.get(indicateurId)?.exprSeuil,
    })),
  ].flatMap(({ actionId, expression }) =>
    expression ? [{ actionId, expression }] : []
  );
}

function buildCibleLimiteReferences(
  references: IndicateurReference[],
  indicateurIdByIdentifiant: Record<string, number>
): {
  cible: IndicateurCibleLimiteReference[];
  limite: IndicateurCibleLimiteReference[];
} {
  const referencesWithScoreExpression = references.filter(
    (
      reference
    ): reference is IndicateurReference & { scoreExpression: string } =>
      Boolean(reference.scoreExpression)
  );

  const allCibleLimiteReferences = referencesWithScoreExpression.flatMap(
    (reference) =>
      (reference.referencedIndicateurs ?? [])
        .filter(
          (indicateur) =>
            indicateurIdByIdentifiant[indicateur.identifiant] !== undefined
        )
        .map((indicateur) => ({
          referenceValue: {
            indicateurId: indicateurIdByIdentifiant[indicateur.identifiant],
            actionId: reference.actionId,
            scoreExpression: reference.scoreExpression,
          },
          tokens: indicateur.tokens,
        }))
  );

  return {
    cible: allCibleLimiteReferences
      .filter((reference) => reference.tokens.includes('cible'))
      .map((reference) => reference.referenceValue),
    limite: allCibleLimiteReferences
      .filter((reference) => reference.tokens.includes('limite'))
      .map((reference) => reference.referenceValue),
  };
}

function buildRuleExpressionLabel(actionId: string, ruleType: string): string {
  return `l'expression de ${getRuleTypeLabel(
    ruleType
  )} de l'action ${actionId}`;
}

function verifyPersonnalisationExpressions(input: {
  expressions: ExpressionToVerify[];
  questions: QuestionForVerification[];
  actionIds: string[];
  parseExpression: ParseExpression;
  referentielId: ReferentielId;
}): string[] {
  const { expressions, questions, actionIds, parseExpression, referentielId } =
    input;

  const { syntaxErrors, validExpressions } = expressions.reduce<{
    syntaxErrors: string[];
    validExpressions: ExpressionToVerify[];
  }>(
    (accumulator, expressionToVerify) => {
      const result = parseExpression(expressionToVerify.expression);
      if (result.success) {
        accumulator.validExpressions.push(expressionToVerify);
      } else {
        accumulator.syntaxErrors.push(
          `${upperFirst(
            buildRuleExpressionLabel(
              expressionToVerify.actionId,
              expressionToVerify.ruleType
            )
          )} contient une erreur de syntaxe ${result.error}`
        );
      }
      return accumulator;
    },
    { syntaxErrors: [], validExpressions: [] }
  );

  const semanticErrors = validExpressions.flatMap((expressionToVerify) => {
    const references = extractReferencesFromExpression(
      expressionToVerify.expression
    );
    return verifyPersonnalisationExpressionReferences(references, {
      label: buildRuleExpressionLabel(
        expressionToVerify.actionId,
        expressionToVerify.ruleType
      ),
      questions,
      actionIds,
      allowLegacyTypeSyndicat:
        REFERENTIELS_WITH_LEGACY_TYPE_SYNDICAT.has(referentielId),
    });
  });

  return [...syntaxErrors, ...semanticErrors];
}

function verifyScoreExpressions(input: {
  referentielId: ReferentielId;
  actions: Array<Pick<ImportActionDefinition, 'identifiant' | 'exprScore'>>;
  parseExpression: ParseExpression;
}): string[] {
  const { referentielId, actions, parseExpression } = input;

  return actions
    .filter((action): action is typeof action & { exprScore: string } =>
      Boolean(action.exprScore)
    )
    .flatMap((action) => {
      const result = parseExpression(action.exprScore);
      if (result.success) return [];

      const actionId = buildActionId(referentielId, action.identifiant);
      return [
        `L'expression de score de l'action ${actionId} contient une erreur de syntaxe ${result.error}`,
      ];
    });
}

function verifyScoreQuestions(
  references: ScoreQuestionReference[],
  questions: QuestionForVerification[]
): string[] {
  return references.flatMap((reference) =>
    verifyPersonnalisationExpressionReferences(
      {
        questions: reference.questions,
        identiteFields: [],
        scores: [],
        demarches: [],
      },
      {
        label: `l'expression de score de l'action ${reference.actionId}`,
        questions,
      }
    )
  );
}

function verifyIndicateursExist(
  references: IndicateurReference[],
  indicateurIdByIdentifiant: Record<string, number>
): string[] {
  const seen = new Set<string>();

  return references.flatMap((reference) => {
    const identifiants = (reference.referencedIndicateurs ?? []).map(
      (indicateur) => indicateur.identifiant
    );

    return identifiants
      .filter((identifiant) => {
        if (seen.has(identifiant)) return false;
        seen.add(identifiant);
        return !indicateurIdByIdentifiant[identifiant];
      })
      .map((identifiant) => {
        const source = reference.scoreExpression
          ? `expression "${reference.scoreExpression}"`
          : 'liste indicateurs';
        return `L'indicateur "${identifiant}" référencé dans ${source} de l'action ${reference.actionId} n'existe pas`;
      });
  });
}

function verifyIndicateurCibleOrLimite(
  type: 'cible' | 'limite',
  references: IndicateurCibleLimiteReference[],
  indicateurs: IndicateurForVerification[]
): string[] {
  const expressionField = type === 'cible' ? 'exprCible' : 'exprSeuil';

  return references.flatMap((reference) => {
    const indicateur = indicateurs.find(
      (candidate) => candidate.id === reference.indicateurId
    );

    if (indicateur?.[expressionField]) return [];

    return [
      `L'expression ${type} manquante pour l'indicateur "${
        indicateur?.identifiantReferentiel ?? ''
      }" utilisé dans l'expression "${reference.scoreExpression}" de l'action ${
        reference.actionId
      }`,
    ];
  });
}

function verifyCibleLimiteExpressions(
  references: IndicateurReference[],
  indicateurIdByIdentifiant: Record<string, number>,
  indicateurs: IndicateurForVerification[]
): string[] {
  const { cible, limite } = buildCibleLimiteReferences(
    references,
    indicateurIdByIdentifiant
  );

  if (!cible.length && !limite.length) return [];

  return [
    ...verifyIndicateurCibleOrLimite('cible', cible, indicateurs),
    ...verifyIndicateurCibleOrLimite('limite', limite, indicateurs),
  ];
}

export function verifyReferentielExpressions(
  input: VerifyReferentielExpressionsInput
): string[] {
  const {
    referentielId,
    actions,
    questions,
    scoreQuestionReferences,
    indicateurReferences,
    indicateurIdByIdentifiant,
    indicateurDefinitions,
    parsePersonnalisationExpression,
    parseScoreExpression,
  } = input;

  const actionIds = actions.map((action) =>
    buildActionId(referentielId, action.identifiant)
  );

  const expressions = buildExpressionsToVerify(referentielId, actions);

  return [
    // 1. Syntax and semantics of personalisation expressions (desactivation, reduction, score)
    ...verifyPersonnalisationExpressions({
      expressions,
      questions,
      actionIds,
      parseExpression: parsePersonnalisationExpression,
      referentielId,
    }),
    // 2. Syntax of score expressions (exprScore)
    ...verifyScoreExpressions({
      referentielId,
      actions,
      parseExpression: parseScoreExpression,
    }),
    // 3. Questions referenced in score expressions
    ...verifyScoreQuestions(scoreQuestionReferences, questions),
    // 4. Existence of referenced indicators in score expressions and lists
    ...verifyIndicateursExist(indicateurReferences, indicateurIdByIdentifiant),
    // 5. Presence of cible/limite expressions for each indicator used via cible() or limite()
    ...verifyCibleLimiteExpressions(
      indicateurReferences,
      indicateurIdByIdentifiant,
      indicateurDefinitions
    ),
  ];
}
