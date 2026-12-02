import { UpdateFicheInput } from '@tet/backend/plans/fiches/update-fiche/update-fiche.input';
import { FicheWithRelations } from '@tet/domain/plans';

/** Décidés par la proposition, jamais par l'enrichissement. */
const PROPOSITION_FIELDS: ReadonlySet<string> = new Set(['titre', 'axes']);

const MEDIA_TAG = /<(?:img|iframe|video)\b/i;

// Lecture seule, rien n'est réécrit : une balise jamais refermée compte comme
// du contenu, pour ne jamais remplir par-dessus.
const hasVisibleContent = (html: string): boolean => {
  if (MEDIA_TAG.test(html)) return true;
  let openTag: string | null = null;
  for (const char of html.replace(/&nbsp;/gi, ' ')) {
    if (char === '<') openTag = '';
    else if (char === '>' && openTag !== null) openTag = null;
    else if (openTag !== null) openTag += char;
    else if (char.trim() !== '') return true;
  }
  return openTag !== null && openTag.trim() !== '';
};

const isEmptyValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'string') return !hasVisibleContent(value);
  return false;
};

/** Ne garde de `proposed` que ce qui remplit un champ vide de `existing`. */
export const pickEmptyFields = (
  existing: FicheWithRelations,
  proposed: UpdateFicheInput
): UpdateFicheInput =>
  Object.fromEntries(
    Object.entries(proposed).filter(
      ([field, value]) =>
        !PROPOSITION_FIELDS.has(field) &&
        !isEmptyValue(value) &&
        isEmptyValue(existing[field as keyof FicheWithRelations])
    )
  ) as UpdateFicheInput;

/** Listes que le résolveur transforme en étiquettes, créées si elles manquent. */
const RESOLVED_LIST_FIELDS = [
  'pilotes',
  'referents',
  'structures',
  'services',
  'partenaires',
  'financeurs',
  'instanceGouvernance',
] as const;

/**
 * Vide les listes déjà remplies sur la fiche avant la résolution : sinon le
 * résolveur créerait des étiquettes que `pickEmptyFields` écarterait ensuite.
 */
export const dropFilledLists = <
  Action extends Record<(typeof RESOLVED_LIST_FIELDS)[number], unknown[]>
>(
  action: Action,
  existing: FicheWithRelations
): Action => ({
  ...action,
  ...Object.fromEntries(
    RESOLVED_LIST_FIELDS.filter((field) => !isEmptyValue(existing[field])).map(
      (field) => [field, []]
    )
  ),
});
