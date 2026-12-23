import { Membre } from '@/app/collectivites/membres/list-membres/use-list-membres';
import { appLabels } from '@/app/labels/catalog';
import { Alert, Field, Modal, ModalFooterOKCancel } from '@tet/ui';
import { OpenState } from '@tet/ui/utils/types';
import { useState } from 'react';
import {
  useMutateRattachements,
  useTagsToReplace,
} from '../../tags/personnes/data/use-rattachements';
import { TagsToReplace } from '../../tags/personnes/rattachements.list';

type Props = {
  openState: OpenState;
  collectiviteId: number;
  user: Membre;
};

const LinkMembreToPersonneTagModal = ({
  openState,
  collectiviteId,
  user,
}: Props) => {
  const [tagIds, setTagIds] = useState<number[]>([]);
  const selection = useTagsToReplace(tagIds);
  const mutation = useMutateRattachements();

  return (
    <Modal
      openState={openState}
      size="md"
      title={appLabels.associerCompteTag}
      subTitle={`${user.prenom} ${user.nom} ${user.email}`}
      render={() => (
        <>
          <Alert
            state="warning"
            description={appLabels.associerCompteTagDescription}
          />
          <Field title={appLabels.associerCompteTagChamp}>
            <TagsToReplace
              dataTest="personnes.associer-tags"
              selection={selection}
              onChange={setTagIds}
            />
          </Field>
        </>
      )}
      renderFooter={({ close }) => (
        <ModalFooterOKCancel
          btnCancelProps={{ onClick: close }}
          btnOKProps={{
            'data-test': 'personnes.confirmer-association',
            children: appLabels.associerCompteTag,
            loading: mutation.isPending,
            disabled: !selection.keys || mutation.isPending,
            onClick: () => {
              if (selection.keys)
                mutation.mutate(
                  {
                    collectiviteId,
                    source: { tagIds },
                    target: { userId: user.userId },
                    operation: 'merge',
                    keys: selection.keys,
                  },
                  { onSuccess: close }
                );
            },
          }}
        />
      )}
    />
  );
};

export default LinkMembreToPersonneTagModal;
