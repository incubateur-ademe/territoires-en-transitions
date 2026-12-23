import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { describe, expect, Mock, onTestFinished, test, vi } from 'vitest';
import { DeletePosthogPersonsService } from './delete-posthog-persons.service';
import { PosthogPersonsRepository } from './posthog-persons.repository';

const USER_ID = '0c6f1d2e-7a4b-4c1e-9f3a-2b8d5e6f7a81';
const PROJECT_URL = 'https://eu.posthog.com/api/projects/12975';
const BY_USER_ID_URL = `${PROJECT_URL}/persons/?distinct_id=${USER_ID}`;
const BULK_DELETE_URL = `${PROJECT_URL}/persons/bulk_delete/`;

const PERSON = {
  uuid: 'personne-1',
  distinct_ids: [USER_ID, 'anonyme-1'],
};
const OTHER_PERSON = {
  uuid: 'personne-2',
  distinct_ids: [USER_ID, 'anonyme-2'],
};

const configuration: Record<string, unknown> = {
  POSTHOG_DELETE_PERSONS_API_KEY: 'phx_cle',
  POSTHOG_PROJECT_ID: 12975,
  POSTHOG_API_HOST: 'https://eu.posthog.com/',
};

function buildService(
  overrides: Record<string, unknown> = {}
): DeletePosthogPersonsService {
  const values = { ...configuration, ...overrides };
  const configurationService = {
    get: (key: string) => values[key],
  } as unknown as ConfigurationService;
  return new DeletePosthogPersonsService(
    new PosthogPersonsRepository(configurationService)
  );
}

type PosthogAnswers = Record<string, () => Response>;

type PosthogFetchMock = Mock<
  (url: string, init?: RequestInit) => Promise<Response>
>;

const toPersonsPage = (
  results: Array<typeof PERSON>,
  next: string | null = null
): Response => Response.json({ next, results });

const toBulkDeleteResponse = (deletionErrors: unknown[] = []): Response =>
  Response.json(
    {
      persons_found: 1,
      persons_queued_for_deletion: 1,
      deletion_errors: deletionErrors,
    },
    { status: 202 }
  );

function stubPosthog(answers: PosthogAnswers): PosthogFetchMock {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    const answer = answers[url];
    if (!answer) {
      throw new Error(`unexpected PostHog call: ${url}`);
    }
    return answer();
  });
  vi.stubGlobal('fetch', fetchMock);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return fetchMock;
}

const posthogWithOnePerson: PosthogAnswers = {
  [BY_USER_ID_URL]: () => toPersonsPage([PERSON]),
  [BULK_DELETE_URL]: () => toBulkDeleteResponse(),
};

const expectedReport = {
  persons: [{ uuid: 'personne-1', distinctIds: [USER_ID, 'anonyme-1'] }],
};

