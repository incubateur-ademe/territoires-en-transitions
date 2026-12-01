import { extractTitleNumber } from '../../../ai-plan-import/adapters/normalize-plan-labels';
import { MAX_FICHE_TITLE_LENGTH } from '../../../ai-plan-import/adapters/extracted-action-to-import-action';
import {
  axisPathOf,
  ExtractedAction,
  isPinnedAction,
} from '../../../ai-plan-import/models/extracted-action';
import { matchFiches } from '../match-fiches/match-fiches.rules';
import {
  PlanRestructurationMotif,
  PlanRestructurationProposition,
  PlanRestructurationStatus,
  PropositionFiche,
} from '../models/plan-restructuration';
import {
  ENRICHMENT_MIN_CONFIDENCE,
  RESTRUCTURATION_MIN_COVERAGE,
} from '../restructure-plan.constants';

const isMatched = (match: PropositionFiche['match']): boolean =>
  match === 'numero' || match === 'titre_exact' || match === 'titre_proche';

const buildNumberedTitle = (numero: string, titre: string): string => {
  const prefix = `${numero} `;
  const room = MAX_FICHE_TITLE_LENGTH - prefix.length;
  return titre.length > room
    ? `${prefix}${titre.slice(0, Math.max(room - 3, 0))}...`
    : `${prefix}${titre}`;
};

const shouldEnrich = (action: ExtractedAction): boolean =>
  isPinnedAction(action) ||
  (action.confidence !== null &&
    action.confidence.score >= ENRICHMENT_MIN_CONFIDENCE);

export const buildProposition = (input: {
  document: PlanRestructurationProposition['document'];
  fiches: { id: number; titre: string | null }[];
  actions: ExtractedAction[];
}): {
  proposition: PlanRestructurationProposition;
  status: Extract<PlanRestructurationStatus, 'proposee' | 'a_relire'>;
  motif: Extract<PlanRestructurationMotif, 'seuil_non_atteint'> | null;
} => {
  const { document, fiches, actions } = input;
  const matches = matchFiches(fiches, actions);
  const titreById = new Map(fiches.map((fiche) => [fiche.id, fiche.titre]));

  const actionsByNumber = new Map<string, number>();
  for (const action of actions) {
    const numero = extractTitleNumber(action.titre);
    if (numero !== null) {
      actionsByNumber.set(numero, (actionsByNumber.get(numero) ?? 0) + 1);
    }
  }

  const propositionFiches: PropositionFiche[] = matches.map(
    ({ ficheId, match, actionIndex }) => {
      const matchedAction =
        isMatched(match) && actionIndex !== null ? actions[actionIndex] : null;
      if (!matchedAction) {
        return {
          ficheId,
          match,
          actionIndex,
          axisPath: [],
          titre: null,
          enrich: false,
        };
      }
      const ficheTitre = titreById.get(ficheId) ?? null;
      const numero = extractTitleNumber(matchedAction.titre);
      const numbered =
        ficheTitre !== null &&
        extractTitleNumber(ficheTitre) === null &&
        numero !== null &&
        actionsByNumber.get(numero) === 1;
      return {
        ficheId,
        match,
        actionIndex,
        axisPath: axisPathOf(matchedAction),
        titre: numbered ? buildNumberedTitle(numero, ficheTitre) : null,
        enrich: shouldEnrich(matchedAction),
      };
    }
  );

  const rapprochees = propositionFiches.filter((fiche) =>
    isMatched(fiche.match)
  ).length;
  const usedIndexes = new Set(
    propositionFiches.flatMap((fiche) =>
      fiche.actionIndex === null ? [] : [fiche.actionIndex]
    )
  );
  const coverage = fiches.length === 0 ? 0 : rapprochees / fiches.length;
  const belowThreshold =
    fiches.length === 0 || coverage < RESTRUCTURATION_MIN_COVERAGE;

  return {
    proposition: {
      version: 1,
      document,
      actions,
      fiches: propositionFiches,
      stats: {
        fiches: fiches.length,
        rapprochees,
        actionsSansFiche: actions.length - usedIndexes.size,
        coverage,
      },
    },
    status: belowThreshold ? 'a_relire' : 'proposee',
    motif: belowThreshold ? 'seuil_non_atteint' : null,
  };
};
