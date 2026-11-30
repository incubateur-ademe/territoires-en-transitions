const DOMAIN = 'territoiresentransitions.fr';

/**
 * Compile le motif d'origine (ex. `https://test-app-*-tet.koyeb.app`) en
 * expression qui doit couvrir toute l'origine. `*` ne couvre que des
 * caractères de nom d'hôte, sans `.` : un motif ne peut donc pas déborder sur
 * un autre domaine (`https://test-app-x.evil.example-tet.koyeb.app`).
 */
const compileOriginPattern = (pattern: string) =>
  new RegExp(
    `^${pattern
      .split('*')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
      .join('[a-z0-9-]*')}$`,
    'i'
  );

/**
 * Vérifie l'origine des requêtes (pour ajouter ou non les en-têtes CORS)
 */
export const isAllowedOrigin = (
  origin: string,
  env: string,
  allowedOriginPattern?: string
) => {
  // en mode dev ou test on laisse tout passer
  if (env !== 'production') {
    return true;
  }

  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }

  // si la var. d'env. n'est pas présente on n'autorise que notre domaine et ses sous-domaines
  if (!allowedOriginPattern) {
    return url.host === DOMAIN || url.host.endsWith(`.${DOMAIN}`);
  }

  return compileOriginPattern(allowedOriginPattern).test(url.origin);
};
