import { Injectable, Logger } from '@nestjs/common';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { getErrorMessage } from '@tet/domain/utils';
import { chunk, delay } from 'es-toolkit';
import { z } from 'zod';
import { toAirtableTableUrl } from './airtable-api-url.utils';

export type AirtableRequestError =
  | 'AIRTABLE_NOT_CONFIGURED'
  | 'AIRTABLE_REQUEST_FAILED';

export const airtableTableSchema = z.enum([
  'personnes',
  'droits',
  'users',
  'prospects',
]);

export type AirtableTable = z.output<typeof airtableTableSchema>;

export const AIRTABLE_TABLES = airtableTableSchema.options;

type AirtableResult<Data> = Promise<Result<Data, AirtableRequestError>>;

type AccountIdentifiers = { userId: string; email: string };

type MatchingStrategy = {
  toKey: (value: string) => string;
  toFilterFormula: (args: {
    fieldName: string;
    searchedValue: string;
  }) => string;
};

type TableTarget = {
  identifier: keyof AccountIdentifiers;
  databaseConfigKey: 'AIRTABLE_IMPORT_DATABASE_ID' | 'AIRTABLE_CRM_DATABASE_ID';
  tableConfigKey:
    | 'AIRTABLE_CRM_PERSONNES_TABLE_ID'
    | 'AIRTABLE_CRM_DROITS_TABLE_ID'
    | 'AIRTABLE_CRM_USERS_TABLE_ID'
    | 'AIRTABLE_CRM_PROSPECTS_TABLE_ID';
  fieldName: string;
};

type ResolvedTable = {
  name: AirtableTable;
  databaseId: string;
  tableId: string;
  accessToken: string;
};

const REQUEST_TIMEOUT_MS = 30_000;
const DELETE_RECORDS_PER_REQUEST = 10;
const HTTP_TOO_MANY_REQUESTS = 429;
const RATE_LIMIT_WAIT_MS = 30_000;
const MAX_RATE_LIMIT_RETRIES = 2;

