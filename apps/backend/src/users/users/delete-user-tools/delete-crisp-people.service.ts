import { Injectable } from '@nestjs/common';
import { chunkedMap } from '@tet/backend/utils/chunked-map.utils';
import {
  combineResults,
  failure,
  Result,
  success,
} from '@tet/backend/utils/result.type';
import { z } from 'zod';
import {
  CrispPeopleRepository,
  CrispProfile,
  CrispRequestError,
} from './crisp-people.repository';

export type DeleteCrispPeopleError =
  | 'CRISP_EMAIL_MISSING'
  | 'CRISP_CONVERSATIONS_REMAINING'
  | CrispRequestError;

const crispProfileReportSchema = z.object({
  peopleId: z.string(),
  email: z.string(),
  sessionIds: z.array(z.string()),
});

export type CrispProfileReport = z.output<typeof crispProfileReportSchema>;

export const crispPeopleReportSchema = z.object({
  profiles: z.array(crispProfileReportSchema),
});

export type CrispPeopleReport = z.output<typeof crispPeopleReportSchema>;

type CrispPeopleResult<Data> = Promise<Result<Data, DeleteCrispPeopleError>>;

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

@Injectable()
export class DeleteCrispPeopleService {
  constructor(private readonly crispPeopleRepository: CrispPeopleRepository) {}

  async deletePeople({
    email,
    dryRun,
  }: {
    email: string;
    dryRun: boolean;
  }): CrispPeopleResult<CrispPeopleReport> {
    const normalizedEmail = normalizeEmail(email);
    const isEmailEmpty = normalizedEmail === '';
    if (isEmailEmpty) {
      return failure('CRISP_EMAIL_MISSING');
    }

    const searchResult = await this.crispPeopleRepository.searchProfiles(
      normalizedEmail
    );
    if (!searchResult.success) {
      return searchResult;
    }
    const hasExactEmail = (profile: CrispProfile): boolean =>
      profile.email !== undefined &&
      normalizeEmail(profile.email) === normalizedEmail;
    const profileReportsResult = combineResults(
      await chunkedMap({
        items: searchResult.data.filter(hasExactEmail),
        chunkSize: 1,
        fn: (profile) =>
          this.toProfileReport({ profile, email: normalizedEmail }),
      })
    );
    if (!profileReportsResult.success) {
      return profileReportsResult;
    }
    const report: CrispPeopleReport = { profiles: profileReportsResult.data };
    if (dryRun) {
      return success(report);
    }

    for (const profile of report.profiles) {
      const deletionResult = await this.deleteConversationsThenProfile(profile);
      if (!deletionResult.success) {
        return deletionResult;
      }
    }
    return success(report);
  }

  private async toProfileReport({
    profile,
    email,
  }: {
    profile: CrispProfile;
    email: string;
  }): CrispPeopleResult<CrispProfileReport> {
    const listSessionIdsResult =
      await this.crispPeopleRepository.listSessionIds(profile.peopleId);
    if (!listSessionIdsResult.success) {
      return listSessionIdsResult;
    }
    return success({
      peopleId: profile.peopleId,
      email,
      sessionIds: listSessionIdsResult.data,
    });
  }

  private async deleteConversationsThenProfile({
    peopleId,
    sessionIds,
  }: CrispProfileReport): CrispPeopleResult<void> {
    for (const sessionId of sessionIds) {
      const deletionResult =
        await this.crispPeopleRepository.deleteConversation(sessionId);
      if (!deletionResult.success) {
        return deletionResult;
      }
    }
    const remainingSessionIdsResult =
      await this.crispPeopleRepository.listSessionIds(peopleId);
    if (!remainingSessionIdsResult.success) {
      return remainingSessionIdsResult;
    }
    const hasRemainingConversations = remainingSessionIdsResult.data.length > 0;
    if (hasRemainingConversations) {
      return failure('CRISP_CONVERSATIONS_REMAINING');
    }
    return this.crispPeopleRepository.deleteProfile(peopleId);
  }
}
