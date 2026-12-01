import {
  extractTitleNumber,
  stripTitleNumber,
} from '../../../ai-plan-import/adapters/normalize-plan-labels';
import { normalizeTitle } from '../../../ai-plan-import/pipeline/extract-actions/merge-chunk-actions';
import { titlesMatch } from '../../../ai-plan-import/pipeline/extract-actions/similar-titles';
import { FicheMatchKind } from '../models/plan-restructuration';

type FicheInput = { id: number; titre: string | null };
type ActionInput = { titre: string };
type FicheMatch = {
  ficheId: number;
  match: FicheMatchKind;
  actionIndex: number | null;
};

type Pass = {
  kind: FicheMatchKind;
  isCandidate: (fiche: string, action: string) => boolean;
};

const PASSES: Pass[] = [
  {
    kind: 'numero',
    isCandidate: (fiche, action) => {
      const number = extractTitleNumber(fiche);
      return (
        number !== null &&
        number === extractTitleNumber(action) &&
        titlesMatch(stripTitleNumber(fiche), stripTitleNumber(action))
      );
    },
  },
  {
    kind: 'titre_exact',
    isCandidate: (fiche, action) => {
      const key = normalizeTitle(stripTitleNumber(fiche));
      return key !== '' && key === normalizeTitle(stripTitleNumber(action));
    },
  },
  {
    kind: 'titre_proche',
    isCandidate: (fiche, action) =>
      titlesMatch(stripTitleNumber(fiche), stripTitleNumber(action)),
  },
];

/**
 * Une mauvaise correspondance déplace et enrichit la mauvaise fiche : un
 * couple n'est retenu que s'il est unique dans les deux sens parmi ce qui
 * reste, sinon la fiche est `ambigu` (ou `aucun` sans aucun candidat).
 */
export const matchFiches = (
  fiches: FicheInput[],
  actions: ActionInput[]
): FicheMatch[] => {
  const matched = new Map<
    number,
    { match: FicheMatchKind; actionIndex: number }
  >();
  const hadCandidate = new Set<number>();
  const usableActions = actions.map((a) => a.titre.trim() !== '');

  for (const pass of PASSES) {
    const candidates = new Map<number, number[]>();
    fiches.forEach((fiche, ficheIndex) => {
      const titre = fiche.titre?.trim();
      if (!titre || matched.has(fiche.id)) {
        return;
      }
      const actionIndexes = actions.flatMap((action, actionIndex) =>
        usableActions[actionIndex] &&
        ![...matched.values()].some((m) => m.actionIndex === actionIndex) &&
        pass.isCandidate(titre, action.titre)
          ? [actionIndex]
          : []
      );
      if (actionIndexes.length > 0) {
        candidates.set(ficheIndex, actionIndexes);
        hadCandidate.add(fiche.id);
      }
    });

    const fichesByAction = new Map<number, number[]>();
    candidates.forEach((actionIndexes, ficheIndex) =>
      actionIndexes.forEach((actionIndex) =>
        fichesByAction.set(actionIndex, [
          ...(fichesByAction.get(actionIndex) ?? []),
          ficheIndex,
        ])
      )
    );

    candidates.forEach((actionIndexes, ficheIndex) => {
      if (
        actionIndexes.length === 1 &&
        fichesByAction.get(actionIndexes[0])?.length === 1
      ) {
        matched.set(fiches[ficheIndex].id, {
          match: pass.kind,
          actionIndex: actionIndexes[0],
        });
      }
    });
  }

  return fiches.map(({ id }) => {
    const found = matched.get(id);
    if (found) {
      return { ficheId: id, ...found };
    }
    return {
      ficheId: id,
      match: hadCandidate.has(id) ? 'ambigu' : 'aucun',
      actionIndex: null,
    };
  });
};