const toFormulaString = (value: string): string =>
  `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const toEmailKey = (email: string): string => email.trim().toLowerCase();

const fieldTextsSchema = z
  .union([z.string().transform((text) => [text]), z.array(z.string())])
  .catch([]);

const toFieldTexts = (fieldValue: unknown): string[] =>
  fieldTextsSchema.parse(fieldValue);

const MATCHING_STRATEGIES: Record<keyof AccountIdentifiers, MatchingStrategy> =
  {
    userId: {
      toKey: (userId) => userId,
      toFilterFormula: ({ fieldName, searchedValue }) =>
        `{${fieldName}}=${toFormulaString(searchedValue)}`,
    },
    email: {
      toKey: toEmailKey,
      toFilterFormula: ({ fieldName, searchedValue }) =>
        `LOWER(TRIM({${fieldName}}))=${toFormulaString(
          toEmailKey(searchedValue)
        )}`,
    },
  };

const TABLE_TARGETS: Record<AirtableTable, TableTarget> = {
  personnes: {
    identifier: 'userId',
    databaseConfigKey: 'AIRTABLE_IMPORT_DATABASE_ID',
    tableConfigKey: 'AIRTABLE_CRM_PERSONNES_TABLE_ID',
    fieldName: 'user_id',
  },
  droits: {
    identifier: 'userId',
    databaseConfigKey: 'AIRTABLE_IMPORT_DATABASE_ID',
    tableConfigKey: 'AIRTABLE_CRM_DROITS_TABLE_ID',
    fieldName: 'user_id',
  },
  users: {
    identifier: 'email',
    databaseConfigKey: 'AIRTABLE_CRM_DATABASE_ID',
    tableConfigKey: 'AIRTABLE_CRM_USERS_TABLE_ID',
    fieldName: 'email',
  },
  prospects: {
    identifier: 'email',
    databaseConfigKey: 'AIRTABLE_CRM_DATABASE_ID',
    tableConfigKey: 'AIRTABLE_CRM_PROSPECTS_TABLE_ID',
    fieldName: 'Email',
  },
};

const recordsPageSchema = z.object({
  offset: z.string().optional(),
  records: z.array(
    z.object({ id: z.string(), fields: z.record(z.string(), z.unknown()) })
  ),
});

@Injectable()
export class AirtableRecordsRepository {
  private readonly logger = new Logger(AirtableRecordsRepository.name);

  constructor(private readonly configurationService: ConfigurationService) {}

  isConfigured(): boolean {
    return AIRTABLE_TABLES.every((table) => this.resolveTable(table));
  }

  listAccountRecordIds({
    table,
    account,
  }: {
    table: AirtableTable;
    account: AccountIdentifiers;
  }): AirtableResult<string[]> {
    const resolvedTable = this.resolveTable(table);
    if (!resolvedTable) {
      return Promise.resolve(failure('AIRTABLE_NOT_CONFIGURED'));
    }
    const { identifier, fieldName } = TABLE_TARGETS[table];
    return this.listMatchingRecordIds({
      table: resolvedTable,
      fieldName,
      strategy: MATCHING_STRATEGIES[identifier],
      searchedValue: account[identifier],
    });
  }

  async deleteRecords({
    table,
    recordIds,
  }: {
    table: AirtableTable;
    recordIds: string[];
  }): AirtableResult<void> {
    const resolvedTable = this.resolveTable(table);
    if (!resolvedTable) {
      return failure('AIRTABLE_NOT_CONFIGURED');
    }
    for (const recordIdsBatch of chunk(recordIds, DELETE_RECORDS_PER_REQUEST)) {
      const deletionResult = await this.requestOk({
        url: toAirtableTableUrl({
          databaseId: resolvedTable.databaseId,
          tableId: resolvedTable.tableId,
          endpoint: { name: 'deleteRecords', recordIds: recordIdsBatch },
        }),
        accessToken: resolvedTable.accessToken,
        method: 'DELETE',
        action: `${table} deletion`,
      });
      if (!deletionResult.success) {
        return deletionResult;
      }
    }
    return success(undefined);
  }

  private async listMatchingRecordIds({
    table,
    fieldName,
    strategy,
    searchedValue,
    offset,
  }: {
    table: ResolvedTable;
    fieldName: string;
    strategy: MatchingStrategy;
    searchedValue: string;
    offset?: string;
  }): AirtableResult<string[]> {
    const listingResult = await this.requestOk({
      url: toAirtableTableUrl({
        databaseId: table.databaseId,
        tableId: table.tableId,
        endpoint: { name: 'listRecords' },
      }),
      accessToken: table.accessToken,
      method: 'POST',
      body: {
        filterByFormula: strategy.toFilterFormula({ fieldName, searchedValue }),
        offset,
      },
      action: `${table.name} listing`,
    });
    if (!listingResult.success) {
      return listingResult;
    }
    const pageParseResult = recordsPageSchema.safeParse(
      await listingResult.data.json().catch(() => undefined)
    );
    if (!pageParseResult.success) {
      return this.fail(`${table.name} listing: unexpected body`);
    }
    const page = pageParseResult.data;
    const searchedKey = strategy.toKey(searchedValue);
    const recordIds = page.records
      .filter(({ fields }) =>
        toFieldTexts(fields[fieldName]).some(
          (fieldText) => strategy.toKey(fieldText) === searchedKey
        )
      )
      .map(({ id }) => id);
    const isLastPage = page.offset === undefined;
    if (isLastPage) {
      return success(recordIds);
    }
    const nextPagesResult = await this.listMatchingRecordIds({
      table,
      fieldName,
      strategy,
      searchedValue,
      offset: page.offset,
    });
    if (!nextPagesResult.success) {
      return nextPagesResult;
    }
    return success([...recordIds, ...nextPagesResult.data]);
  }

  private resolveTable(table: AirtableTable): ResolvedTable | undefined {
    const { databaseConfigKey, tableConfigKey } = TABLE_TARGETS[table];
    const accessToken = this.configurationService.get(
      'AIRTABLE_DELETE_ACCESS_TOKEN'
    );
    const databaseId = this.configurationService.get(databaseConfigKey);
    const tableId = this.configurationService.get(tableConfigKey);
    const isTableConfigIncomplete = !accessToken || !databaseId || !tableId;
    if (isTableConfigIncomplete) {
      return undefined;
    }
    return {
      name: table,
      databaseId,
      tableId,
      accessToken,
    };
  }

  private async requestOk({
    url,
    accessToken,
    method,
    body,
    action,
  }: {
    url: string;
    accessToken: string;
    method: 'POST' | 'DELETE';
    body?: object;
    action: string;
  }): AirtableResult<Response> {
    const requestResult = await this.request({
      url,
      accessToken,
      method,
      body,
    });
    if (!requestResult.success) {
      return requestResult;
    }
    if (!requestResult.data.ok) {
      return this.fail(`${action}: HTTP ${requestResult.data.status}`);
    }
    return requestResult;
  }

  private async request({
    url,
    accessToken,
    method,
    body,
    attempt = 0,
  }: {
    url: string;
    accessToken: string;
    method: 'POST' | 'DELETE';
    body?: object;
    attempt?: number;
  }): AirtableResult<Response> {
    const fetchResult = await this.fetchAirtable({
      url,
      accessToken,
      method,
      body,
    });
    const canRetry =
      fetchResult.success &&
      fetchResult.data.status === HTTP_TOO_MANY_REQUESTS &&
      attempt < MAX_RATE_LIMIT_RETRIES;
    if (!canRetry) {
      return fetchResult;
    }
    await delay(RATE_LIMIT_WAIT_MS);
    return this.request({
      url,
      accessToken,
      method,
      body,
      attempt: attempt + 1,
    });
  }

  private async fetchAirtable({
    url,
    accessToken,
    method,
    body,
  }: {
    url: string;
    accessToken: string;
    method: 'POST' | 'DELETE';
    body?: object;
  }): AirtableResult<Response> {
    try {
      return success(
        await fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
      );
    } catch (error) {
      return this.fail(`${method} request: ${getErrorMessage(error)}`);
    }
  }

  private fail(reason: string): Result<never, AirtableRequestError> {
    this.logger.error(`Airtable ${reason}`);
    return failure('AIRTABLE_REQUEST_FAILED');
  }
}
