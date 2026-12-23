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
  AIRTABLE_TABLES,
  AirtableRecordsRepository,
  AirtableRequestError,
  AirtableTable,
  airtableTableSchema,
} from './airtable-records.repository';

export type DeleteAirtableRecordsError =
  | 'AIRTABLE_USER_ID_MISSING'
  | 'AIRTABLE_EMAIL_MISSING'
  | AirtableRequestError;

export const airtableTableReportSchema = z.object({
  table: airtableTableSchema,
  recordIds: z.array(z.string()),
});

export type AirtableTableReport = z.output<typeof airtableTableReportSchema>;

export const airtableRecordsReportSchema = z.object({
  tables: z.array(airtableTableReportSchema),
});

export type AirtableRecordsReport = z.output<
  typeof airtableRecordsReportSchema
>;

type AirtableRecordsResult<Data> = Promise<
  Result<Data, DeleteAirtableRecordsError>
>;

const isBlank = (value: string): boolean => value.trim() === '';

@Injectable()
export class DeleteAirtableRecordsService {
  constructor(
    private readonly airtableRecordsRepository: AirtableRecordsRepository
  ) {}

  async deleteRecords({
    userId,
    email,
    dryRun,
  }: {
    userId: string;
    email: string;
    dryRun: boolean;
  }): AirtableRecordsResult<AirtableRecordsReport> {
    if (isBlank(userId)) {
      return failure('AIRTABLE_USER_ID_MISSING');
    }
    if (isBlank(email)) {
      return failure('AIRTABLE_EMAIL_MISSING');
    }
    if (!this.airtableRecordsRepository.isConfigured()) {
      return failure('AIRTABLE_NOT_CONFIGURED');
    }

    const tableReportsResult = combineResults(
      await chunkedMap({
        items: AIRTABLE_TABLES,
        chunkSize: 1,
        fn: (table) => this.toTableReport({ table, userId, email }),
      })
    );
    if (!tableReportsResult.success) {
      return tableReportsResult;
    }
    const report: AirtableRecordsReport = { tables: tableReportsResult.data };
    if (dryRun) {
      return success(report);
    }

    for (const tableReport of report.tables) {
      const deletionResult = await this.airtableRecordsRepository.deleteRecords(
        tableReport
      );
      if (!deletionResult.success) {
        return deletionResult;
      }
    }
    return success(report);
  }

  private async toTableReport({
    table,
    userId,
    email,
  }: {
    table: AirtableTable;
    userId: string;
    email: string;
  }): AirtableRecordsResult<AirtableTableReport> {
    const recordIdsResult =
      await this.airtableRecordsRepository.listAccountRecordIds({
        table,
        account: { userId, email },
      });
    if (!recordIdsResult.success) {
      return recordIdsResult;
    }
    return success({ table, recordIds: recordIdsResult.data });
  }
}
