const BREVO_API_URL = 'https://api.brevo.com';

export type BrevoEndpoint =
  | { name: 'contactByEmail'; email: string }
  | { name: 'transactionalEmails'; email: string; limit: number }
  | { name: 'emailLogs'; email: string };

type EndpointLocation = {
  segments: string[];
  searchParams: Record<string, string>;
};

const toEndpointLocation = (endpoint: BrevoEndpoint): EndpointLocation => {
  switch (endpoint.name) {
    case 'contactByEmail':
      return {
        segments: ['contacts', endpoint.email],
        searchParams: { identifierType: 'email_id' },
      };
    case 'transactionalEmails':
      return {
        segments: ['smtp', 'emails'],
        searchParams: { email: endpoint.email, limit: String(endpoint.limit) },
      };
    case 'emailLogs':
      return { segments: ['smtp', 'log', endpoint.email], searchParams: {} };
  }
};

export const toBrevoUrl = (endpoint: BrevoEndpoint): string => {
  const { segments, searchParams } = toEndpointLocation(endpoint);
  const path = ['v3', ...segments].map(encodeURIComponent).join('/');
  const query = new URLSearchParams(searchParams).toString();
  return new URL(
    query ? `/${path}?${query}` : `/${path}`,
    BREVO_API_URL
  ).toString();
};
