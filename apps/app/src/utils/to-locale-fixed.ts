/**
 * Formate un nombre en français avec le nombre de décimales voulu : virgule
 * pour les décimales, espace pour les milliers (43 000), quelle que soit la
 * langue du navigateur.
 */
export const toLocaleFixed = (n: number, maximumFractionDigits = 1): string =>
  n ? n.toLocaleString('fr-FR', { maximumFractionDigits }) : '0';
