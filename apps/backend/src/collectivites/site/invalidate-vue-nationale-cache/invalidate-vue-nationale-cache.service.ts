import { Injectable, Logger } from '@nestjs/common';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { getErrorMessage } from '@tet/domain/utils';

export const VUE_NATIONALE_CACHE_PATH = '/api/cache/vue-nationale';

const TIMEOUT_MS = 5_000;

export type InvalidateVueNationaleCacheError =
  | 'SITE_NON_CONFIGURE'
  | 'SITE_INJOIGNABLE'
  | 'SITE_REFUS';

@Injectable()
export class InvalidateVueNationaleCacheService {
  private readonly logger = new Logger(InvalidateVueNationaleCacheService.name);

  constructor(private readonly configurationService: ConfigurationService) {}

  async invalidate(): Promise<Result<void, InvalidateVueNationaleCacheError>> {
    const siteUrl = this.configurationService.get('SITE_URL');
    const secret = this.configurationService.get('SITE_REVALIDATE_SECRET');
    if (!siteUrl || !secret) {
      return failure('SITE_NON_CONFIGURE');
    }

    let response: Response;
    try {
      response = await fetch(new URL(VUE_NATIONALE_CACHE_PATH, siteUrl), {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        `Cache de la vue nationale non vidé, site injoignable : ${getErrorMessage(
          error
        )}`
      );
      return failure('SITE_INJOIGNABLE', error as Error);
    }

    if (!response.ok) {
      this.logger.error(
        `Cache de la vue nationale non vidé, le site a répondu ${response.status}`
      );
      return failure('SITE_REFUS');
    }

    return success(undefined);
  }
}
