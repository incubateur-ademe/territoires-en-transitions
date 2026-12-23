import { Injectable, Logger } from '@nestjs/common';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import {
  redactEmails,
  retryDelayMs,
} from '@tet/backend/utils/mcp/tools/support-crisp/crisp-api.client';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { getErrorMessage } from '@tet/domain/utils';
import { delay } from 'es-toolkit';
import { z } from 'zod';
import { CrispWebsiteEndpoint, toCrispWebsiteUrl } from './crisp-api-url.utils';

export type CrispRequestError = 'CRISP_NOT_CONFIGURED' | 'CRISP_REQUEST_FAILED';

type CrispResult<Data> = Promise<Result<Data, CrispRequestError>>;

const REQUEST_TIMEOUT_MS = 30_000;
const PROFILES_PER_PAGE = 50;
const MAX_PROFILE_PAGES = 20;
const MAX_CONVERSATION_PAGES = 100;
const MAX_RATE_LIMIT_RETRIES = 5;
const FIRST_PAGE = 1;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;

const crispProfileSchema = z
  .object({ people_id: z.string(), email: z.string().nullish() })
  .transform(({ people_id: peopleId, email }) => ({
    peopleId,
    email: email ?? undefined,
  }));

export type CrispProfile = z.output<typeof crispProfileSchema>;

const crispBodySchema = z.object({ data: z.unknown() });

type CrispCredentials = { authorization: string; websiteId: string };

type CrispResponse =
  | { status: 'found'; response: Response }
  | { status: 'not-found' };

@Injectable()
export class CrispPeopleRepository {
  private readonly logger = new Logger(CrispPeopleRepository.name);

  constructor(private readonly configurationService: ConfigurationService) {}

  searchProfiles(searchText: string): CrispResult<CrispProfile[]> {
    return this.withCredentials((credentials) =>
      this.readAllPages({
        credentials,
        toPageEndpoint: (page) => ({ name: 'profilesPage', page }),
        searchParams: {
          search_text: searchText,
          per_page: String(PROFILES_PER_PAGE),
        },
        itemSchema: crispProfileSchema,
        maxPages: MAX_PROFILE_PAGES,
        page: FIRST_PAGE,
      })
    );
  }

  listSessionIds(peopleId: string): CrispResult<string[]> {
    return this.withCredentials((credentials) =>
      this.readAllPages({
        credentials,
        toPageEndpoint: (page) => ({
          name: 'profileConversationsPage',
          peopleId,
          page,
        }),
        itemSchema: z.string(),
        maxPages: MAX_CONVERSATION_PAGES,
        page: FIRST_PAGE,
      })
    );
  }

  deleteConversation(sessionId: string): CrispResult<void> {
    return this.withCredentials((credentials) =>
      this.deleteIfPresent({
        credentials,
        endpoint: { name: 'conversation', sessionId },
      })
    );
  }

  deleteProfile(peopleId: string): CrispResult<void> {
    return this.withCredentials((credentials) =>
      this.deleteIfPresent({
        credentials,
        endpoint: { name: 'profile', peopleId },
      })
    );
  }

  private async readAllPages<Item extends z.ZodType>({
    credentials,
    toPageEndpoint,
    searchParams,
    itemSchema,
    maxPages,
    page,
  }: {
    credentials: CrispCredentials;
    toPageEndpoint: (page: number) => CrispWebsiteEndpoint;
    searchParams?: Record<string, string>;
    itemSchema: Item;
    maxPages: number;
    page: number;
  }): CrispResult<z.output<Item>[]> {
    const endpoint = toPageEndpoint(page);
    const hasExceededMaxPages = page > maxPages;
    if (hasExceededMaxPages) {
      return this.fail(`${endpoint.name}: more than ${maxPages} pages`);
    }
    const readPageResult = await this.readPage({
      credentials,
      endpoint,
      searchParams,
      itemSchema,
    });
    if (!readPageResult.success) {
      return readPageResult;
    }
    const isPastLastPage = readPageResult.data.length === 0;
    if (isPastLastPage) {
      return readPageResult;
    }
    const nextPagesResult = await this.readAllPages({
      credentials,
      toPageEndpoint,
      searchParams,
      itemSchema,
      maxPages,
      page: page + 1,
    });
    if (!nextPagesResult.success) {
      return nextPagesResult;
    }
    return success([...readPageResult.data, ...nextPagesResult.data]);
  }

