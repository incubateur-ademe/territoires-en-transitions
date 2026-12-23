const CRISP_API_URL = 'https://api.crisp.chat';

export type CrispWebsiteEndpoint =
  | { name: 'profilesPage'; page: number }
  | { name: 'profile'; peopleId: string }
  | { name: 'profileConversationsPage'; peopleId: string; page: number }
  | { name: 'conversation'; sessionId: string };

const toEndpointSegments = (endpoint: CrispWebsiteEndpoint): string[] => {
  switch (endpoint.name) {
    case 'profilesPage':
      return ['people', 'profiles', String(endpoint.page)];
    case 'profile':
      return ['people', 'profile', endpoint.peopleId];
    case 'profileConversationsPage':
      return [
        'people',
        'conversations',
        endpoint.peopleId,
        'list',
        String(endpoint.page),
      ];
    case 'conversation':
      return ['conversation', endpoint.sessionId];
  }
};

export const toCrispWebsiteUrl = ({
  websiteId,
  endpoint,
  searchParams = {},
}: {
  websiteId: string;
  endpoint: CrispWebsiteEndpoint;
  searchParams?: Record<string, string>;
}): string => {
  const path = ['v1', 'website', websiteId, ...toEndpointSegments(endpoint)]
    .map(encodeURIComponent)
    .join('/');
  const query = new URLSearchParams(searchParams).toString();
  return new URL(
    query ? `/${path}?${query}` : `/${path}`,
    CRISP_API_URL
  ).toString();
};
