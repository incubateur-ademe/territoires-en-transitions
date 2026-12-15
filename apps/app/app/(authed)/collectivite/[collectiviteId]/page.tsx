import { RedirectToCollectiviteRoot } from '@/app/collectivites/redirect-to-collectivite-root';

/**
 * `/collectivite/<id>` n'a pas de contenu propre : on renvoie vers la racine de
 * la collectivité (lien inséré notamment dans les notes CRM Crisp).
 *
 * Hors de `(acces-restreint)` : sa garde « collectivité standard » bloquerait
 * un service déconcentré avant qu'il ne soit redirigé vers ses demandes d'avis.
 */
export default function CollectiviteRootPage() {
  return <RedirectToCollectiviteRoot />;
}
