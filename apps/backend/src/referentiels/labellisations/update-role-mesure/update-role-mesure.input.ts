import { actionIdSchema } from '@tet/domain/referentiels';
import { z } from 'zod';

export const updateRoleMesureInputSchema = z.object({
  collectiviteId: z.int().positive(),
  mesureId: actionIdSchema,
  pilotes: z.array(
    z
      .object({
        userId: z.uuid().nullish(),
        tagId: z.int().positive().nullish(),
      })
      .refine(({ userId, tagId }) => Boolean(userId) !== Boolean(tagId), {
        message: 'Un pilote doit désigner une personne ou un utilisateur.',
      })
  ),
});

export type UpdateRoleMesureInput = z.infer<typeof updateRoleMesureInputSchema>;
