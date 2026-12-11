import type { Provider } from '@nestjs/common';
import { createDefaultCombiner } from '@incubateur-ademe/planet';

export const LEVIERS_GES_COMBINER = Symbol('LEVIERS_GES_COMBINER');

export const leviersGesCombinerProvider: Provider = {
  provide: LEVIERS_GES_COMBINER,
  useFactory: createDefaultCombiner,
};
