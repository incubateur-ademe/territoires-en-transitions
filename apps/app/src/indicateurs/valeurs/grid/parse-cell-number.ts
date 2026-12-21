export const parseCellNumber = (raw: string): number | null => {
  const normalized = raw.replace(/\s/g, '').replaceAll(',', '.');
  if (normalized === '') {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
};

/** Pas des flèches haut et bas dans une cellule. */
export const CELL_NUMBER_STEP = 0.01;

/**
 * Valeur suivante au clavier, à partir du brouillon (vide = 0). L'arrondi au
 * millième, la précision de saisie, évite les résidus flottants (0,1 + 0,2).
 */
export const stepCellNumber = (raw: string, direction: 1 | -1): string => {
  const next = (parseCellNumber(raw) ?? 0) + direction * CELL_NUMBER_STEP;
  return String(Math.round(next * 1000) / 1000);
};
