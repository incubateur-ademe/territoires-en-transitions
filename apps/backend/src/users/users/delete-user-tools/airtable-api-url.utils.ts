const AIRTABLE_API_URL = 'https://api.airtable.com';

export type AirtableTableEndpoint =
  | { name: 'listRecords' }
  | { name: 'deleteRecords'; recordIds: string[] };

type EndpointLocation = {
  segments: string[];
  searchParams: Array<[string, string]>;
};

const toEndpointLocation = (
  endpoint: AirtableTableEndpoint
): EndpointLocation => {
  switch (endpoint.name) {
    case 'listRecords':
      return { segments: ['listRecords'], searchParams: [] };
    case 'deleteRecords':
      return {
        segments: [],
        searchParams: endpoint.recordIds.map((recordId) => [
          'records[]',
          recordId,
        ]),
      };
  }
};

export const toAirtableTableUrl = ({
  databaseId,
  tableId,
  endpoint,
}: {
  databaseId: string;
  tableId: string;
  endpoint: AirtableTableEndpoint;
}): string => {
  const { segments, searchParams } = toEndpointLocation(endpoint);
  const path = ['v0', databaseId, tableId, ...segments]
    .map(encodeURIComponent)
    .join('/');
  const query = new URLSearchParams(searchParams).toString();
  return new URL(
    query ? `/${path}?${query}` : `/${path}`,
    AIRTABLE_API_URL
  ).toString();
};
