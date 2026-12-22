import { RiFileCopyLine } from '@remixicon/react';
import { Alert, Icon, useCopyToClipboard } from '@tet/ui';
import { appLabels } from '@/app/labels/catalog';
import { CollectiviteInfo } from './useRejoindreUneCollectivite';

type Props = {
  collectivite: CollectiviteInfo | null;
};

export const CollectiviteSelectionnee = ({ collectivite }: Props) => {
  const { copy } = useCopyToClipboard();

  if (!collectivite) return;

  const { contacts } = collectivite;

  return (
    <div className="mt-6">
      <Alert
        state="info"
        title="Contactez l'une des personnes admin par mail pour recevoir un lien d'invitation"
        className="mb-4"
      />
      {!!contacts?.length && (
        <table className="w-full my-4">
          <thead>
            <tr className="uppercase text-grey-9 text-sm leading-[3rem] border-b border-primary-3">
              <td>{appLabels.contact}</td>
              <td>{appLabels.email}</td>
              <td>&nbsp;</td>
            </tr>
          </thead>
          <tbody>
            {contacts?.map((contact) => (
              <tr
                key={contact.email}
                className="even:bg-primary-1 text-md leading-[3rem] border-b border-primary-3"
              >
                <td>{`${contact?.prenom} ${contact?.nom}`}</td>
                <td>{contact.email}</td>
                <td>
                  <Icon
                    className="hover:text-primary cursor-pointer"
                    title="Copier dans le presse-papier"
                    icon={<RiFileCopyLine />}
                    onClick={() => copy(contact.email)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};
