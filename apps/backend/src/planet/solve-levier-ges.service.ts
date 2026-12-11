import { Inject, Injectable, Logger } from '@nestjs/common';
import { success, Result } from '@tet/backend/utils/result.type';
import type { Solution, SolveInput, Solver } from '@incubateur-ademe/planet';
import {
  LevierGesError,
  logInvalidDataset,
  toLevierGesFailure,
} from './levier-ges.errors';
import { LEVIERS_GES_SOLVER } from './leviers-ges-solver.provider';

@Injectable()
export class SolveLevierGesService {
  private readonly logger = new Logger(SolveLevierGesService.name);

  constructor(
    @Inject(LEVIERS_GES_SOLVER)
    private readonly solver: Solver
  ) {}

  solve(input: SolveInput): Result<Solution, LevierGesError> {
    return this.solver(input).match<Result<Solution, LevierGesError>>(
      (solution) => success(solution),
      (error) => {
        logInvalidDataset(this.logger, error);
        return toLevierGesFailure(error);
      }
    );
  }
}
