import { signInPath } from '@/app/app/paths';
import { LinkOidcIdentityConfirmSessionView } from '@/app/users/authentications/oidc/link-oidc-identity/link-oidc-identity.confirm-session.view';
import { OIDC_TICKET_BINDING_COOKIE } from '@/app/users/authentications/oidc/link-oidc-identity/link-oidc-identity.cookies';
import { sanitizeNextPath } from '@/app/users/authentications/sanitize-next-path';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

type PageProps = {
  searchParams: Promise<{ ticket?: string; next?: string }>;
};

/**
 * Écran atteint juste après la reconnexion classique (cas « Oui ») : le
 * middleware d'`apps/auth` ramène ici via `redirect_to` une fois la session
 * classique posée. La vue cliente déclenche la liaison des identités au
 * montage, avec le secret du cookie httpOnly qui lie le ticket à ce
 * navigateur : un ticket reçu par lien d'un tiers ne passe pas.
 */
export default async function Page({ searchParams }: PageProps) {
  const { ticket, next } = await searchParams;

  if (!ticket) {
    redirect(signInPath);
  }

  const ticketBinding = (await cookies()).get(
    OIDC_TICKET_BINDING_COOKIE
  )?.value;

  return (
    <LinkOidcIdentityConfirmSessionView
      ticket={ticket}
      ticketBinding={ticketBinding}
      next={sanitizeNextPath(next)}
    />
  );
}
