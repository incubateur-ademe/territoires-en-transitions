import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { describe, expect, Mock, onTestFinished, test, vi } from 'vitest';
import { AirtableRecordsRepository } from './airtable-records.repository';
import { DeleteAirtableRecordsService } from './delete-airtable-records.service';

const USER_ID = '0c6f1d2e-7a4b-4c1e-9f3a-2b8d5e6f7a81';
const EMAIL = 'agent@collectivite.fr';

const AIRTABLE_API_URL = 'https://api.airtable.com/v0';

const toListingUrl = (tablePath: string): string =>
  `${AIRTABLE_API_URL}/${tablePath}/listRecords`;

const toDeletionUrl = (tablePath: string, recordIds: string[]): string =>
  `${AIRTABLE_API_URL}/${tablePath}?${recordIds
    .map((recordId) => `records%5B%5D=${recordId}`)
    .join('&')}`;

const configuration: Record<string, string> = {
  AIRTABLE_DELETE_ACCESS_TOKEN: 'jeton',
  AIRTABLE_IMPORT_DATABASE_ID: 'appImport',
  AIRTABLE_CRM_PERSONNES_TABLE_ID: 'tblPersonnes',
  AIRTABLE_CRM_DROITS_TABLE_ID: 'tblDroits',
  AIRTABLE_CRM_DATABASE_ID: 'appCrm',
  AIRTABLE_CRM_USERS_TABLE_ID: 'tblUsers',
  AIRTABLE_CRM_PROSPECTS_TABLE_ID: 'tblProspects',
};

const buildService = (
  overrides: Record<string, string | undefined> = {}
): DeleteAirtableRecordsService => {
  const values = { ...configuration, ...overrides };
  const configurationService = {
    get: (key: string) => values[key],
  } as unknown as ConfigurationService;
  return new DeleteAirtableRecordsService(
    new AirtableRecordsRepository(configurationService)
  );
};

type AirtableRecord = { id: string; fields: Record<string, unknown> };
type Page = { records: AirtableRecord[]; offset?: string };

type AirtableFetchMock = Mock<
  (url: string, init: RequestInit) => Promise<Response>
>;

