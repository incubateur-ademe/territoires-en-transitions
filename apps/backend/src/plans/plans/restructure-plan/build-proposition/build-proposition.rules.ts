import {
  capExtractedActionTitles,
  MAX_FICHE_TITLE_LENGTH,
} from '../../../ai-plan-import/adapters/extracted-action-to-import-action';
import {
  extractTitleNumber,
  normalizeTitleNumbers,
  unifyAxisLabels,
} from '../../../ai-plan-import/adapters/normalize-plan-labels';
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

// « 12 Titre », « 5 nouvelles plateformes » : déjà numérotée, ou un nombre
// qu'on ne distingue pas d'un numéro ; on n'y ajoute jamais rien.
const startsWithDigit = (titre: string): boolean => /^\s*\d/u.test(titre);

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

/**
 * Numéro de chaque action normalisée, lu sur le titre brut : normalizeExtractedActions
 * réécrit « Fiche n°12 : Titre » en « 12 Titre », où un nombre seul ne se lit
 * plus comme un numéro (« 10 bornes de recharge »). Deux titres bruts qui
 * donnent le même titre normalisé avec des numéros différents : aucun numéro.
 */
export const extractActionNumeros = (
  rawActions: ExtractedAction[],
  actions: ExtractedAction[]
): (string | null)[] => {
  const numeroByTitre = new Map<string, string | null>();
  const conflicting = new Set<string>();
  for (const raw of rawActions) {
    // Mêmes étapes de titre que normalizeExtractedActions : coupe puis numéro.
    const [normalized] = normalizeTitleNumbers(capExtractedActionTitles([raw]));
    const numero = extractTitleNumber(raw.titre);
    if (
      numeroByTitre.has(normalized.titre) &&
      numeroByTitre.get(normalized.titre) !== numero
    ) {
      conflicting.add(normalized.titre);
    }
    numeroByTitre.set(normalized.titre, numero);
  }
  return actions.map(({ titre }) =>
    conflicting.has(titre) ? null : numeroByTitre.get(titre) ?? null
  );
};

export const buildProposition = (input: {
  document: PlanRestructurationProposition['document'];
  fiches: { id: number; titre: string | null }[];
  actions: ExtractedAction[];
  /** Alignés sur `actions` (voir extractActionNumeros). */
  numeros?: (string | null)[];
}): {
  proposition: PlanRestructurationProposition;
  status: Extract<PlanRestructurationStatus, 'proposee' | 'a_relire'>;
  motif: Extract<PlanRestructurationMotif, 'seuil_non_atteint'> | null;
} => {
  const { document, fiches, actions } = input;
  const numeros = actions.map(
    (action, index) =>
      input.numeros?.[index] ?? extractTitleNumber(action.titre)
  );
  const matches = matchFiches(
    fiches,
    actions.map((action, index) => ({
      titre: action.titre,
      numero: numeros[index],
    }))
  );
  const titreById = new Map(fiches.map((fiche) => [fiche.id, fiche.titre]));

  const actionsByNumber = new Map<string, number>();
  for (const numero of numeros) {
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
      const numero = actionIndex === null ? null : numeros[actionIndex];
      const numbered =
        ficheTitre !== null &&
        !startsWithDigit(ficheTitre) &&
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
      numeros,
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

/**
 * Rejoue l'unification des libellés d'axes sur une proposition enregistrée :
 * celles d'avant la fusion de « Axe 1 : Titre » et « Axe : Titre » créeraient
 * deux axes. Sans effet sur une proposition déjà unifiée.
 */
export const unifyPropositionAxes = (
  proposition: PlanRestructurationProposition
): PlanRestructurationProposition => {
  const actions = unifyAxisLabels(proposition.actions);
  return {
    ...proposition,
    actions,
    fiches: proposition.fiches.map((fiche) => {
      const action =
        fiche.actionIndex === null ? undefined : actions[fiche.actionIndex];
      return fiche.axisPath.length > 0 && action
        ? { ...fiche, axisPath: axisPathOf(action) }
        : fiche;
    }),
  };
};
