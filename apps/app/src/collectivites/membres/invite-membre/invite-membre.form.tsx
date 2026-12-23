import { appLabels } from '@/app/labels/catalog';
import { listUserCollectiviteRoles } from '@/app/users/authorizations/list-user-collectivite-roles';
import { zodResolver } from '@hookform/resolvers/zod';
import { collectiviteRoleSchema } from '@tet/domain/users';
import { Field, Input, ModalFooterOKCancel, Select } from '@tet/ui';
import { Controller, SubmitHandler, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useTagsToReplace } from '../../tags/personnes/data/use-rattachements';
import { TagsToReplace } from '../../tags/personnes/rattachements.list';

// validation du formulaire
const validationSchema = z.object({
  email: z.email({
    error: 'Un email valide est requis',
  }),
  niveau: collectiviteRoleSchema,
  tagIds: z.number().array().optional(),
});
type FormData = z.infer<typeof validationSchema>;

export type Props = {
  /** Fonction appelée à l'envoi du formulaire */
  onSubmit: SubmitHandler<FormData & { rattachementKeys?: string[] }>;
  /** Fonction appelée à l'annulation du formulaire */
  onCancel: () => void;
  /** Valeurs par défaut des tags */
  defaultTagIds?: number[];
};

/**
 * Affiche le panneau de création d'une invitation à rejoindre une collectivité
 */
export const InviteMembreForm = (props: Props) => {
  const { onSubmit, onCancel, defaultTagIds } = props;
  const {
    control,
    formState: { isValid, isLoading, isSubmitting },
    handleSubmit,
    register,
  } = useForm<FormData>({
    mode: 'onChange',
    defaultValues: { tagIds: defaultTagIds },
    resolver: zodResolver(validationSchema),
  });

  const tagIds = useWatch({ control, name: 'tagIds' }) ?? [];
  const selection = useTagsToReplace(tagIds);
  const canSubmit = !tagIds.length || !!selection.keys;

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={handleSubmit(
        (values, event) =>
          canSubmit &&
          onSubmit({ ...values, rattachementKeys: selection.keys }, event)
      )}
      data-test="SendInvite"
    >
      <div className="grid gap-6 lg:grid-cols-9">
        <Field
          title={appLabels.champAdresseEmailInvitation}
          htmlFor="email"
          className="lg:col-span-5"
        >
          <Input id="email" type="text" {...register('email')} />
        </Field>
        <Field
          title={appLabels.champNiveauAccesCollectivite}
          className="lg:col-span-4"
        >
          <Controller
            name="niveau"
            control={control}
            render={({ field: { value, onChange } }) => (
              <Select
                dataTest="niveau"
                options={listUserCollectiviteRoles}
                values={value}
                onChange={onChange}
              />
            )}
          />
        </Field>
      </div>

      <Field
        title={appLabels.champAssocierTagsPilotes}
        state="info"
        message={appLabels.champAssocierTagsPilotesInfo}
      >
        <Controller
          name="tagIds"
          control={control}
          render={({ field: { onChange } }) => (
            <TagsToReplace
              dataTest="personnes.invitation-tags"
              selection={selection}
              onChange={onChange}
            />
          )}
        />
      </Field>

      <ModalFooterOKCancel
        btnOKProps={{
          'data-test': 'ok',
          type: 'submit',
          disabled: !isValid || isLoading || isSubmitting || !canSubmit,
        }}
        btnCancelProps={{ onClick: onCancel }}
      />
    </form>
  );
};
