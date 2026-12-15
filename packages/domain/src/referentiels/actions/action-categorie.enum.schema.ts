import * as z from 'zod/mini';

export const ActionCategorieEnum = {
  BASES: 'bases',
  MISE_EN_OEUVRE: 'mise en œuvre',
  EFFETS: 'effets',
} as const;

export const actionCategorieEnumSchema = z.enum([
  ActionCategorieEnum.BASES,
  ActionCategorieEnum.MISE_EN_OEUVRE,
  ActionCategorieEnum.EFFETS,
]);

export type ActionCategorie = z.infer<typeof actionCategorieEnumSchema>;

/** Libellés des phases, affichés dans l'application et dans les exports */
export const actionCategorieLabels: Record<ActionCategorie, string> = {
  [ActionCategorieEnum.BASES]: "S'engager",
  [ActionCategorieEnum.MISE_EN_OEUVRE]: 'Concrétiser',
  [ActionCategorieEnum.EFFETS]: 'Mesurer les effets',
};
