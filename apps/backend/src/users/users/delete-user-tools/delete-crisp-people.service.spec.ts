import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { describe, expect, Mock, onTestFinished, test, vi } from 'vitest';
import { CrispPeopleRepository } from './crisp-people.repository';
import { DeleteCrispPeopleService } from './delete-crisp-people.service';

const EMAIL = 'agent@collectivite.fr';
const WEBSITE_URL = 'https://api.crisp.chat/v1/website/site-crisp';
const toProfilesUrl = (page: number): string =>
  `${WEBSITE_URL}/people/profiles/${page}?search_text=agent%40collectivite.fr&per_page=50`;
const toConversationsUrl = (peopleId: string, page: number): string =>
  `${WEBSITE_URL}/people/conversations/${peopleId}/list/${page}`;

const configuration: Record<string, string> = {
  CRISP_DELETE_API_IDENTIFIER: 'identifiant',
  CRISP_DELETE_API_KEY: 'cle',
  CRISP_WEBSITE_ID: 'site-crisp',
};

function buildService(
  overrides: Record<string, string | undefined> = {}
): DeleteCrispPeopleService {
  const values = { ...configuration, ...overrides };
  const configurationService = {
    get: (key: string) => values[key],
  } as unknown as ConfigurationService;
  return new DeleteCrispPeopleService(
    new CrispPeopleRepository(configurationService)
  );
}

const toCrispData = (data: unknown): Response =>
  Response.json({ error: false, reason: 'ok', data });

type CrispFetchMock = Mock<
  (url: string, init: RequestInit) => Promise<Response>
>;

function stubCrisp(answers: Record<string, () => Response>): CrispFetchMock {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const answer =
      answers[`${init.method} ${url}`] ??
      (init.method === 'GET' ? () => toCrispData([]) : undefined);
    if (!answer) {
      throw new Error(`unexpected Crisp call: ${init.method} ${url}`);
    }
    return answer();
  });
  vi.stubGlobal('fetch', fetchMock);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return fetchMock;
}

const toDeletedUrls = (fetchMock: CrispFetchMock): string[] =>
  fetchMock.mock.calls
    .filter(([, init]) => init.method === 'DELETE')
    .map(([url]) => url.replace(`${WEBSITE_URL}/`, ''));

const toCrispWithOneProfile = ({
  conversationsLinkedAfterListing = [],
  conversationDeletionAnswers = {},
}: {
  conversationsLinkedAfterListing?: string[];
  conversationDeletionAnswers?: Record<string, () => Response>;
} = {}): Record<string, () => Response> => {
  const deletedSessionIds = new Set<string>();
  const listedSessionIds = ['session-1', 'session-2', 'session-3'];
  const toLinkedSessionIds = (): string[] =>
    [
      ...listedSessionIds,
      ...(deletedSessionIds.size > 0 ? conversationsLinkedAfterListing : []),
    ].filter((sessionId) => !deletedSessionIds.has(sessionId));
  const deleteConversation = (sessionId: string) => (): Response => {
    deletedSessionIds.add(sessionId);
    return conversationDeletionAnswers[sessionId]?.() ?? toCrispData({});
  };
  return {
    [`GET ${toProfilesUrl(1)}`]: () =>
      toCrispData([
        { people_id: 'profil-1', email: 'Agent@Collectivite.fr' },
        { people_id: 'profil-2', email: 'autre.agent@collectivite.fr' },
      ]),
    [`GET ${toConversationsUrl('profil-1', 1)}`]: () =>
      toCrispData(toLinkedSessionIds().slice(0, 2)),
    [`GET ${toConversationsUrl('profil-1', 2)}`]: () =>
      toCrispData(toLinkedSessionIds().slice(2)),
    [`DELETE ${WEBSITE_URL}/conversation/session-1`]:
      deleteConversation('session-1'),
    [`DELETE ${WEBSITE_URL}/conversation/session-2`]:
      deleteConversation('session-2'),
    [`DELETE ${WEBSITE_URL}/conversation/session-3`]:
      deleteConversation('session-3'),
    [`DELETE ${WEBSITE_URL}/people/profile/profil-1`]: () => toCrispData({}),
  };
};

const expectedReport = {
  profiles: [
    {
      peopleId: 'profil-1',
      email: EMAIL,
      sessionIds: ['session-1', 'session-2', 'session-3'],
    },
  ],
};

