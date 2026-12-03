import {
  getScoreRatios,
  getStatutAvancement,
  StatutAvancementEnum,
  type ActionCommentaireCreate,
  type ActionScore,
  type ActionStatutCreate,
  type ReferentielId,
} from '@tet/domain/referentiels';
import { htmlToText } from '@tet/domain/utils';
import { type ActionCible } from '../shared/action-cible';
import { sortByReferentielOrder } from '../shared/action-origine';
import { type SwitchToTeContext } from '../shared/switch-to-te-context';
import { normalizeExplicationToHtml } from './normalize-explication-to-html';

export const MERGE_COMMENTAIRES_PREFIX =
  '<p><span data-text-color="red">Les textes ci-après et les statuts associés sont issus de la bascule depuis les anciens référentiels CAE et/ou ECi. Ils sont à actualiser pour répondre à l\'actuelle sous-mesure.</span></p>\n<p>&nbsp;</p>';

export const MERGE_COMMENTAIRES_BLOCK_SEPARATOR = '<p>&nbsp;</p>\n';

export type MergeCommentaireSource = {
  referentielId: ReferentielId;
  origineActionId: string;
  nom: string | null;
  scoreLabel: string;
  explication: string;
};

export const isExplicationNonVide = (explication: string): boolean =>
  htmlToText(explication).trim().length > 0;

const getFaitPercent = (actionScore: ActionScore): number => {
  const { ratioFait } = getScoreRatios({
    pointFait: actionScore.pointFait ?? 0,
    pointProgramme: actionScore.pointProgramme ?? 0,
    pointPasFait: actionScore.pointPasFait ?? 0,
    pointNonRenseigne: actionScore.pointNonRenseigne ?? 0,
    pointPotentiel: actionScore.pointPotentiel ?? 0,
    pointReferentiel: actionScore.pointReferentiel ?? 0,
    completedTachesCount: actionScore.completedTachesCount ?? 0,
    totalTachesCount: actionScore.totalTachesCount ?? 0,
    pasFaitTachesAvancement: actionScore.pasFaitTachesAvancement ?? 0,
    faitTachesAvancement: actionScore.faitTachesAvancement ?? 0,
    programmeTachesAvancement: actionScore.programmeTachesAvancement ?? 0,
    pasConcerneTachesAvancement: actionScore.pasConcerneTachesAvancement ?? 0,
    pointPotentielPerso: actionScore.pointPotentielPerso ?? null,
    concerne: actionScore.concerne,
    desactive: actionScore.desactive,
    renseigne: actionScore.renseigne,
    actionId: actionScore.actionId,
  });
  return Math.floor(ratioFait * 100);
};

/**
 * Libellé de score affiché dans l'en-tête d'un bloc source.
 *
 * - statut d'avancement discret (sous-action / tâche) : `FAIT` / `PROGRAMMÉ` /
 *   `PAS FAIT` ;
 * - sinon (action de niveau « action » ou supérieur, détaillé au %, non
 *   renseigné) : score consolidé `x % FAIT` (y compris `0 % FAIT`) plutôt qu'un
 *   `NON RENSEIGNÉ` trompeur pour un nœud agrégé qui n'a pas de statut propre.
 */
export const formatSourceScoreLabel = (actionScore: ActionScore): string => {
  const statut = getStatutAvancement({
    avancement: actionScore.avancement,
    desactive: actionScore.desactive,
    concerne: actionScore.concerne,
  });

  switch (statut) {
    case StatutAvancementEnum.FAIT:
      return 'FAIT';
    case StatutAvancementEnum.PROGRAMME:
      return 'PROGRAMMÉ';
    case StatutAvancementEnum.PAS_FAIT:
      return 'PAS FAIT';
    case StatutAvancementEnum.NON_CONCERNE:
      throw new Error(
        'formatSourceScoreLabel ne doit pas être appelé pour une source non concernée'
      );
    default: {
      const faitPercent = getFaitPercent(actionScore);
      return `${faitPercent} % FAIT`;
    }
  }
};

export const buildSourceBlockHeader = (
  source: MergeCommentaireSource
): string => {
  const titleParts = [source.origineActionId];
  if (source.nom) {
    titleParts.push(source.nom);
  }
  titleParts.push(source.scoreLabel);
  return `<p><strong>${titleParts.join(' - ')}</strong></p>`;
};

export const buildSourceBlock = (source: MergeCommentaireSource): string =>
  `${buildSourceBlockHeader(source)}\n${normalizeExplicationToHtml(
    source.explication
  )}`;

