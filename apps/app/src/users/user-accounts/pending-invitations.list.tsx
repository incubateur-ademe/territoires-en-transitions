import BadgeAcces from '../../../app/(authed)/collectivite/[collectiviteId]/(commun)/users/_components/badge-acces';
import { makeCollectiviteUsersUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { getTextFormattedDate } from '@/app/utils/formatUtils';
import { Button } from '@tet/ui';
import { PendingInvitation } from './data/use-get-user-accounts';

export const PendingInvitationsList = ({
  invitations,
}: {
  invitations: PendingInvitation[];
}) => (
  <ul className="flex flex-col gap-2 mb-0 p-0 list-none">
    {invitations.map((invitation) => (
      <li
        key={invitation.id}
        className="flex flex-wrap items-center gap-4 p-0"
        data-test="users.admin.invitation"
      >
        <Button
          variant="underlined"
          size="sm"
          href={makeCollectiviteUsersUrl({
            collectiviteId: invitation.collectiviteId,
          })}
        >
          {invitation.collectiviteNom}
        </Button>
        <BadgeAcces acces={invitation.role} size="sm" />
        <span className="text-sm text-grey-7">
          {appLabels.comptesAdminInvitationDu(
            getTextFormattedDate({
              date: invitation.createdAt,
              shortMonth: true,
            })
          )}
        </span>
      </li>
    ))}
  </ul>
);
