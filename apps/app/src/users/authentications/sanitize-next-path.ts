const PARSING_ORIGIN = 'http://internal.invalid';
const hasControlCharacter = (value: string) =>
  [...value].some((char) => {
    const code = char.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });

/**
 * Ne conserve `next` que s'il s'agit d'un chemin relatif interne sûr, et le
 * renvoie normalisé.
 *
 * `next` vient de la query string, donc potentiellement d'un attaquant : sans
 * ce filtre, `?next=//evil.example` redirige hors du domaine après
 * authentification (open redirect). `//host` est une URL protocole-relative,
 * `\` est normalisé en `/` par les navigateurs, et le parseur d'URL supprime
 * tabulations et retours à la ligne : `/\t/evil.example` deviendrait
 * `//evil.example`. On vérifie donc aussi le résultat une fois parsé, où la
 * résolution des `.` peut à son tour produire un chemin en `//`.
 *
 * Miroir de `sanitizeNextPath` côté backend
 * (`apps/backend/src/users/authentications/oidc/oidc.utils.ts`), que le
 * backend ne peut pas importer d'ici.
 */
export function sanitizeNextPath(
  next: string | null | undefined
): string | undefined {
  if (typeof next !== 'string' || !next) {
    return undefined;
  }
  if (
    !next.startsWith('/') ||
    next.startsWith('//') ||
    next.includes('\\') ||
    hasControlCharacter(next)
  ) {
    return undefined;
  }

  const parsed = new URL(next, PARSING_ORIGIN);
  if (parsed.origin !== PARSING_ORIGIN || parsed.pathname.startsWith('//')) {
    return undefined;
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
