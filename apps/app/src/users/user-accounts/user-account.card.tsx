import { CollectiviteRoleDropdown } from '@/app/collectivites/membres/list-membres/list-membres.table-row.editable-cell';
import { makeCollectiviteUsersUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { getTextFormattedDate } from '@/app/utils/formatUtils';
import { Alert, Badge, Button, Modal, ModalFooterOKCancel } from '@tet/ui';
import BadgeAcces from '../../../app/(authed)/collectivite/[collectiviteId]/(commun)/users/_components/badge-acces';
import { AttachCollectiviteModal } from './attach-collectivite.modal';
import { UserAccount } from './data/use-get-user-accounts';
import {
  useRemoveAccess,
  useSetUserDeactivated,
  useSetUserVerified,
  useUpdateAccessRole,
} from './data/use-mutate-user-account';
import { PendingInvitationsList } from './pending-invitations.list';

type AccountStatus = 'active' | 'deactivated' | 'deleted';

const getAccountStatus = (account: UserAccount): AccountStatus => {
  if (account.isDeleted) return 'deleted';
  return account.isDeactivated ? 'deactivated' : 'active';
};

const getFullName = (account: UserAccount) =>
  `${account.prenom} ${account.nom}`.trim() || account.email;

const DeactivateButton = ({ account }: { account: UserAccount }) => {
  const { deactivate } = useSetUserDeactivated();
  const activeCount = account.collectivites.filter((c) => c.isActive).length;

  return (
    <Modal
      size="md"
      title={appLabels.comptesAdminDesactiverTitre}
      subTitle={account.email}
      render={() => (
        <ul className="mb-0">
          <li>{appLabels.comptesAdminDesactiverConnexion}</li>
          <li>
            {appLabels.comptesAdminDesactiverAcces({ count: activeCount })}
          </li>
          <li>{appLabels.comptesAdminDesactiverNom}</li>
        </ul>
      )}
      renderFooter={({ close }) => (
        <ModalFooterOKCancel
          btnOKProps={{
            children: appLabels.comptesAdminDesactiver,
            variant: 'danger',
            dataTest: 'users.admin.desactiver.confirmer',
            onClick: () => {
              deactivate.mutate({ userId: account.id, isDeactivated: true });
              close();
            },
          }}
          btnCancelProps={{ onClick: close }}
        />
      )}
    >
      <Button
        size="sm"
        variant="grey"
        icon="user-forbid-line"
        dataTest="users.admin.desactiver"
      >
        {appLabels.comptesAdminDesactiver}
      </Button>
    </Modal>
  );
};

const RemoveAccessButton = ({
  account,
  collectivite,
}: {
  account: UserAccount;
  collectivite: UserAccount['collectivites'][number];
}) => {
  const { mutate: remove } = useRemoveAccess();

  return (
    <Modal
      size="sm"
      title={appLabels.comptesAdminRetirerTitre}
      subTitle={account.email}
      render={() => (
        <p className="mb-0">
          {appLabels.comptesAdminRetirerMessage({
            personne: getFullName(account),
            collectivite: collectivite.nom,
          })}
        </p>
      )}
      renderFooter={({ close }) => (
        <ModalFooterOKCancel
          btnOKProps={{
            dataTest: 'users.admin.retirer.confirmer',
            onClick: () => {
              remove({
                collectiviteId: collectivite.collectiviteId,
                userId: account.id,
              });
              close();
            },
          }}
          btnCancelProps={{ onClick: close }}
        />
      )}
    >
      <Button
        size="xs"
        variant="grey"
        icon="delete-bin-line"
        dataTest="users.admin.retirer"
      >
        {appLabels.comptesAdminRetirer}
      </Button>
    </Modal>
  );
};

const CollectivitesList = ({
  account,
  isEditable,
}: {
  account: UserAccount;
  isEditable: boolean;
}) => {
  const updateRole = useUpdateAccessRole();

  if (account.collectivites.length === 0) {
    return (
      <p className="mb-0 text-sm text-grey-7">
        {appLabels.comptesAdminAucuneCollectivite}
      </p>
    );
  }

  return (
    <ul className="flex flex-col mb-0 p-0 list-none">
      {account.collectivites.map((collectivite) => {
        // Un accès inactif se rétablit en rattachant à nouveau le compte.
        const canEdit = isEditable && collectivite.isActive;
        return (
          <li
            key={collectivite.collectiviteId}
            className="flex flex-wrap items-center gap-4 py-2 border-b border-grey-3 last:border-0"
            data-test="users.admin.collectivite"
          >
            <div className="flex items-center gap-2 grow">
              <Button
                variant="underlined"
                size="sm"
                dataTest="users.admin.collectivite.membres-link"
                href={makeCollectiviteUsersUrl({
                  collectiviteId: collectivite.collectiviteId,
                })}
              >
                {collectivite.nom}
              </Button>
              <span className="text-xs text-grey-7">
                {appLabels.comptesAdminCollectiviteId(
                  collectivite.collectiviteId
                )}
              </span>
            </div>
            <Badge
              size="sm"
              variant={collectivite.isActive ? 'success' : 'grey'}
              title={
                collectivite.isActive
                  ? appLabels.comptesAdminAccesActif
                  : appLabels.comptesAdminAccesInactif
              }
            />
            {canEdit ? (
              <>
                <CollectiviteRoleDropdown
                  value={collectivite.role}
                  onSelect={(role) =>
                    updateRole({
                      collectiviteId: collectivite.collectiviteId,
                      userId: account.id,
                      role,
                    })
                  }
                />
                <RemoveAccessButton
                  account={account}
                  collectivite={collectivite}
                />
              </>
            ) : (
              <BadgeAcces acces={collectivite.role} size="sm" />
            )}
          </li>
        );
      })}
    </ul>
  );
};

const AccountActions = ({
  account,
  status,
  isCurrentUser,
}: {
  account: UserAccount;
  status: AccountStatus;
  isCurrentUser: boolean;
}) => {
  const { mutate: verify, isPending: isVerifying } = useSetUserVerified();
  const { reactivate } = useSetUserDeactivated();

  switch (status) {
    case 'deleted':
      return <Alert state="info" title={appLabels.comptesAdminSupprimeInfo} />;
    case 'deactivated':
      return (
        <div className="flex flex-col gap-2">
          <div>
            <Button
              size="sm"
              icon="user-follow-line"
              loading={reactivate.isPending}
              dataTest="users.admin.reactiver"
              onClick={() =>
                reactivate.mutate({ userId: account.id, isDeactivated: false })
              }
            >
              {appLabels.comptesAdminReactiver}
            </Button>
          </div>
          <p className="mb-0 text-sm text-grey-7">
            {appLabels.comptesAdminReactiverInfo}
          </p>
        </div>
      );
    case 'active':
      return (
        <div className="flex flex-wrap gap-3">
          {!account.isVerified && (
            <Button
              size="sm"
              icon="checkbox-circle-line"
              loading={isVerifying}
              dataTest="users.admin.verifier"
              onClick={() => verify({ userId: account.id })}
            >
              {appLabels.comptesAdminVerifier}
            </Button>
          )}
          <AttachCollectiviteModal
            email={account.email}
            label={appLabels.comptesAdminRattacher}
            successMessage={appLabels.comptesAdminRattacherSucces}
            dataTest="users.admin.rattacher"
          />
          {!isCurrentUser && <DeactivateButton account={account} />}
        </div>
      );
  }
};

export const UserAccountCard = ({
  account,
  isCurrentUser,
}: {
  account: UserAccount;
  isCurrentUser: boolean;
}) => {
  const status = getAccountStatus(account);
  const hasDistinctAuthEmail =
    account.authEmail !== null &&
    account.authEmail.toLowerCase() !== account.email.toLowerCase();

  return (
    <section
      className="flex flex-col gap-6 border border-grey-3 rounded-lg p-6 bg-white"
      data-test="users.admin.compte"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="mb-0">{getFullName(account)}</h3>
          <Badge
            size="sm"
            variant={account.isVerified ? 'success' : 'warning'}
            title={
              account.isVerified
                ? appLabels.comptesAdminVerifie
                : appLabels.comptesAdminNonVerifie
            }
          />
          {status === 'deactivated' && (
            <Badge
              size="sm"
              variant="error"
              title={appLabels.comptesAdminDesactive}
            />
          )}
          {status === 'deleted' && (
            <Badge
              size="sm"
              variant="error"
              title={appLabels.comptesAdminSupprime}
            />
          )}
        </div>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 mb-0 text-sm">
          <dt className="text-grey-7">{appLabels.comptesAdminEmailProfil}</dt>
          <dd className="m-0">{account.email}</dd>
          {hasDistinctAuthEmail && (
            <>
              <dt className="text-grey-7">
                {appLabels.comptesAdminEmailConnexion}
              </dt>
              <dd className="m-0">{account.authEmail}</dd>
            </>
          )}
        </dl>
        <p className="mb-0 text-sm text-grey-7">
          {appLabels.comptesAdminCreeLe(
            getTextFormattedDate({ date: account.createdAt, shortMonth: true })
          )}
        </p>
      </div>

      <AccountActions
        account={account}
        status={status}
        isCurrentUser={isCurrentUser}
      />

      <div className="flex flex-col gap-3">
        <h4 className="mb-0 text-base">
          {appLabels.comptesAdminCollectivites}
        </h4>
        <CollectivitesList account={account} isEditable={status === 'active'} />
      </div>

      {account.pendingInvitations.length > 0 && (
        <div className="flex flex-col gap-3">
          <h4 className="mb-0 text-base">{appLabels.invitationsEnAttente}</h4>
          <PendingInvitationsList invitations={account.pendingInvitations} />
        </div>
      )}
    </section>
  );
};
