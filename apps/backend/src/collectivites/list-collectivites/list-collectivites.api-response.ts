import {
  collectivitePublicSchema,
  collectiviteResumeSchema,
} from '@tet/domain/collectivites';
import z from 'zod';

export const listCollectiviteApiResponseSchema = z.object({
  count: z.number().int(),
  pageCount: z.number().int(),
  pageSize: z.number().int(),
  page: z.number().int(),
  data: z
    .union([collectiviteResumeSchema, collectivitePublicSchema])
    .and(z.object({ isActivated: z.boolean() }))
    .array(),
});

export type ListCollectiviteApiResponse = z.infer<
  typeof listCollectiviteApiResponseSchema
>;
