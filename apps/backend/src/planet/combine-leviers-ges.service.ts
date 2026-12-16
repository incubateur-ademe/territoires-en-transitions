import { Inject, Injectable, Logger } from '@nestjs/common';
import { success, Result } from '@tet/backend/utils/result.type';
import type { CombinationEstimate, Combiner } from '@incubateur-ademe/planet';
import {
  LevierGesError,
  logInvalidDataset,
  toLevierGesFailure,
} from './levier-ges.errors';
import { LEVIERS_GES_COMBINER } from './leviers-ges-combiner.provider';

@Injectable()
export class CombineLeviersGesService {
  private readonly logger = new Logger(CombineLeviersGesService.name);

  constructor(
    @Inject(LEVIERS_GES_COMBINER)
    private readonly combiner: Combiner
  ) {}

  combine(request: unknown): Result<CombinationEstimate, LevierGesError> {
    return this.combiner(request).match<
      Result<CombinationEstimate, LevierGesError>
    >(
      (estimate) => success(estimate),
      (error) => {
        logInvalidDataset(this.logger, error);
        return toLevierGesFailure(error);
      }
    );
  }
}
