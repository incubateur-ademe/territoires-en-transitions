import { appLabels } from '@/app/labels/catalog';
import { FicheWithRelations } from '@tet/domain/plans';
import { TableCellRichTextEditor } from '@tet/ui';
import { useCanEditSousAction } from '../../data/use-can-edit-sous-action';
import { useUpdateSousAction } from '../../data/use-update-sous-action';

type Props = {
  sousAction: FicheWithRelations;
};

export const SousActionDescriptionCell = ({ sousAction }: Props) => {
  const canUpdate = useCanEditSousAction(sousAction);
  const { mutate: updateSousAction } = useUpdateSousAction();

  return (
    <TableCellRichTextEditor
      className="align-top text-primary-9"
      canEdit={canUpdate}
      placeholder={appLabels.descriptionWritePlaceholder}
      richTextEditorProps={{
        placeholder: appLabels.descriptionWritePlaceholder,
      }}
      initialValue={sousAction.description ?? undefined}
      onValueChange={(value) => {
        if (value === (sousAction.description ?? undefined)) {
          return;
        }
        updateSousAction({
          ficheId: sousAction.id,
          ficheFields: { description: value ?? null },
        });
      }}
    />
  );
};
