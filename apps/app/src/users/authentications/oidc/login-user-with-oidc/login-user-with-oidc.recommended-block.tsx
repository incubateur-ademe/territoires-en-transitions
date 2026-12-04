'use client';

import { appLabels } from '@/app/labels/catalog';
import {
  Badge,
  Event,
  LoginMethod,
  ProConnectButton,
  useEventTracker,
} from '@tet/ui';
import { buildLoginWithOidcUrl } from './login-user-with-oidc.urls';

export const Separateur = ({ label }: { label: string }) => (
  <div className="flex items-center gap-3.5 my-5">
    <span className="flex-1 h-px bg-grey-3" />
    <span className="text-base font-medium text-grey-8 text-center">
      {label}
    </span>
    <span className="flex-1 h-px bg-grey-3" />
  </div>
);

/**
 * Fournisseur d'identité mis en avant sur l'écran de connexion : c'est le
 * parcours recommandé, la création de compte ne passe plus que par lui.
 */
export const OidcRecommendedBlock = ({
  backendUrl,
  provider,
  next,
}: {
  backendUrl: string;
  provider: string;
  /** Destination d'après authentification (`redirect_to` de la page). */
  next?: string;
}) => {
  const trackEvent = useEventTracker();

  return (
    <div className="flex flex-col gap-2 mt-6 mb-1">
      <div className="flex justify-center">
        <div className="relative">
          <ProConnectButton
            id="connexion-oidc-recommande"
            url={buildLoginWithOidcUrl({ backendUrl, provider, next })}
            onClick={() =>
              trackEvent(Event.auth.login.click, {
                methode: 'oidc' satisfies LoginMethod,
                provider,
                origine: 'connexion',
                recommande: true,
              })
            }
          />
          <Badge
            title={appLabels.oidcRecommandeBadge}
            variant="success"
            size="sm"
            dataTest="oidc.recommande"
            className="pointer-events-none absolute -top-4 -right-5"
          />
        </div>
      </div>
      <p className="text-center text-sm text-grey-7 m-0">
        {appLabels.oidcSousTitreConnexion}
      </p>
    </div>
  );
};
