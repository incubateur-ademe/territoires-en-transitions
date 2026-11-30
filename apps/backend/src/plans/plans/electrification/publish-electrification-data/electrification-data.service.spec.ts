import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ElectrificationDataService } from './electrification-data.service';

const privateMessage =
  'https://storage.example.test/object?token=private-token contact@example.test';

const buildService = (error: Error | null) =>
  new ElectrificationDataService(
    {
      client: {
        storage: {
          from: () => ({
            download: async () => ({ data: null, error }),
          }),
        },
      },
    } as never,
    {
      db: {
        select: () => ({
          from: () => ({
            where: async () => [{ name: 'existing-object' }],
          }),
        }),
      },
    } as never
  );

describe('ElectrificationDataService - diagnostic du téléchargement', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    {
      scenario: 'erreur HTTP',
      error: Object.assign(new Error(privateMessage), {
        name: 'StorageApiError',
        status: 403,
        statusCode: 'AccessDenied',
      }),
      context: {
        errorType: 'StorageApiError',
        httpStatus: 403,
        storageCode: 'AccessDenied',
      },
    },
    {
      scenario: 'erreur réseau',
      error: Object.assign(new Error(privateMessage), {
        name: 'StorageUnknownError',
        originalError: new TypeError(privateMessage, {
          cause: Object.assign(new Error(privateMessage), {
            code: 'ENOTFOUND',
          }),
        }),
      }),
      context: { errorType: 'StorageUnknownError', causeCode: 'ENOTFOUND' },
    },
    {
      scenario: 'réponse sans contenu',
      error: null,
      context: { errorType: 'EMPTY_RESPONSE' },
    },
  ])(
    'journalise le contexte sans données privées : $scenario',
    async ({ error, context }) => {
      const log = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => {});
      const service = buildService(error);

      expect(await service.getCatalogue('version-de-test')).toMatchObject({
        success: false,
        error: 'STORAGE_ERROR',
      });
      expect(log).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          operation: 'download',
          kind: 'catalogue',
          bucket: 'plans-electrification-data',
          path: expect.stringMatching(
            /^catalogue\/versions\/[a-f0-9]{64}\.json$/
          ),
          ...context,
        })
      );
      const logged = JSON.stringify(log.mock.calls);
      expect(logged).not.toContain('private-token');
      expect(logged).not.toContain('contact@example.test');
      expect(logged).not.toContain('storage.example.test');
    }
  );
});
