import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { areAllFeatureFlagsEnabled, FeatureFlagKey } from '@tet/domain/utils';
import { PostHog } from 'posthog-node';
import {
  EventTracker,
  FeatureFlagEvaluationOptions,
  TrackedEvent,
} from './event-tracker.interface';

@Injectable()
export class PostHogEventTracker
  implements EventTracker, OnApplicationShutdown
{
  private readonly logger = new Logger(PostHogEventTracker.name);
  private readonly posthog: PostHog | null = null;

  constructor(private readonly configurationService: ConfigurationService) {
    const postHogKey = this.configurationService.get('POSTHOG_KEY');
    const postHogHost = this.configurationService.get('POSTHOG_HOST');
    if (postHogKey && postHogHost) {
      this.posthog = new PostHog(postHogKey, {
        host: postHogHost,
        flushAt: 20,
        flushInterval: 10_000,
        featureFlagsPollingInterval: 60_000,
      });
      this.logger.log('Tracking PostHog initialisé');
    } else {
      this.logger.warn('POSTHOG_KEY non trouvée');
    }
  }

  capture(params: TrackedEvent) {
    if (!this.posthog) {
      return;
    }

    this.posthog.capture({
      ...params,
      properties: {
        ...params.properties,
        environment: this.configurationService.get('ENV_NAME') || 'local',
      },
    });
  }

  isEnabled(): boolean {
    return this.posthog !== null;
  }

  async shutdown(): Promise<void> {
    if (this.posthog) {
      await this.posthog.shutdown();
      this.logger.log('Arrêt du tracking PostHog');
    }
  }

  async isFeatureEnabled(
    featureFlagKey: FeatureFlagKey,
    userId: string,
    collectiviteId?: number,
    options: FeatureFlagEvaluationOptions = {}
  ): Promise<boolean> {
    if (
      !options.requireExplicitActivation &&
      (process.env.NODE_ENV === 'development' ||
        process.env.NODE_ENV === 'test' ||
        areAllFeatureFlagsEnabled(process.env.ENV_NAME))
    ) {
      return true;
    }

    if (!this.posthog) {
      return false;
    }

    const isFlagEnabled = await this.posthog.isFeatureEnabled(
      featureFlagKey,
      userId,
      collectiviteId
        ? {
            groups: {
              collectivite: `${collectiviteId}`,
            },
          }
        : undefined
    );

    return isFlagEnabled || false;
  }

  async onApplicationShutdown() {
    await this.shutdown();
  }
}
