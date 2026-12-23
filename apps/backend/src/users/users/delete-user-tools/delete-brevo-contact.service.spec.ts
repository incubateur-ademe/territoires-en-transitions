import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { describe, expect, Mock, onTestFinished, test, vi } from 'vitest';
import { BrevoContactRepository } from './brevo-contact.repository';
import { DeleteBrevoContactService } from './delete-brevo-contact.service';

const EMAIL = 'agent+rgpd@collectivite.fr';
const ENCODED_EMAIL = 'agent%2Brgpd%40collectivite.fr';
const BREVO_API_URL = 'https://api.brevo.com/v3';
const CONTACT_URL = `${BREVO_API_URL}/contacts/${ENCODED_EMAIL}?identifierType=email_id`;
const EMAILS_URL = `${BREVO_API_URL}/smtp/emails?email=${ENCODED_EMAIL}&limit=1`;
const EMAIL_LOGS_URL = `${BREVO_API_URL}/smtp/log/${ENCODED_EMAIL}`;

const buildService = (): DeleteBrevoContactService => {
  const configurationService = {
    get: () => 'cle-brevo',
  } as unknown as ConfigurationService;
  return new DeleteBrevoContactService(
    new BrevoContactRepository(configurationService)
  );
};

const notFound = (): Response =>
  Response.json(
    { code: 'document_not_found', message: 'Document does not exist' },
    { status: 404 }
  );
const deleted = (): Response => new Response(null, { status: 204 });

const brevoWithContact: Record<string, () => Response> = {
  [`GET ${CONTACT_URL}`]: () => Response.json({ id: 42, email: EMAIL }),
  [`GET ${EMAILS_URL}`]: () =>
    Response.json({ count: 3, transactionalEmails: [{}] }),
  [`DELETE ${CONTACT_URL}`]: deleted,
  [`DELETE ${EMAIL_LOGS_URL}`]: deleted,
};

type BrevoFetchMock = Mock<
  (url: string, init: RequestInit) => Promise<Response>
>;

const stubBrevo = (answers: Record<string, () => Response>): BrevoFetchMock => {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const answer = answers[`${init.method} ${url}`];
    if (!answer) {
      throw new Error(`unexpected Brevo call: ${init.method} ${url}`);
    }
    return answer();
  });
  vi.stubGlobal('fetch', fetchMock);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return fetchMock;
};

const toDeletedUrls = (fetchMock: BrevoFetchMock): string[] =>
  fetchMock.mock.calls
    .filter(([, init]) => init.method === 'DELETE')
    .map(([url]) => url);

