import { Injectable, Logger } from '@nestjs/common';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { getErrorMessage } from '@tet/domain/utils';
import { z } from 'zod';
import { toBrevoUrl } from './brevo-api-url.utils';

export type BrevoRequestError = 'BREVO_REQUEST_FAILED';

type BrevoResult<Data> = Promise<Result<Data, BrevoRequestError>>;

const HTTP_NOT_FOUND = 404;
const REQUEST_TIMEOUT_MS = 30_000;

const contactSchema = z.object({ id: z.number() });
const transactionalEmailsSchema = z.object({
  count: z.number().optional(),
  transactionalEmails: z.array(z.unknown()).default([]),
});
const brevoErrorSchema = z.object({ code: z.string() });

const readJson = (response: Response): Promise<unknown> =>
  response.json().catch(() => undefined);

const isNotFoundStatus = (response: Response): Promise<boolean> =>
  Promise.resolve(response.status === HTTP_NOT_FOUND);

const isDocumentNotFound = async (response: Response): Promise<boolean> => {
  if (!(await isNotFoundStatus(response))) {
    return false;
  }
  const bodyResult = brevoErrorSchema.safeParse(await readJson(response));
  return bodyResult.success && bodyResult.data.code === 'document_not_found';
};

@Injectable()
export class BrevoContactRepository {
  private readonly logger = new Logger(BrevoContactRepository.name);

  constructor(private readonly configurationService: ConfigurationService) {}

  async getContactId(email: string): BrevoResult<number | null> {
    const responseResult = await this.request({
      method: 'GET',
      url: toBrevoUrl({ name: 'contactByEmail', email }),
    });
    if (!responseResult.success) {
      return responseResult;
    }
    if (await isDocumentNotFound(responseResult.data)) {
      return success(null);
    }
    const contactResult = await this.readOkBody({
      response: responseResult.data,
      schema: contactSchema,
      action: 'contact reading',
    });
    if (!contactResult.success) {
      return contactResult;
    }
    return success(contactResult.data.id);
  }

  async countLastMonthTransactionalEmails(email: string): BrevoResult<number> {
    const responseResult = await this.request({
      method: 'GET',
      url: toBrevoUrl({ name: 'transactionalEmails', email, limit: 1 }),
    });
    if (!responseResult.success) {
      return responseResult;
    }
    const emailsResult = await this.readOkBody({
      response: responseResult.data,
      schema: transactionalEmailsSchema,
      action: 'transactional emails reading',
    });
    if (!emailsResult.success) {
      return emailsResult;
    }
    const { count, transactionalEmails } = emailsResult.data;
    const hasCount = count !== undefined;
    if (hasCount) {
      return success(count);
    }
    const hasListedEmails = transactionalEmails.length > 0;
    if (hasListedEmails) {
      return this.fail('transactional emails reading: missing count');
    }
    return success(0);
  }

  deleteContact(email: string): BrevoResult<void> {
    return this.deleteIfPresent({
      resource: 'contact',
      url: toBrevoUrl({ name: 'contactByEmail', email }),
      isAbsentAnswer: isDocumentNotFound,
    });
  }

  deleteEmailLogs(email: string): BrevoResult<void> {
    return this.deleteIfPresent({
      resource: 'email logs',
      url: toBrevoUrl({ name: 'emailLogs', email }),
      isAbsentAnswer: isNotFoundStatus,
    });
  }

  private async deleteIfPresent({
    resource,
    url,
    isAbsentAnswer,
  }: {
    resource: 'contact' | 'email logs';
    url: string;
    isAbsentAnswer: (response: Response) => Promise<boolean>;
  }): BrevoResult<void> {
    const responseResult = await this.request({ method: 'DELETE', url });
    if (!responseResult.success) {
      return responseResult;
    }
    const response = responseResult.data;
    if (response.ok) {
      return success(undefined);
    }
    const isAlreadyAbsent = await isAbsentAnswer(response);
    if (isAlreadyAbsent) {
      return success(undefined);
    }
    return this.fail(`${resource} deletion: HTTP ${response.status}`);
  }

  private async readOkBody<Schema extends z.ZodType>({
    response,
    schema,
    action,
  }: {
    response: Response;
    schema: Schema;
    action: string;
  }): BrevoResult<z.output<Schema>> {
    const isHttpError = !response.ok;
    if (isHttpError) {
      return this.fail(`${action}: HTTP ${response.status}`);
    }
    const bodyResult = schema.safeParse(await readJson(response));
    if (!bodyResult.success) {
      return this.fail(`${action}: unexpected body`);
    }
    return success(bodyResult.data);
  }

  private async request({
    method,
    url,
  }: {
    method: 'GET' | 'DELETE';
    url: string;
  }): BrevoResult<Response> {
    try {
      return success(
        await fetch(url, {
          method,
          headers: {
            'api-key': this.configurationService.get('BREVO_API_KEY'),
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
      );
    } catch (error) {
      return this.fail(`${method} request: ${getErrorMessage(error)}`);
    }
  }

  private fail(reason: string): Result<never, BrevoRequestError> {
    this.logger.error(`Brevo ${reason}`);
    return failure('BREVO_REQUEST_FAILED');
  }
}
