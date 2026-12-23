import { Injectable } from '@nestjs/common';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { z } from 'zod';
import {
  BrevoContactRepository,
  BrevoRequestError,
} from './brevo-contact.repository';

export type DeleteBrevoContactError = 'BREVO_EMAIL_MISSING' | BrevoRequestError;

export const brevoContactReportSchema = z.object({
  contactId: z.number().nullable(),
  lastMonthTransactionalEmailCount: z.number().nullable(),
});

export type BrevoContactReport = z.output<typeof brevoContactReportSchema>;

@Injectable()
export class DeleteBrevoContactService {
  constructor(
    private readonly brevoContactRepository: BrevoContactRepository
  ) {}

  async deleteContactAndEmailLogs({
    email,
    dryRun,
  }: {
    email: string;
    dryRun: boolean;
  }): Promise<Result<BrevoContactReport, DeleteBrevoContactError>> {
    const normalizedEmail = email.trim().toLowerCase();
    const isEmailMissing = normalizedEmail === '';
    if (isEmailMissing) {
      return failure('BREVO_EMAIL_MISSING');
    }

    const contactIdResult = await this.brevoContactRepository.getContactId(
      normalizedEmail
    );
    if (!contactIdResult.success) {
      return contactIdResult;
    }
    const emailCountResult =
      await this.brevoContactRepository.countLastMonthTransactionalEmails(
        normalizedEmail
      );
    const lastMonthTransactionalEmailCount = emailCountResult.success
      ? emailCountResult.data
      : null;
    const report: BrevoContactReport = {
      contactId: contactIdResult.data,
      lastMonthTransactionalEmailCount,
    };
    if (dryRun) {
      return success(report);
    }

    const emailLogsDeletionResult =
      await this.brevoContactRepository.deleteEmailLogs(normalizedEmail);
    if (!emailLogsDeletionResult.success) {
      return emailLogsDeletionResult;
    }
    const contactDeletionResult =
      await this.brevoContactRepository.deleteContact(normalizedEmail);
    if (!contactDeletionResult.success) {
      return contactDeletionResult;
    }
    return success(report);
  }
}
