import {
  extractTitleNumber,
  stripTitleNumber,
} from '../../../ai-plan-import/adapters/normalize-plan-labels';
import { normalizeTitle } from '../../../ai-plan-import/pipeline/extract-actions/merge-chunk-actions';
import { titlesMatch } from '../../../ai-plan-import/pipeline/extract-actions/similar-titles';
import { FicheMatchKind } from '../models/plan-restructuration';

type FicheInput = { id: number; titre: string | null };
/** `numero` : lu avant normalisation ; absent, il se lit sur le titre. */
type ActionInput = { titre: string; numero?: string | null };
type FicheMatch = {
  ficheId: number;
  match: FicheMatchKind;
  actionIndex: number | null;
};

/** Titre, numéro et titre sans numéro. */
type Titled = { numero: string | null; bare: string };

type Pass = {
  kind: FicheMatchKind;
  isCandidate: (fiche: Titled, action: Titled) => boolean;
};

const NUMBERING_WORDS = new Set([
  'fiche',
  'fiches',
  'action',
  'actions',
  'mesure',
  'n',
  'no',
]);

// « Fiche 12 » : un numéro seul ne désigne pas une fiche.
const hasContent = (titre: string): boolean =>
  stripTitleNumber(titre)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some(
      (word) => word !== '' && !/^\d+$/.test(word) && !NUMBERING_WORDS.has(word)
    );

const titledFiche = (titre: string): Titled => ({
  numero: extractTitleNumber(titre),
  bare: stripTitleNumber(titre),
});

// Normalisé, « Fiche n°12 : Titre » est devenu « 12 Titre » : le numéro connu
// se retire tel quel, stripTitleNumber ne le reconnaîtrait plus.
const titledAction = ({ titre, numero }: ActionInput): Titled => {
  const resolved = numero ?? extractTitleNumber(titre);
  return {
    numero: resolved,
    bare:
      resolved !== null && titre.startsWith(`${resolved} `)
        ? titre.slice(resolved.length).trim()
        : stripTitleNumber(titre),
  };
};

const isExact = (fiche: Titled, action: Titled): boolean => {
  const key = normalizeTitle(fiche.bare);
  return key !== '' && key === normalizeTitle(action.bare);
};

const isClose = (fiche: Titled, action: Titled): boolean =>
  titlesMatch(fiche.bare, action.bare);

const PASSES: Pass[] = [
  {
    kind: 'numero',
    isCandidate: (fiche, action) =>
      fiche.numero !== null &&
      fiche.numero === action.numero &&
      isClose(fiche, action),
  },
  { kind: 'titre_exact', isCandidate: isExact },
  // Jamais moins large que la passe exacte : sinon elle trancherait une égalité.
  {
    kind: 'titre_proche',
    isCandidate: (fiche, action) =>
      isExact(fiche, action) || isClose(fiche, action),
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
  const titledActions = actions.map(titledAction);
  const usableActions = titledActions.map(({ bare }) => hasContent(bare));

  for (const pass of PASSES) {
    const candidates = new Map<number, number[]>();
    fiches.forEach((fiche, ficheIndex) => {
      const titre = fiche.titre?.trim();
      if (!titre || !hasContent(titre) || matched.has(fiche.id)) {
        return;
      }
      const ficheTitled = titledFiche(titre);
      const actionIndexes = titledActions.flatMap((action, actionIndex) =>
        usableActions[actionIndex] &&
        ![...matched.values()].some((m) => m.actionIndex === actionIndex) &&
        pass.isCandidate(ficheTitled, action)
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
