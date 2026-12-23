import { makeSignInUrl } from '@/app/app/paths';
import { sanitizeNextPath } from '@/app/users/authentications/sanitize-next-path';
import type { AppRouter } from '@tet/api';
import { isTRPCClientError } from '@trpc/client';

export function isAuthenticationRequired(error: unknown) {
  return (
    isTRPCClientError<AppRouter>(error) &&
    error.data?.code === 'UNAUTHORIZED' &&
    error.data.errorKey === 'AUTHENTICATION_REQUIRED'
  );
}

export function redirectToSignIn() {
  const { pathname, search, hash } = window.location;
  const next = sanitizeNextPath(pathname + search + hash);
  window.location.replace(makeSignInUrl(next));
}
