import {
  referentielIdEnumSchema,
  snapshotJalonEnumSchema,
  snapshotWithoutPayloadsSchema,
} from '@tet/domain/referentiels';
import z from 'zod';

export const listSnapshotsApiResponseSchema = z.object({
  collectiviteId: z.number().int(),
  referentielId: referentielIdEnumSchema,
  jalons: snapshotJalonEnumSchema.array(),
  snapshots: z.array(
    z.object({
      ...snapshotWithoutPayloadsSchema.shape,
      pointProgramme: z.number().nullable(),
      pointPasFait: z.number().nullable(),
      pointNonVentile: z.number().optional(),
    })
  ),
});

export type ListSnapshotsApiResponse = z.infer<
  typeof listSnapshotsApiResponseSchema
>;