describe('DeletePosthogPersonsService.deletePersons', () => {
  test("liste les personnes de l'id du compte, sans rien supprimer à blanc", async () => {
    const fetchMock = stubPosthog(posthogWithOnePerson);

    const result = await buildService().deletePersons({
      userId: USER_ID,
      dryRun: true,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([BY_USER_ID_URL]);
  });

  test('supprime les personnes listées, avec leurs événements et enregistrements', async () => {
    const fetchMock = stubPosthog(posthogWithOnePerson);

    const result = await buildService().deletePersons({
      userId: USER_ID,
      dryRun: false,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(fetchMock).toHaveBeenLastCalledWith(BULK_DELETE_URL, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer phx_cle',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ids: ['personne-1'],
        delete_events: true,
        delete_recordings: true,
      }),
      signal: expect.any(AbortSignal),
    });
  });

  test.each([
    `${BY_USER_ID_URL}&offset=100`,
    `https://eu.posthog.com/api/environments/12975/persons/?distinct_id=${USER_ID}&offset=100`,
    'https://ailleurs.example/persons/?offset=100',
    `${PROJECT_URL}/persons/../../12976/persons/?offset=100`,
  ])(
    "ne reprend que l'offset de la page suivante, sur l'URL du projet : %s",
    async (nextPageUrl) => {
      const fetchMock = stubPosthog({
        [BY_USER_ID_URL]: () => toPersonsPage([PERSON], nextPageUrl),
        [`${BY_USER_ID_URL}&offset=100`]: () => toPersonsPage([OTHER_PERSON]),
      });

      const result = await buildService().deletePersons({
        userId: USER_ID,
        dryRun: true,
      });

      expect(result).toEqual({
        success: true,
        data: {
          persons: [
            { uuid: 'personne-1', distinctIds: [USER_ID, 'anonyme-1'] },
            { uuid: 'personne-2', distinctIds: [USER_ID, 'anonyme-2'] },
          ],
        },
      });
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
        BY_USER_ID_URL,
        `${BY_USER_ID_URL}&offset=100`,
      ]);
    }
  );

  test("échoue quand la page suivante n'indique pas d'offset", async () => {
    const fetchMock = stubPosthog({
      [BY_USER_ID_URL]: () =>
        toPersonsPage([PERSON], `${PROJECT_URL}/persons/?cursor=abc`),
    });

    const result = await buildService().deletePersons({
      userId: USER_ID,
      dryRun: true,
    });

    expect(result).toEqual({
      success: false,
      error: 'POSTHOG_REQUEST_FAILED',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("n'appelle pas la suppression quand PostHog ne connaît pas le compte", async () => {
    const fetchMock = stubPosthog({
      [BY_USER_ID_URL]: () => toPersonsPage([]),
    });

    const result = await buildService().deletePersons({
      userId: USER_ID,
      dryRun: false,
    });

    expect(result).toEqual({ success: true, data: { persons: [] } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('réussit quand PostHog accepte la suppression sans corps de réponse', async () => {
    stubPosthog({
      ...posthogWithOnePerson,
      [BULK_DELETE_URL]: () => new Response(null, { status: 202 }),
    });

    const result = await buildService().deletePersons({
      userId: USER_ID,
      dryRun: false,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
  });

  test.each([
    {
      label: 'PostHog refuse la suppression',
      bulkDelete: () => new Response(null, { status: 403 }),
    },
    {
      label: 'PostHog renvoie une page HTML à la place du résumé',
      bulkDelete: () =>
        new Response('<html>Bad gateway</html>', { status: 200 }),
    },
    {
      label: 'PostHog renvoie un résumé de suppression illisible',
      bulkDelete: () =>
        Response.json({ deletion_errors: null }, { status: 202 }),
    },
    {
      label: "PostHog n'a pas pu supprimer une personne",
      bulkDelete: () => toBulkDeleteResponse([{ id: 'personne-1' }]),
    },
  ])('échoue quand $label', async ({ bulkDelete }) => {
    stubPosthog({ ...posthogWithOnePerson, [BULK_DELETE_URL]: bulkDelete });

    const result = await buildService().deletePersons({
      userId: USER_ID,
      dryRun: false,
    });

    expect(result).toEqual({
      success: false,
      error: 'POSTHOG_REQUEST_FAILED',
    });
  });

  test('échoue quand PostHog refuse la lecture des personnes', async () => {
    stubPosthog({
      [BY_USER_ID_URL]: () => new Response(null, { status: 401 }),
    });

    const result = await buildService().deletePersons({
      userId: USER_ID,
      dryRun: true,
    });

    expect(result).toEqual({
      success: false,
      error: 'POSTHOG_REQUEST_FAILED',
    });
  });

  test("échoue sans appeler PostHog quand la clé de suppression n'est pas configurée", async () => {
    const fetchMock = stubPosthog(posthogWithOnePerson);

    const result = await buildService({
      POSTHOG_DELETE_PERSONS_API_KEY: undefined,
    }).deletePersons({ userId: USER_ID, dryRun: true });

    expect(result).toEqual({
      success: false,
      error: 'POSTHOG_NOT_CONFIGURED',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('refuse un id de compte vide sans appeler PostHog', async () => {
    const fetchMock = stubPosthog(posthogWithOnePerson);

    const result = await buildService().deletePersons({
      userId: ' ',
      dryRun: false,
    });

    expect(result).toEqual({
      success: false,
      error: 'POSTHOG_USER_ID_MISSING',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