export const sortMergeCommentaireSources = (
  sources: MergeCommentaireSource[]
): MergeCommentaireSource[] => sortByReferentielOrder(sources);

export const mergeCommentairesFromSources = (
  sources: MergeCommentaireSource[]
): string | null => {
  const sourcesWithText = sources.filter((source) =>
    isExplicationNonVide(source.explication)
  );

  if (sourcesWithText.length === 0) {
    return null;
  }

  const sortedSources = sortMergeCommentaireSources(sourcesWithText);
  const blocks = sortedSources.map((source) => buildSourceBlock(source));

  return `${MERGE_COMMENTAIRES_PREFIX}${blocks.join(
    MERGE_COMMENTAIRES_BLOCK_SEPARATOR
  )}`;
};

export const buildMergeCommentaireSourcesFromCible = (
  ctx: SwitchToTeContext,
  originesCommentaire: ActionCible['originesCommentaire']
): MergeCommentaireSource[] => {
  const sources: MergeCommentaireSource[] = [];

  for (const origine of originesCommentaire) {
    const scoreMap = ctx.scoreMapsByReferentiel.get(
      origine.referentielId as ReferentielId
    );
    const actionScore = scoreMap?.get(origine.actionId);
    const explication = actionScore?.explication;

    if (!explication || !isExplicationNonVide(explication)) {
      continue;
    }

    sources.push({
      referentielId: origine.referentielId as ReferentielId,
      origineActionId: origine.actionId,
      nom: origine.nom,
      scoreLabel: formatSourceScoreLabel(actionScore),
      explication,
    });
  }

  return sources;
};

export const NON_CONCERNE_MENTION_TEXT =
  'Le statut « Non concerné » a été repris de la bascule : les sous-mesures ou tâches correspondantes des anciens référentiels étaient non concernées, désactivées par la personnalisation ou non reprises.';

/**
 * Mention écrite dans l'état d'avancement d'une action TE que la bascule passe
 * en « Non concerné » sans commentaire fusionné : explique d'où vient le
 * statut et liste les anciennes sous-mesures ou tâches (CAE puis ECi).
 */
export const buildNonConcerneMention = (
  cible: Pick<ActionCible, 'actionsOrigine'>
): string => {
  const items = sortByReferentielOrder(cible.actionsOrigine).map((origine) => {
    const labelParts = [origine.actionId];
    if (origine.nom) {
      labelParts.push(origine.nom);
    }
    return `<li>${labelParts.join(' - ')}</li>`;
  });

  const list = items.length > 0 ? `\n<ul>${items.join('')}</ul>` : '';

  return `${MERGE_COMMENTAIRES_PREFIX}<p>${NON_CONCERNE_MENTION_TEXT}</p>${list}`;
};

/**
 * Ajoute la mention « Non concerné » aux actions passées en NON_CONCERNE par
 * la bascule qui n'ont pas déjà un commentaire fusionné. Les commentaires
 * existants ne sont pas modifiés.
 */
export const addNonConcerneMentions = (
  commentaires: ActionCommentaireCreate[],
  statuts: ActionStatutCreate[],
  cibles: Pick<ActionCible, 'actionId' | 'actionsOrigine'>[]
): ActionCommentaireCreate[] => {
  const actionIdsAvecCommentaire = new Set(
    commentaires.map((commentaire) => commentaire.actionId)
  );
  const ciblesByActionId = new Map(
    cibles.map((cible) => [cible.actionId, cible])
  );

  const mentions: ActionCommentaireCreate[] = [];

  for (const statut of statuts) {
    if (
      statut.statut !== StatutAvancementEnum.NON_CONCERNE ||
      actionIdsAvecCommentaire.has(statut.actionId)
    ) {
      continue;
    }

    const cible = ciblesByActionId.get(statut.actionId);
    if (!cible) {
      continue;
    }

    mentions.push({
      collectiviteId: statut.collectiviteId,
      actionId: statut.actionId,
      commentaire: buildNonConcerneMention(cible),
    });
  }

  return [...commentaires, ...mentions];
};

export const mergeCommentaires = (
  ctx: SwitchToTeContext
): ActionCommentaireCreate[] => {
  const actionCommentaires: ActionCommentaireCreate[] = [];

  for (const cible of ctx.cibles.commentaires) {
    const sources = buildMergeCommentaireSourcesFromCible(
      ctx,
      cible.originesCommentaire
    );
    const commentaire = mergeCommentairesFromSources(sources);

    if (commentaire === null) {
      continue;
    }

    actionCommentaires.push({
      collectiviteId: ctx.collectiviteId,
      actionId: cible.actionId,
      commentaire,
    });
  }

  return actionCommentaires;
};
