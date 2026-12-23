import { ListInvitationsTable } from '@/app/collectivites/membres/list-invitations/list-invitations.table';
import { ListmembresTable } from '@/app/collectivites/membres/list-membres/list-membres.table';
import { PersonnesPilotesView } from '@/app/collectivites/tags/personnes/personnes-pilotes.view';

export default function MembresPage() {
  return (
    <div className="flex flex-col gap-8">
      <PersonnesPilotesView />
      <ListInvitationsTable />
      <ListmembresTable />
    </div>
  );
}
