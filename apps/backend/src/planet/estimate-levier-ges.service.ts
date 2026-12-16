import { Inject, Injectable, Logger } from '@nestjs/common';
import { success, Result } from '@tet/backend/utils/result.type';
import type {
  Estimate,
  EstimateUntrustedRequest,
} from '@incubateur-ademe/planet';
import {
  LevierGesError,
  logInvalidDataset,
  toLevierGesFailure,
} from './levier-ges.errors';
import { LEVIERS_GES_ESTIMATOR } from './leviers-ges-estimator.provider';

@Injectable()
export class EstimateLevierGesService {
  private readonly logger = new Logger(EstimateLevierGesService.name);

  constructor(
    @Inject(LEVIERS_GES_ESTIMATOR)
    private readonly estimator: EstimateUntrustedRequest
  ) {}

  estimate(request: unknown): Result<Estimate, LevierGesError> {
    return this.estimator(request).match<Result<Estimate, LevierGesError>>(
      (estimate) => success(estimate),
      (error) => {
        logInvalidDataset(this.logger, error);
        return toLevierGesFailure(error);
      }
    );
  }
}
