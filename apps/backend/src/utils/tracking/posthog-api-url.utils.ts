const POSTHOG_PROJECT_ENDPOINT_PATHS = {
  persons: 'persons/',
  bulkDeletePersons: 'persons/bulk_delete/',
} as const;

export type PosthogProjectEndpoint =
  keyof typeof POSTHOG_PROJECT_ENDPOINT_PATHS;

export const toPosthogProjectUrl = ({
  apiHost,
  projectId,
  endpoint,
  searchParams = {},
}: {
  apiHost: string;
  projectId: number;
  endpoint: PosthogProjectEndpoint;
  searchParams?: Record<string, string>;
}): string => {
  const query = new URLSearchParams(searchParams).toString();
  const path = `/api/projects/${projectId}/${POSTHOG_PROJECT_ENDPOINT_PATHS[endpoint]}`;
  return new URL(query ? `${path}?${query}` : path, apiHost).toString();
};

export const toPosthogNextPageOffset = (
  nextPageUrl: string
): string | undefined => {
  if (!URL.canParse(nextPageUrl)) {
    return undefined;
  }
  return new URL(nextPageUrl).searchParams.get('offset') ?? undefined;
};
