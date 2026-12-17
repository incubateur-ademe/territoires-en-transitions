import { pcaetAvancementStatusValues } from '@tet/domain/demarches';
import { z } from 'zod';
import { cartographieCibleInputSchema } from '../cartographie.input';

export const upsertAvancementPublicInputSchema =
  cartographieCibleInputSchema.extend({
    status: z.enum(pcaetAvancementStatusValues),
    date: z.iso.date().nullable(),
  });

export type UpsertAvancementPublicInput = z.infer<
  typeof upsertAvancementPublicInputSchema
>;
