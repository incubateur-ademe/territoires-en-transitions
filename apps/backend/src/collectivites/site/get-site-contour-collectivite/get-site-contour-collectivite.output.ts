import type { VueNationaleContour } from '@tet/domain/demarches';
import { z } from 'zod';

const positionSchema = z.tuple([z.number(), z.number()]);

export const siteContourCollectiviteSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('Polygon'),
    coordinates: positionSchema.array().array(),
  }),
  z.object({
    type: z.literal('MultiPolygon'),
    coordinates: positionSchema.array().array().array(),
  }),
]) satisfies z.ZodType<VueNationaleContour>;
