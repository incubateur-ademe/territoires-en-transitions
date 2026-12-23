import { Injectable } from '@nestjs/common';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { z } from 'zod';
import {
  posthogPersonSchema,
  PosthogPersonsRepository,
  PosthogRequestError,
} from './posthog-persons.repository';

export type DeletePosthogPersonsError =
  | 'POSTHOG_USER_ID_MISSING'
  | PosthogRequestError;

export const posthogPersonsReportSchema = z.object({
  persons: z.array(posthogPersonSchema),
});

export type PosthogPersonsReport = z.output<typeof posthogPersonsReportSchema>;

@Injectable()
export class DeletePosthogPersonsService {
  constructor(
    private readonly posthogPersonsRepository: PosthogPersonsRepository
  ) {}

  async deletePersons({
    userId,
    dryRun,
  }: {
    userId: string;
    dryRun: boolean;
  }): Promise<Result<PosthogPersonsReport, DeletePosthogPersonsError>> {
    const isUserIdBlank = userId.trim() === '';
    if (isUserIdBlank) {
      return failure('POSTHOG_USER_ID_MISSING');
    }

    const listPersonsResult =
      await this.posthogPersonsRepository.listPersonsByDistinctId(userId);
    if (!listPersonsResult.success) {
      return listPersonsResult;
    }
    const report: PosthogPersonsReport = { persons: listPersonsResult.data };
    if (dryRun) {
      return success(report);
    }

    const deletePersonsResult =
      await this.posthogPersonsRepository.deletePersonsWithEventsAndRecordings(
        report.persons.map(({ uuid }) => uuid)
      );
    if (!deletePersonsResult.success) {
      return deletePersonsResult;
    }
    return success(report);
  }
}