describe('DeleteBrevoContactService.deleteContactAndEmailLogs', () => {
  test('liste le contact et les emails transactionnels du dernier mois, sans rien supprimer à blanc', async () => {
    const fetchMock = stubBrevo(brevoWithContact);

    const result = await buildService().deleteContactAndEmailLogs({
      email: EMAIL,
      dryRun: true,
    });

    expect(result).toEqual({
      success: true,
      data: { contactId: 42, lastMonthTransactionalEmailCount: 3 },
    });
    expect(toDeletedUrls(fetchMock)).toEqual([]);
  });

  test("supprime le contact et tous les logs d'emails transactionnels de l'adresse", async () => {
    const fetchMock = stubBrevo(brevoWithContact);

    const result = await buildService().deleteContactAndEmailLogs({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: true,
      data: { contactId: 42, lastMonthTransactionalEmailCount: 3 },
    });
    expect(toDeletedUrls(fetchMock)).toEqual([EMAIL_LOGS_URL, CONTACT_URL]);
    expect(fetchMock).toHaveBeenCalledWith(CONTACT_URL, {
      method: 'DELETE',
      headers: { 'api-key': 'cle-brevo' },
      signal: expect.any(AbortSignal),
    });
  });

  test('supprime le contact et les logs même quand le comptage des emails échoue', async () => {
    const fetchMock = stubBrevo({
      ...brevoWithContact,
      [`GET ${EMAILS_URL}`]: () => new Response(null, { status: 429 }),
    });

    const result = await buildService().deleteContactAndEmailLogs({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: true,
      data: { contactId: 42, lastMonthTransactionalEmailCount: null },
    });
    expect(toDeletedUrls(fetchMock)).toEqual([EMAIL_LOGS_URL, CONTACT_URL]);
  });

  test('rend un comptage inconnu quand Brevo liste des emails sans leur total', async () => {
    const fetchMock = stubBrevo({
      ...brevoWithContact,
      [`GET ${EMAILS_URL}`]: () =>
        Response.json({ transactionalEmails: [{ email: EMAIL }] }),
    });

    const result = await buildService().deleteContactAndEmailLogs({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: true,
      data: { contactId: 42, lastMonthTransactionalEmailCount: null },
    });
    expect(toDeletedUrls(fetchMock)).toEqual([EMAIL_LOGS_URL, CONTACT_URL]);
  });

  test('refuse un email vide sans appeler Brevo', async () => {
    const fetchMock = stubBrevo(brevoWithContact);

    const result = await buildService().deleteContactAndEmailLogs({
      email: ' ',
      dryRun: false,
    });

    expect(result).toEqual({ success: false, error: 'BREVO_EMAIL_MISSING' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("réussit quand Brevo n'a ni contact ni log pour cette adresse", async () => {
    stubBrevo({
      [`GET ${CONTACT_URL}`]: notFound,
      [`GET ${EMAILS_URL}`]: () => Response.json({}),
      [`DELETE ${CONTACT_URL}`]: notFound,
      [`DELETE ${EMAIL_LOGS_URL}`]: notFound,
    });

    const result = await buildService().deleteContactAndEmailLogs({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: true,
      data: { contactId: null, lastMonthTransactionalEmailCount: 0 },
    });
  });

  test.each([
    {
      label: 'un 404 qui ne dit pas que le contact est absent',
      contactDeletion: () => new Response('Not Found', { status: 404 }),
    },
    {
      label: 'un 404 avec un autre code Brevo',
      contactDeletion: () =>
        Response.json({ code: 'invalid_parameter' }, { status: 404 }),
    },
    {
      label: 'un refus',
      contactDeletion: () => new Response(null, { status: 401 }),
    },
  ])(
    'échoue quand Brevo répond $label à la suppression',
    async ({ contactDeletion }) => {
      stubBrevo({
        ...brevoWithContact,
        [`DELETE ${CONTACT_URL}`]: contactDeletion,
      });

      const result = await buildService().deleteContactAndEmailLogs({
        email: EMAIL,
        dryRun: false,
      });

      expect(result).toEqual({ success: false, error: 'BREVO_REQUEST_FAILED' });
    }
  );

  test("réussit quand Brevo répond 404, quel que soit son code, à la suppression des logs d'une adresse sans email", async () => {
    const fetchMock = stubBrevo({
      ...brevoWithContact,
      [`DELETE ${EMAIL_LOGS_URL}`]: () =>
        Response.json({ code: 'not_found' }, { status: 404 }),
    });

    const result = await buildService().deleteContactAndEmailLogs({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: true,
      data: { contactId: 42, lastMonthTransactionalEmailCount: 3 },
    });
    expect(toDeletedUrls(fetchMock)).toEqual([EMAIL_LOGS_URL, CONTACT_URL]);
  });

  test('garde le contact et échoue quand Brevo refuse la suppression des logs', async () => {
    const fetchMock = stubBrevo({
      ...brevoWithContact,
      [`DELETE ${EMAIL_LOGS_URL}`]: () => new Response(null, { status: 500 }),
    });

    const result = await buildService().deleteContactAndEmailLogs({
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({ success: false, error: 'BREVO_REQUEST_FAILED' });
    expect(toDeletedUrls(fetchMock)).toEqual([EMAIL_LOGS_URL]);
  });

  test("cherche l'adresse sans espaces autour et en minuscules", async () => {
    stubBrevo(brevoWithContact);

    const result = await buildService().deleteContactAndEmailLogs({
      email: ' Agent+RGPD@Collectivite.fr ',
      dryRun: true,
    });

    expect(result).toEqual({
      success: true,
      data: { contactId: 42, lastMonthTransactionalEmailCount: 3 },
    });
  });
});
