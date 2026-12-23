import { Injectable, Logger } from '@nestjs/common';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  PosthogProjectEndpoint,
  toPosthogNextPageOffset,
  toPosthogProjectUrl,
} from '@tet/backend/utils/tracking/posthog-api-url.utils';
import { getErrorMessage } from '@tet/domain/utils';
import { chunk } from 'es-toolkit';
import { z } from 'zod';

export type PosthogRequestError =
  | 'POSTHOG_NOT_CONFIGURED'
  | 'POSTHOG_REQUEST_FAILED';

export const posthogPersonSchema = z.object({
  uuid: z.string(),
  distinctIds: z.array(z.string()),
});

export type PosthogPerson = z.output<typeof posthogPersonSchema>;

type PosthogResult<Data> = Promise<Result<Data, PosthogRequestError>>;

const REQUEST_TIMEOUT_MS = 30_000;
const BULK_DELETE_MAX_IDS = 1000;

const personsPageSchema = z.object({
  next: z.string().nullish(),
  results: z.array(
    z
      .object({ uuid: z.string(), distinct_ids: z.array(z.string()) })
      .transform(({ uuid, distinct_ids: distinctIds }) => ({
        uuid,
        distinctIds,
      }))
  ),
});

const bulkDeleteResponseSchema = z
  .object({ deletion_errors: z.array(z.unknown()).default([]) })
  .transform(({ deletion_errors: deletionErrors }) => ({ deletionErrors }));

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

@Injectable()
export class PosthogPersonsRepository {
  private readonly logger = new Logger(PosthogPersonsRepository.name);

  constructor(private readonly configurationService: ConfigurationService) {}

  async listPersonsByDistinctId(
    distinctId: string
  ): PosthogResult<PosthogPerson[]> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return failure('POSTHOG_NOT_CONFIGURED');
    }
    return this.listPersonsPages({ distinctId, apiKey });
  }

  async deletePersonsWithEventsAndRecordings(
    personUuids: string[]
  ): PosthogResult<void> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return failure('POSTHOG_NOT_CONFIGURED');
    }
    const url = this.toProjectUrl({ endpoint: 'bulkDeletePersons' });
    for (const uuids of chunk(personUuids, BULK_DELETE_MAX_IDS)) {
      const bulkDeleteResult = await this.bulkDelete({ url, apiKey, uuids });
      if (!bulkDeleteResult.success) {
        return bulkDeleteResult;
      }
    }
    return success(undefined);
  }

  private async listPersonsPages({
    distinctId,
    apiKey,
    offset,
  }: {
    distinctId: string;
    apiKey: string;
    offset?: string;
  }): PosthogResult<PosthogPerson[]> {
    const url = this.toProjectUrl({
      endpoint: 'persons',
      searchParams: offset
        ? { distinct_id: distinctId, offset }
        : { distinct_id: distinctId },
    });
    const requestResult = await this.request({ url, apiKey, method: 'GET' });
    if (!requestResult.success) {
      return requestResult;
    }
    if (!requestResult.data.ok) {
      return this.fail(`persons listing: HTTP ${requestResult.data.status}`);
    }
    const page = personsPageSchema.safeParse(
      await requestResult.data.json().catch(() => undefined)
    );
    if (!page.success) {
      return this.fail('persons listing: unexpected body');
    }
    if (!page.data.next) {
      return success(page.data.results);
    }
    const nextOffset = toPosthogNextPageOffset(page.data.next);
    if (!nextOffset) {
      return this.fail('persons listing: next page without offset');
    }
    const nextPages = await this.listPersonsPages({
      distinctId,
      apiKey,
      offset: nextOffset,
    });
    if (!nextPages.success) {
      return nextPages;
    }
    return success([...page.data.results, ...nextPages.data]);
  }

  private async bulkDelete({
    url,
    apiKey,
    uuids,
  }: {
    url: string;
    apiKey: string;
    uuids: string[];
  }): PosthogResult<void> {
    const requestResult = await this.request({
      url,
      apiKey,
      method: 'POST',
      body: { ids: uuids, delete_events: true, delete_recordings: true },
    });
    if (!requestResult.success) {
      return requestResult;
    }
    if (!requestResult.data.ok) {
      return this.fail(`bulk delete: HTTP ${requestResult.data.status}`);
    }
    const body = await requestResult.data.text().catch(() => undefined);
    if (body === undefined) {
      return this.fail('bulk delete: unreadable body');
    }
    const isAcceptedWithoutSummary = body.trim() === '';
    if (isAcceptedWithoutSummary) {
      return success(undefined);
    }
    const summary = bulkDeleteResponseSchema.safeParse(parseJson(body));
    if (!summary.success) {
      return this.fail('bulk delete: unexpected body');
    }
    if (summary.data.deletionErrors.length > 0) {
      return this.fail(
        `bulk delete errors: ${JSON.stringify(summary.data.deletionErrors)}`
      );
    }
    return success(undefined);
  }

  private async request({
    url,
    apiKey,
    method,
    body,
  }: {
    url: string;
    apiKey: string;
    method: 'GET' | 'POST';
    body?: object;
  }): PosthogResult<Response> {
    try {
      return success(
        await fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${apiKey}`,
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

  private getApiKey(): string | undefined {
    return this.configurationService.get('POSTHOG_DELETE_PERSONS_API_KEY');
  }

  private toProjectUrl({
    endpoint,
    searchParams,
  }: {
    endpoint: PosthogProjectEndpoint;
    searchParams?: Record<string, string>;
  }): string {
    return toPosthogProjectUrl({
      apiHost: this.configurationService.get('POSTHOG_API_HOST'),
      projectId: this.configurationService.get('POSTHOG_PROJECT_ID'),
      endpoint,
      searchParams,
    });
  }

  private fail(reason: string): Result<never, PosthogRequestError> {
    this.logger.error(`PostHog ${reason}`);
    return failure('POSTHOG_REQUEST_FAILED');
  }
}
