import type { BeforeSendFn } from 'posthog-js';

/**
 * Paramètres d'URL qui portent un secret ou une donnée personnelle : OTP et
 * email des liens de connexion, ticket OIDC, `token_hash` du pont de session,
 * code OAuth, jetons Supabase.
 */
const SENSITIVE_PARAMS = [
  'otp',
  'email',
  'ticket',
  'token',
  'token_hash',
  'code',
  'access_token',
  'refresh_token',
  'provider_token',
] as const;

const REDACTED = 'redacted';

const redactParams = (params: URLSearchParams): boolean => {
  let redacted = false;
  for (const name of SENSITIVE_PARAMS) {
    if (params.has(name)) {
      params.set(name, REDACTED);
      redacted = true;
    }
  }
  return redacted;
};

/**
 * Masque les paramètres sensibles d'une URL, dans la query comme dans le
 * fragment (Supabase y dépose ses jetons). Renvoie la valeur telle quelle si
 * ce n'est pas une URL absolue.
 */
export function redactSensitiveUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }

  const queryRedacted = redactParams(url.searchParams);

  let hashRedacted = false;
  if (url.hash.includes('=')) {
    const hashParams = new URLSearchParams(url.hash.slice(1));
    hashRedacted = redactParams(hashParams);
    if (hashRedacted) {
      url.hash = hashParams.toString();
    }
  }

  return queryRedacted || hashRedacted ? url.toString() : value;
}

const redactRecord = (record: Record<string, unknown> | undefined) => {
  if (!record) {
    return;
  }
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === 'string' && /^https?:\/\//i.test(value)) {
      record[key] = redactSensitiveUrl(value);
    }
  }
};

/**
 * Filtre `before_send` : aucune URL ne part vers PostHog avec un secret, que
 * l'événement soit capturé à la main (`$pageview`) ou automatiquement
 * (`$current_url`, `$referrer`, `$initial_*`, exceptions, autocapture).
 */
export const redactSensitiveUrlsBeforeSend: BeforeSendFn = (event) => {
  redactRecord(event.properties);
  redactRecord(event.$set);
  redactRecord(event.$set_once);
  return event;
};