const stubAirtable = ({
  pagesByTable = {},
  deleteStatuses = [],
}: {
  pagesByTable?: Record<string, Page[]>;
  deleteStatuses?: number[];
}): AirtableFetchMock => {
  const remainingPages = new Map(
    Object.entries(pagesByTable).map(([table, pages]) => [table, [...pages]])
  );
  const remainingDeleteStatuses = [...deleteStatuses];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    if (init.method === 'DELETE') {
      return new Response(null, {
        status: remainingDeleteStatuses.shift() ?? 200,
      });
    }
    const tableId = new URL(url).pathname.split('/').at(-2) ?? '';
    return Response.json(
      remainingPages.get(tableId)?.shift() ?? { records: [] }
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return fetchMock;
};

const toListingBodies = (
  fetchMock: AirtableFetchMock
): Array<[string, unknown]> =>
  fetchMock.mock.calls
    .filter(([, init]) => init.method === 'POST')
    .map(([url, init]): [string, unknown] => [
      url,
      JSON.parse(String(init.body)),
    ]);

const toDeletedUrls = (fetchMock: AirtableFetchMock): string[] =>
  fetchMock.mock.calls
    .filter(([, init]) => init.method === 'DELETE')
    .map(([url]) => url);

const airtableWithOneRecordPerTable: Record<string, Page[]> = {
  tblPersonnes: [
    {
      records: [
        { id: 'recPersonne', fields: { user_id: USER_ID } },
        { id: 'recAutre', fields: { user_id: 'autre-user-id' } },
      ],
    },
  ],
  tblDroits: [{ records: [{ id: 'recDroit', fields: { user_id: USER_ID } }] }],
  tblUsers: [{ records: [{ id: 'recUser', fields: { email: [EMAIL] } }] }],
  tblProspects: [
    {
      records: [
        { id: 'recProspect', fields: { Email: ' Agent@Collectivite.fr' } },
      ],
    },
  ],
};

const expectedReport = {
  tables: [
    { table: 'personnes', recordIds: ['recPersonne'] },
    { table: 'droits', recordIds: ['recDroit'] },
    { table: 'users', recordIds: ['recUser'] },
    { table: 'prospects', recordIds: ['recProspect'] },
  ],
};

describe('DeleteAirtableRecordsService.deleteRecords', () => {
  test('liste les enregistrements du compte, par user_id et par email, sans rien supprimer à blanc', async () => {
    const fetchMock = stubAirtable({
      pagesByTable: airtableWithOneRecordPerTable,
    });

    const result = await buildService().deleteRecords({
      userId: USER_ID,
      email: EMAIL,
      dryRun: true,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(toListingBodies(fetchMock)).toEqual([
      [
        toListingUrl('appImport/tblPersonnes'),
        { filterByFormula: `{user_id}='${USER_ID}'` },
      ],
      [
        toListingUrl('appImport/tblDroits'),
        { filterByFormula: `{user_id}='${USER_ID}'` },
      ],
      [
        toListingUrl('appCrm/tblUsers'),
        { filterByFormula: `LOWER(TRIM({email}))='${EMAIL}'` },
      ],
      [
        toListingUrl('appCrm/tblProspects'),
        { filterByFormula: `LOWER(TRIM({Email}))='${EMAIL}'` },
      ],
    ]);
    expect(toDeletedUrls(fetchMock)).toEqual([]);
  });

  test('supprime les enregistrements listés, et seulement eux', async () => {
    const fetchMock = stubAirtable({
      pagesByTable: airtableWithOneRecordPerTable,
    });

    const result = await buildService().deleteRecords({
      userId: USER_ID,
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({ success: true, data: expectedReport });
    expect(toDeletedUrls(fetchMock)).toEqual([
      toDeletionUrl('appImport/tblPersonnes', ['recPersonne']),
      toDeletionUrl('appImport/tblDroits', ['recDroit']),
      toDeletionUrl('appCrm/tblUsers', ['recUser']),
      toDeletionUrl('appCrm/tblProspects', ['recProspect']),
    ]);
  });

  test('lit toutes les pages et supprime par lots de 10', async () => {
    const droits = Array.from({ length: 12 }, (_, index) => ({
      id: `recDroit${index}`,
      fields: { user_id: USER_ID },
    }));
    const fetchMock = stubAirtable({
      pagesByTable: {
        tblDroits: [
          { records: droits.slice(0, 5), offset: 'page-2' },
          { records: droits.slice(5) },
        ],
      },
    });

    await buildService().deleteRecords({
      userId: USER_ID,
      email: EMAIL,
      dryRun: false,
    });

    expect(toListingBodies(fetchMock)).toContainEqual([
      toListingUrl('appImport/tblDroits'),
      { filterByFormula: `{user_id}='${USER_ID}'`, offset: 'page-2' },
    ]);
    expect(toDeletedUrls(fetchMock)).toEqual([
      toDeletionUrl(
        'appImport/tblDroits',
        droits.slice(0, 10).map(({ id }) => id)
      ),
      toDeletionUrl('appImport/tblDroits', ['recDroit10', 'recDroit11']),
    ]);
  });

  test("échappe l'apostrophe de l'email dans la formule", async () => {
    const fetchMock = stubAirtable({});

    await buildService().deleteRecords({
      userId: USER_ID,
      email: "o'brien@collectivite.fr",
      dryRun: true,
    });

    expect(toListingBodies(fetchMock)).toContainEqual([
      toListingUrl('appCrm/tblUsers'),
      { filterByFormula: "LOWER(TRIM({email}))='o\\'brien@collectivite.fr'" },
    ]);
  });

  test('attend 30 secondes et réessaie quand Airtable limite le débit', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const fetchMock = stubAirtable({
      pagesByTable: airtableWithOneRecordPerTable,
      deleteStatuses: [429],
    });

    const pendingResult = buildService().deleteRecords({
      userId: USER_ID,
      email: EMAIL,
      dryRun: false,
    });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(toDeletedUrls(fetchMock)).toEqual([
      toDeletionUrl('appImport/tblPersonnes', ['recPersonne']),
    ]);
    await vi.advanceTimersByTimeAsync(1);

    expect(await pendingResult).toEqual({
      success: true,
      data: expectedReport,
    });
    expect(toDeletedUrls(fetchMock)).toEqual([
      toDeletionUrl('appImport/tblPersonnes', ['recPersonne']),
      toDeletionUrl('appImport/tblPersonnes', ['recPersonne']),
      toDeletionUrl('appImport/tblDroits', ['recDroit']),
      toDeletionUrl('appCrm/tblUsers', ['recUser']),
      toDeletionUrl('appCrm/tblProspects', ['recProspect']),
    ]);
  });

  test('échoue quand Airtable refuse la suppression', async () => {
    stubAirtable({
      pagesByTable: airtableWithOneRecordPerTable,
      deleteStatuses: [403],
    });

    const result = await buildService().deleteRecords({
      userId: USER_ID,
      email: EMAIL,
      dryRun: false,
    });

    expect(result).toEqual({
      success: false,
      error: 'AIRTABLE_REQUEST_FAILED',
    });
  });

  test.each([
    {
      label: 'un id de compte vide',
      userId: ' ',
      email: EMAIL,
      error: 'AIRTABLE_USER_ID_MISSING',
    },
    {
      label: 'un email vide',
      userId: USER_ID,
      email: '',
      error: 'AIRTABLE_EMAIL_MISSING',
    },
  ])(
    'refuse $label sans appeler Airtable',
    async ({ userId, email, error }) => {
      const fetchMock = stubAirtable({});

      const result = await buildService().deleteRecords({
        userId,
        email,
        dryRun: false,
      });

      expect(result).toEqual({ success: false, error });
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  test.each(['AIRTABLE_DELETE_ACCESS_TOKEN', 'AIRTABLE_CRM_DROITS_TABLE_ID'])(
    "échoue sans appeler Airtable quand %s n'est pas configuré",
    async (missingKey) => {
      const fetchMock = stubAirtable({});

      const result = await buildService({
        [missingKey]: undefined,
      }).deleteRecords({ userId: USER_ID, email: EMAIL, dryRun: true });

      expect(result).toEqual({
        success: false,
        error: 'AIRTABLE_NOT_CONFIGURED',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );
});
