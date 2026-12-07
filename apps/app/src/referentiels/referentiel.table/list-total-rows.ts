import { Row } from '@tanstack/react-table';
import { StatutAvancementEnum } from '@tet/domain/referentiels';
import { ActionListItem } from '../actions/use-list-actions';
import { ReferentielTableFeatures } from './utils';

type TableRow = Row<ReferentielTableFeatures, ActionListItem>;

/** Vrai si la ligne passe elle-même tous les filtres (recherche comprise). */
function matchesFiltersItself(row: TableRow): boolean {
  return Object.values(row.columnFilters ?? {}).every(Boolean);
}

/**
 * Vrai si le score de la ligne est la somme de ceux de ses enfants. Un statut
 * propre ou un « non concerné » prévaut sur les enfants : le score de ces
 * derniers ne compte alors pas (cf. `ScoresService`).
 */
function isScoreFromChildren(row: TableRow): boolean {
  const { avancement, concerne } = row.original.score;
  return (
    concerne !== false &&
    (!avancement || avancement === StatutAvancementEnum.NON_RENSEIGNE)
  );
}

/**
 * Lignes à sommer pour le total, sans double comptage.
 *
 * Avec `filterFromLeafRows`, un parent reste affiché dès qu'un de ses
 * descendants est retenu, mais son score agrège toute sa descendance. On prend
 * donc le score d'une ligne si elle passe elle-même les filtres, si son score
 * ne vient pas de ses enfants (statut propre, non concerné), ou si aucun de ses
 * enfants retenus n'est affichable (tâches masquées). Sinon on descend dans ses
 * enfants retenus, qu'elle soit dépliée ou repliée : replier une ligne ne doit
 * pas remettre dans le total les mesures exclues par le filtre.
 */
export function listTotalRows(
  displayedRows: TableRow[],
  isHidden: (row: TableRow) => boolean = () => false
): TableRow[] {
  // `subRows` vient du modèle filtré : seuls les enfants retenus y figurent.
  const collect = (row: TableRow): TableRow[] => {
    const children = row.subRows.filter((child) => !isHidden(child));
    return matchesFiltersItself(row) ||
      !isScoreFromChildren(row) ||
      children.length === 0
      ? [row]
      : children.flatMap(collect);
  };

  return displayedRows.filter((row) => row.depth === 0).flatMap(collect);
}
