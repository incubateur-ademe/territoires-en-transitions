'use client';

import { makeCollectiviteUsersUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import { ErrorCard } from '@/app/utils/error/error.card';
import { useUser } from '@tet/api/users';
import { Alert, Button, Field, Input, PageHeader } from '@tet/ui';
import { parseAsString, useQueryState } from 'nuqs';
import { useState } from 'react';
import { z } from 'zod';
import { AttachCollectiviteModal } from './attach-collectivite.modal';
import { CollectivitePicker, PickedCollectivite } from './collectivite.picker';
import {
  PendingInvitation,
  useGetUserAccounts,
  UserAccount,
} from './data/use-get-user-accounts';
import { PendingInvitationsList } from './pending-invitations.list';
import { UserAccountCard } from './user-account.card';

// Même normalisation que l'API, pour ne pas lui envoyer un email qu'elle refuse.
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ pattern: z.regexes.unicodeEmail }));

type Search =
  | { status: 'idle' }
  | { status: 'invalid-email' }
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | {
      status: 'no-account';
      email: string;
      pendingInvitations: PendingInvitation[];
    }
  | { status: 'found'; accounts: UserAccount[] };

/** L'email cherché reste dans l'URL : le lien se partage et survit au rechargement. */
const useSearchUserAccounts = () => {
  const [urlEmail, setUrlEmail] = useQueryState(
    'email',
    parseAsString.withDefault('')
  );
  const parsed = emailSchema.safeParse(urlEmail);
  const email = parsed.success ? parsed.data : null;
  const { data, isError, refetch } = useGetUserAccounts(email);

  const search: Search = (() => {
    if (!urlEmail) return { status: 'idle' };
    if (!email) return { status: 'invalid-email' };
    if (isError) return { status: 'error', retry: () => refetch() };
    if (!data) return { status: 'loading' };
    if (data.accounts.length === 0) {
      return {
        status: 'no-account',
        email,
        pendingInvitations: data.pendingInvitations,
      };
    }
    return { status: 'found', accounts: data.accounts };
  })();

  return { urlEmail, setUrlEmail, search };
};

const EmailSearchForm = ({
  email,
  isInvalid,
  onSearch,
}: {
  email: string;
  isInvalid: boolean;
  onSearch: (email: string) => void;
}) => (
  <form
    className="flex items-start gap-4"
    onSubmit={(event) => {
      event.preventDefault();
      const value = new FormData(event.currentTarget).get('email');
      onSearch(typeof value === 'string' ? value.trim() : '');
    }}
  >
    <Field
      title={appLabels.comptesAdminRechercheEmail}
      htmlFor="users-admin-email"
      className="grow max-w-xl"
      state={isInvalid ? 'error' : 'default'}
      message={isInvalid ? appLabels.comptesAdminEmailInvalide : undefined}
    >
      <Input
        id="users-admin-email"
        name="email"
        type="text"
        inputMode="email"
        autoComplete="off"
        defaultValue={email}
        data-test="users.admin.email"
      />
    </Field>
    <Button type="submit" className="mt-8" dataTest="users.admin.rechercher">
      {appLabels.rechercher}
    </Button>
  </form>
);

const SearchResult = ({
  search,
  currentUserId,
}: {
  search: Search;
  currentUserId: string;
}) => {
  switch (search.status) {
    case 'idle':
    case 'invalid-email':
      return null;
    case 'loading':
      return <SpinnerLoader />;
    case 'error':
      return (
        <ErrorCard
          title={appLabels.uneErreurEstSurvenue}
          retry={search.retry}
        />
      );
    case 'no-account':
      return (
        <section
          className="flex flex-col gap-4 border border-grey-3 rounded-lg p-6 bg-white"
          data-test="users.admin.aucun-compte"
        >
          <Alert state="info" title={appLabels.comptesAdminAucunCompte} />
          <h3 className="mb-0 text-base">{appLabels.invitationsEnAttente}</h3>
          {search.pendingInvitations.length > 0 ? (
            <PendingInvitationsList invitations={search.pendingInvitations} />
          ) : (
            <p className="mb-0 text-sm text-grey-7">
              {appLabels.comptesAdminAucuneInvitation}
            </p>
          )}
          <div>
            <AttachCollectiviteModal
              email={search.email}
              label={appLabels.comptesAdminInviter}
              successMessage={appLabels.comptesAdminInviterSucces}
              dataTest="users.admin.inviter"
            />
          </div>
        </section>
      );
    case 'found':
      return (
        <div className="flex flex-col gap-6">
          {search.accounts.length > 1 && (
            <Alert
              state="warning"
              title={appLabels.comptesAdminPlusieursComptes({
                count: search.accounts.length,
              })}
            />
          )}
          {search.accounts.map((account) => (
            <UserAccountCard
              key={account.id}
              account={account}
              isCurrentUser={account.id === currentUserId}
            />
          ))}
        </div>
      );
  }
};

const CollectiviteSearch = () => {
  const [collectivite, setCollectivite] = useState<PickedCollectivite | null>(
    null
  );
  return (
    <section className="flex flex-col gap-4 border border-grey-3 rounded-lg p-6 bg-white">
      <h3 className="mb-0 text-base">
        {appLabels.comptesAdminRechercheCollectivite}
      </h3>
      <div className="flex flex-wrap items-center gap-4">
        <div className="grow max-w-xl">
          <CollectivitePicker
            dataTest="users.admin.recherche-collectivite"
            value={collectivite}
            onChange={setCollectivite}
          />
        </div>
        {collectivite && (
          <Button
            variant="underlined"
            size="sm"
            dataTest="users.admin.recherche-collectivite.membres-link"
            href={makeCollectiviteUsersUrl({ collectiviteId: collectivite.id })}
          >
            {appLabels.comptesAdminGestionDesMembres}
          </Button>
        )}
      </div>
    </section>
  );
};

export const UserAccountsView = () => {
  const { id: currentUserId } = useUser();
  const { urlEmail, setUrlEmail, search } = useSearchUserAccounts();

  return (
    <div className="flex flex-col gap-8 pb-12">
      <PageHeader>
        <PageHeader.Title>
          {appLabels.administrationUtilisateurs}
        </PageHeader.Title>
      </PageHeader>
      <EmailSearchForm
        // Remonté quand l'URL change d'ailleurs (précédent, lien partagé).
        key={urlEmail}
        email={urlEmail}
        isInvalid={search.status === 'invalid-email'}
        onSearch={(email) => setUrlEmail(email || null)}
      />
      <SearchResult search={search} currentUserId={currentUserId} />
      <CollectiviteSearch />
    </div>
  );
};
