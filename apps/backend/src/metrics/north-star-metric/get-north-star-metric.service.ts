import { Injectable, Logger } from '@nestjs/common';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { CommonErrorEnum } from '@tet/backend/utils/trpc/common-errors';
import { GetNorthStarMetricInput } from './get-north-star-metric.input';
import { GetNorthStarMetricOutput } from './get-north-star-metric.output';
import { GetNorthStarMetricRepository } from './get-north-star-metric.repository';
import {
  buildStatsSeries,
  getSeriesStart,
  getNorthStarMetricDescription,
} from './get-north-star-metric.rules';

@Injectable()
export class GetNorthStarMetricService {
  private readonly logger = new Logger(GetNorthStarMetricService.name);

  constructor(
    private readonly getNorthStarMetricRepository: GetNorthStarMetricRepository
  ) {}

  /** KPI publique : nombre de fiches action créées par période. */
  async getNorthStarMetric(
    { since, periodicity }: GetNorthStarMetricInput,
    now: Date
  ): Promise<
    Result<GetNorthStarMetricOutput, typeof CommonErrorEnum.DATABASE_ERROR>
  > {
    try {
      const counts =
        await this.getNorthStarMetricRepository.countCreatedFichesByPeriod({
          periodicity,
          from: getSeriesStart({ now, periodicity, since }),
        });

      return success({
        description: getNorthStarMetricDescription(periodicity),
        stats: buildStatsSeries({ counts, now, periodicity, since }),
      });
    } catch (error) {
      this.logger.error(error);
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }
}