describe('DeleteCrispPeopleService.deletePeople', () => {
  test("liste les profils de l'email exact et toutes leurs conversations, sans rien supprimer à blanc", async () => {
    const fetchMock = stubCrisp(toCrispWithOneProfile());

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: true,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(toDeletedUrls(fetchMock)).toEqual([]);
  });

  test('supprime les conversations, puis le profil', async () => {
    const fetchMock = stubCrisp(toCrispWithOneProfile());

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(toDeletedUrls(fetchMock)).toEqual([
      'conversation/session-1',
      'conversation/session-2',
      'conversation/session-3',
      'people/profile/profil-1',
    ]);
  });

  test('retrouve aussi les profils au-delà de la première page, même quand Crisp renvoie des pages courtes', async () => {
    stubCrisp({
      [`GET ${toProfilesUrl(1)}`]: () =>
        toCrispData(
          Array.from({ length: 20 }, (_, index) => ({
            people_id: `homonyme-${index}`,
            email: `agent.${index}@collectivite.fr`,
          }))
        ),
      [`GET ${toProfilesUrl(2)}`]: () =>
        toCrispData([{ people_id: 'profil-3', email: EMAIL }]),
    });

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: true,
    });

    expect(result).toEqual({
      success: true,
      data: {
        profiles: [{ peopleId: 'profil-3', email: EMAIL, sessionIds: [] }],
      },
    });
  });

  test("cherche l'email sans les espaces qui l'entourent", async () => {
    stubCrisp(toCrispWithOneProfile());

    const result = await buildService().deletePeople({
      email: `  ${EMAIL} `,
      dryRun: true,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
  });

  test('accepte une suppression confirmée sans corps de réponse', async () => {
    const fetchMock = stubCrisp(
      toCrispWithOneProfile({
        conversationDeletionAnswers: {
          'session-1': () => new Response(null, { status: 204 }),
        },
      })
    );

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(toDeletedUrls(fetchMock)).toEqual([
      'conversation/session-1',
      'conversation/session-2',
      'conversation/session-3',
      'people/profile/profil-1',
    ]);
  });

  test("encode les identifiants Crisp dans l'URL", async () => {
    let isConversationDeleted = false;
    const fetchMock = stubCrisp({
      [`GET ${toProfilesUrl(1)}`]: () =>
        toCrispData([{ people_id: 'profil/1', email: EMAIL }]),
      [`GET ${toConversationsUrl('profil%2F1', 1)}`]: () =>
        toCrispData(isConversationDeleted ? [] : ['session/1']),
      [`DELETE ${WEBSITE_URL}/conversation/session%2F1`]: () => {
        isConversationDeleted = true;
        return toCrispData({});
      },
      [`DELETE ${WEBSITE_URL}/people/profile/profil%2F1`]: () =>
        toCrispData({}),
    });

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: true,
      data: {
        profiles: [
          { peopleId: 'profil/1', email: EMAIL, sessionIds: ['session/1'] },
        ],
      },
    });
    expect(toDeletedUrls(fetchMock)).toEqual([
      'conversation/session%2F1',
      'people/profile/profil%2F1',
    ]);
  });

  test("échoue quand Crisp ne trouve pas la liste des profils, au lieu d'annoncer un compte absent", async () => {
    stubCrisp({
      [`GET ${toProfilesUrl(1)}`]: () =>
        Response.json(
          { error: true, reason: 'website_not_found' },
          { status: 404 }
        ),
    });

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: true,
    });

    expect(result).toEqual({ success: false, error: 'CRISP_REQUEST_FAILED' });
  });

  test('ignore un profil sans email parmi les résultats de la recherche', async () => {
    stubCrisp({
      ...toCrispWithOneProfile(),
      [`GET ${toProfilesUrl(1)}`]: () =>
        toCrispData([
          { people_id: 'profil-sans-email', email: null },
          { people_id: 'profil-1', email: 'Agent@Collectivite.fr' },
        ]),
    });

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: true,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
  });

  test("garde le profil et échoue quand une conversation s'y rattache pendant la purge", async () => {
    const fetchMock = stubCrisp(
      toCrispWithOneProfile({ conversationsLinkedAfterListing: ['session-4'] })
    );

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: false,
      error: 'CRISP_CONVERSATIONS_REMAINING',
    });
    expect(toDeletedUrls(fetchMock)).toEqual([
      'conversation/session-1',
      'conversation/session-2',
      'conversation/session-3',
    ]);
  });

  test('garde le profil et échoue quand Crisp refuse de supprimer une conversation', async () => {
    const fetchMock = stubCrisp({
      ...toCrispWithOneProfile(),
      [`DELETE ${WEBSITE_URL}/conversation/session-2`]: () =>
        new Response(null, { status: 403 }),
    });

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({ success: false, error: 'CRISP_REQUEST_FAILED' });
    expect(toDeletedUrls(fetchMock)).not.toContain('people/profile/profil-1');
  });

  test('réussit quand une conversation est déjà supprimée dans Crisp', async () => {
    const fetchMock = stubCrisp(
      toCrispWithOneProfile({
        conversationDeletionAnswers: {
          'session-2': () =>
            Response.json(
              { error: true, reason: 'not_found' },
              { status: 404 }
            ),
        },
      })
    );

    const result = await buildService().deletePeople({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(toDeletedUrls(fetchMock)).toContain('people/profile/profil-1');
  });

  test('refuse un email vide sans appeler Crisp', async () => {
    const fetchMock = stubCrisp(toCrispWithOneProfile());

    const result = await buildService().deletePeople({
      email: ' ',
      dryRun: false,
    });

    expect(result).toEqual({ success: false, error: 'CRISP_EMAIL_MISSING' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("échoue sans appeler Crisp quand le jeton de suppression n'est pas configuré", async () => {
    const fetchMock = stubCrisp(toCrispWithOneProfile());

    const result = await buildService({
      CRISP_DELETE_API_KEY: undefined,
    }).deletePeople({ email: EMAIL, dryRun: true });

    expect(result).toEqual({ success: false, error: 'CRISP_NOT_CONFIGURED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
