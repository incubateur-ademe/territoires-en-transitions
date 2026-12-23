import { z } from 'zod';

const tagId = z.number().int().positive();
const tags = z.strictObject({ tagIds: z.array(tagId).min(1) });
const compte = z.strictObject({ userId: z.uuid() });
const target = z.union([z.strictObject({ tagId }), compte]);

export const listRattachementsInput = z.object({
  collectiviteId: z.number().int().positive(),
  source: z.union([tags, compte]),
});

export const mutateRattachementsInput = z.discriminatedUnion('operation', [
  listRattachementsInput.extend({
    operation: z.literal('transfer'),
    target,
    keys: z.array(z.string()).min(1),
  }),
  listRattachementsInput.extend({
    operation: z.literal('merge'),
    source: tags,
    target,
    keys: z.array(z.string()),
  }),
  listRattachementsInput.extend({
    operation: z.literal('delete'),
    source: tags.extend({ tagIds: z.array(tagId).length(1) }),
    keys: z.array(z.string()),
  }),
]);

export type ListRattachementsInput = z.infer<typeof listRattachementsInput>;
export type MutateRattachementsInput = z.infer<typeof mutateRattachementsInput>;
export type Source = ListRattachementsInput['source'];
export type Target = z.infer<typeof target>;
