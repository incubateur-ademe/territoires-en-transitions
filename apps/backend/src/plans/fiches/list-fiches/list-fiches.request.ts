import {
  FicheWithRelationsAndCollectivite,
  listFichesRequestFiltersSchema,
} from '@tet/domain/plans';
import { limitSchema } from '@tet/domain/utils';
import { z } from 'zod';

export const sortValues = [
  'modified_at',
  'created_at',
  'titre',
  'dateDebut',
  'ordre',
] as const;

export type ListFichesSortValue = (typeof sortValues)[number];

export const sortSchema = z
  .object({ field: z.enum(sortValues), direction: z.enum(['asc', 'desc']) })
  .array()
  .optional();

const commonQueryOptionsSchema = z.object({
  sort: sortSchema,
});

const DEFAULT_ITEMS_NUMBER_PER_PAGE = 10;
const DEFAULT_PAGE = 1;

const pagination = z.union([
  z.object({
    limit: z.literal('all'),
  }),
  z.object({
    page: z.coerce.number().prefault(DEFAULT_PAGE),
    limit: limitSchema.prefault(DEFAULT_ITEMS_NUMBER_PER_PAGE),
  }),
]);
const queryOptionsSchema = commonQueryOptionsSchema.and(pagination);

export type QueryOptionsSchema = z.infer<typeof queryOptionsSchema>;

export const listFichesInputSchema = z.object({
  axesId: z.array(z.coerce.number()).optional(),
  collectiviteId: z.coerce.number(),
  filters: listFichesRequestFiltersSchema.optional(),
  queryOptions: queryOptionsSchema.optional(),
});

export const countSousActionsMatchesInputSchema = z.object({
  collectiviteId: z.coerce.number(),
  filters: listFichesRequestFiltersSchema.optional(),
});

export type ListFichesOutput = {
  count: number;
  nextPage: number | null;
  numberOfPages: number;
  fiches: FicheWithRelationsAndCollectivite[];
};
