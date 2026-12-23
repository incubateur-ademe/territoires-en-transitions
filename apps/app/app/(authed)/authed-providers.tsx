'use client';

import AccepterCGUModal from '@/app/app/pages/Auth/AccepterCGUModal';
import { AutoAttachmentWelcomeModal } from '@/app/users/authentications/oidc/auto-attachment/auto-attachment.welcome.modal';
import { LinkOidcIdentityBanner } from '@/app/users/authentications/oidc/link-oidc-identity/link-oidc-identity.banner';
import { LinkOidcIdentityModal } from '@/app/users/authentications/oidc/link-oidc-identity/link-oidc-identity.modal';
import { SuperAdminModeProvider } from '@/app/users/authorizations/super-admin-mode/super-admin-mode.provider';
import { AuthenticationRequiredProvider } from '@/app/utils/error/authentication-required.provider';
import { NPSTracker } from '@/app/utils/nps/nps-tracker';
import { CollectiviteProvider } from '@tet/api/collectivites';
import { UserProviderStoreClient } from '@tet/api/users';
import { UserWithRolesAndPermissions } from '@tet/domain/users';
import dynamic from 'next/dynamic';
import { ReactNode } from 'react';

const BannerInfo = dynamic(
  () => import('../../src/utils/banner/banner-info.widget'),
  {
    ssr: false,
  }
);

export function AuthedProviders({
  user,
  children,
}: {
  user: UserWithRolesAndPermissions;
  children: ReactNode;
}) {
  return (
    <UserProviderStoreClient user={user}>
      <AuthenticationRequiredProvider key={user.id}>
        <CollectiviteProvider user={user}>
          <SuperAdminModeProvider>
            <NPSTracker />
            <AutoAttachmentWelcomeModal />
            <AccepterCGUModal />
            <LinkOidcIdentityModal />
            <BannerInfo />
            <LinkOidcIdentityBanner />
            {children}
          </SuperAdminModeProvider>
        </CollectiviteProvider>
      </AuthenticationRequiredProvider>
    </UserProviderStoreClient>
  );
}
