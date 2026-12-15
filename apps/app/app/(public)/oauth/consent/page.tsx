import { canUseAssistant } from '@/app/users/assistant/can-use-assistant';
import { OauthConsentView } from '@/app/users/authentications/oauth-consent/oauth-consent.view';
import { getUserOrNull } from '@tet/api/users/user-details.fetch.server';

/**
 * Page de consentement du serveur OAuth 2.1 de Supabase Auth (chemin
 * d'autorisation GOTRUE_OAUTH_SERVER_AUTHORIZATION_PATH, cf.
 * infra/nonprod/supabase-api/docker-compose.yml). Supabase y redirige
 * avec `authorization_id` quand un client OAuth (connecteur MCP) demande
 * l'accès au nom de l'utilisateur.
 *
 * Le jeton émis vaut une session sur toute l'API : seul un compte qui peut
 * utiliser le serveur MCP (support, super admin) peut le donner. Un usager
 * hameçonné vers cette page ne peut donc rien autoriser.
 */
export default async function OauthConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string }>;
}) {
  const [{ authorization_id }, user] = await Promise.all([
    searchParams,
    getUserOrNull(),
  ]);

  return (
    <OauthConsentView
      authorizationId={authorization_id ?? null}
      isForbidden={user !== null && !canUseAssistant(user)}
    />
  );
}