  private async readPage<Item extends z.ZodType>({
    credentials,
    endpoint,
    searchParams,
    itemSchema,
  }: {
    credentials: CrispCredentials;
    endpoint: CrispWebsiteEndpoint;
    searchParams?: Record<string, string>;
    itemSchema: Item;
  }): CrispResult<z.output<Item>[]> {
    const url = toCrispWebsiteUrl({
      websiteId: credentials.websiteId,
      endpoint,
      searchParams,
    });
    const requestResult = await this.request({
      credentials,
      method: 'GET',
      url,
    });
    if (!requestResult.success) {
      return requestResult;
    }
    const crispResponse = requestResult.data;
    const isListingMissing = crispResponse.status === 'not-found';
    if (isListingMissing) {
      return this.fail(`GET ${redactEmails(url)}: HTTP ${HTTP_NOT_FOUND}`);
    }
    const bodyResult = crispBodySchema.safeParse(
      await crispResponse.response.json().catch(() => undefined)
    );
    const itemsResult = z.array(itemSchema).safeParse(bodyResult.data?.data);
    if (!itemsResult.success) {
      return this.fail(`GET ${redactEmails(url)}: unexpected body`);
    }
    return success(itemsResult.data);
  }

  private async deleteIfPresent({
    credentials,
    endpoint,
  }: {
    credentials: CrispCredentials;
    endpoint: CrispWebsiteEndpoint;
  }): CrispResult<void> {
    const requestResult = await this.request({
      credentials,
      method: 'DELETE',
      url: toCrispWebsiteUrl({ websiteId: credentials.websiteId, endpoint }),
    });
    if (!requestResult.success) {
      return requestResult;
    }
    return success(undefined);
  }

  private async request({
    credentials,
    method,
    url,
    attempt = 0,
  }: {
    credentials: CrispCredentials;
    method: 'GET' | 'DELETE';
    url: string;
    attempt?: number;
  }): CrispResult<CrispResponse> {
    const fetchResult = await this.fetchCrisp({ credentials, method, url });
    if (!fetchResult.success) {
      return fetchResult;
    }
    const response = fetchResult.data;
    const canRetry =
      response.status === HTTP_TOO_MANY_REQUESTS &&
      attempt < MAX_RATE_LIMIT_RETRIES;
    if (canRetry) {
      await delay(retryDelayMs(response.headers.get('retry-after'), attempt));
      return this.request({ credentials, method, url, attempt: attempt + 1 });
    }
    if (response.status === HTTP_NOT_FOUND) {
      return success({ status: 'not-found' });
    }
    if (!response.ok) {
      return this.fail(
        `${method} ${redactEmails(url)}: HTTP ${response.status}`
      );
    }
    return success({ status: 'found', response });
  }

  private async fetchCrisp({
    credentials,
    method,
    url,
  }: {
    credentials: CrispCredentials;
    method: 'GET' | 'DELETE';
    url: string;
  }): CrispResult<Response> {
    try {
      return success(
        await fetch(url, {
          method,
          headers: {
            Authorization: credentials.authorization,
            'X-Crisp-Tier': 'website',
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
      );
    } catch (error) {
      return this.fail(
        `${method} ${redactEmails(url)}: ${getErrorMessage(error)}`
      );
    }
  }

  private withCredentials<Data>(
    call: (credentials: CrispCredentials) => CrispResult<Data>
  ): CrispResult<Data> {
    const identifier = this.configurationService.get(
      'CRISP_DELETE_API_IDENTIFIER'
    );
    const key = this.configurationService.get('CRISP_DELETE_API_KEY');
    const isDeletionTokenConfigured = Boolean(identifier && key);
    if (!isDeletionTokenConfigured) {
      return Promise.resolve(failure('CRISP_NOT_CONFIGURED'));
    }
    return call({
      authorization: `Basic ${Buffer.from(`${identifier}:${key}`).toString(
        'base64'
      )}`,
      websiteId: this.configurationService.get('CRISP_WEBSITE_ID'),
    });
  }

  private fail(reason: string): Result<never, CrispRequestError> {
    this.logger.error(`Crisp ${reason}`);
    return failure('CRISP_REQUEST_FAILED');
  }
}
