import type { BeforeSendFn } from 'posthog-js';

/**
 * Paramètres d'URL qui portent un secret ou une donnée personnelle : OTP et
 * email des liens de connexion, ticket OIDC, `token_hash` du pont de session,
 * code OAuth, jetons Supabase. `code` n'est utilisé par l'app que pour OAuth.
 */
const SENSITIVE_PARAMS = new Set([
  'otp',
  'email',
  'ticket',
  'token',
  'token_hash',
  'code',
  'access_token',
  'refresh_token',
  'provider_token',
]);

/** Segments de chemin qui sont eux-mêmes un secret : le jeton d'invitation. */
const SECRET_PATH_SEGMENT = /(\/invitation\/)[^/?#]+/g;

const REDACTED = 'redacted';
const RELATIVE_BASE = 'http://relative.invalid';
const MAX_DEPTH = 5;

/** Masque en place ; `true` si un paramètre a changé. */
const redactParams = (params: URLSearchParams, depth: number): boolean => {
  let changed = false;
  for (const [name, value] of [...params.entries()]) {
    if (SENSITIVE_PARAMS.has(name)) {
      params.set(name, REDACTED);
      changed = true;
    } else if (value.startsWith('/') || /^https?:\/\//i.test(value)) {
      // `redirect_to`, `next`… portent une URL qui a ses propres secrets.
      const redacted = redactUrl(value, depth + 1);
      if (redacted !== value) {
        params.set(name, redacted);
        changed = true;
      }
    }
  }
  return changed;
};

const redactUrl = (value: string, depth: number): string => {
  if (depth > MAX_DEPTH) {
    return value;
  }
  const isRelative = value.startsWith('/');
  let url: URL;
  try {
    url = new URL(value, isRelative ? RELATIVE_BASE : undefined);
  } catch {
    return value;
  }
  if (isRelative && url.origin !== RELATIVE_BASE) {
    // `//hôte/…` : URL absolue sans schéma, traitée comme telle.
    return redactUrl(`https:${value}`, depth).replace(/^https:/, '');
  }

  const pathname = url.pathname.replace(SECRET_PATH_SEGMENT, `$1${REDACTED}`);
  let changed = pathname !== url.pathname;
  url.pathname = pathname;
  changed = redactParams(url.searchParams, depth) || changed;
  if (url.hash.includes('=')) {
    const hashParams = new URLSearchParams(url.hash.slice(1));
    if (redactParams(hashParams, depth)) {
      url.hash = hashParams.toString();
      changed = true;
    }
  }

  if (!changed) {
    return value;
  }
  return isRelative ? url.href.slice(RELATIVE_BASE.length) : url.href;
};

/**
 * Masque les secrets d'une URL : paramètres sensibles (query et fragment, où
 * Supabase dépose ses jetons), jeton d'invitation du chemin, et URL imbriquées
 * dans `redirect_to` ou `next`. Renvoie la valeur telle quelle sinon.
 */
export function redactSensitiveUrl(value: string): string {
  return redactUrl(value, 0);
}

const URL_IN_TEXT = /https?:\/\/[^\s"'<>`]+/gi;

/**
 * Toute chaîne est traitée : une URL complète est masquée directement, et
 * dans un texte libre (message d'exception…) seules les URL absolues qu'il
 * contient le sont.
 */
const redactString = (value: string): string =>
  /^https?:\/\/\S+$/i.test(value)
    ? redactSensitiveUrl(value)
    : value.replace(URL_IN_TEXT, (url) => redactSensitiveUrl(url));

const redactValue = (value: unknown, depth: number): unknown => {
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (depth > MAX_DEPTH || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  const record = value as Record<string, unknown>;
  for (const [key, item] of Object.entries(record)) {
    record[key] = redactValue(item, depth + 1);
  }
  return record;
};

/**
 * Filtre `before_send` : aucune URL ne part vers PostHog avec un secret, que
 * l'événement soit capturé à la main (`$pageview`) ou automatiquement
 * (`$current_url`, `$referrer`, `$initial_*`, exceptions, autocapture), y
 * compris dans les objets imbriqués et les textes libres.
 */
export const redactSensitiveUrlsBeforeSend: BeforeSendFn = (event) => {
  redactValue(event.properties, 0);
  redactValue(event.$set, 0);
  redactValue(event.$set_once, 0);
  return event;
};
