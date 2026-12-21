/**
 * Retire d'un ou plusieurs filtres la valeur transmise par un badge.
 *
 * - La valeur arrive toujours en chaîne : la comparaison se fait donc en
 *   chaîne, et les valeurs conservées gardent leur type (ids numériques…).
 * - Une clé qui n'a plus de valeur est supprimée de l'objet (et non mise à
 *   `undefined`), pour qu'un appelant qui fusionne avec des valeurs par
 *   défaut retrouve celles-ci.
 * - Une valeur unique (non tableau : booléen, texte…) est retirée entièrement.
 */
export const removeFilterValue = <F extends object>(
  filters: F,
  keys: keyof F | Array<keyof F>,
  valueToDelete: string
): F => {
  const updatedFilters = { ...filters };

  for (const key of Array.isArray(keys) ? keys : [keys]) {
    const values: unknown = updatedFilters[key];
    const kept = Array.isArray(values)
      ? values.filter((value) => String(value) !== valueToDelete)
      : [];

    if (kept.length > 0) {
      // seul cast : `kept` est un sous-ensemble du tableau d'origine
      updatedFilters[key] = kept as F[keyof F];
    } else {
      delete updatedFilters[key];
    }
  }

  return updatedFilters;
};
