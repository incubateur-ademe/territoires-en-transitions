import { appLabels } from '@/app/labels/catalog';
import { listUserCollectiviteRoles } from '@/app/users/authorizations/list-user-collectivite-roles';
import { zodResolver } from '@hookform/resolvers/zod';
import { collectiviteRoleSchema } from '@tet/domain/users';
import { Button, Field, Modal, ModalFooterOKCancel, Select } from '@tet/ui';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { CollectivitePicker } from './collectivite.picker';
import { useAttachToCollectivite } from './data/use-mutate-user-account';

const schema = z.object({
  collectivite: z.object({
    id: z.number(),
    nom: z.string(),
    isActivated: z.boolean(),
  }),
  role: collectiviteRoleSchema,
});
type FormData = z.infer<typeof schema>;

const AttachCollectiviteForm = ({
  onSubmit,
  onCancel,
  isPending,
}: {
  isPending: boolean;
  onSubmit: (data: FormData) => void;
  onCancel: () => void;
}) => {
  const {
    control,
    formState: { isValid },
    handleSubmit,
  } = useForm<FormData>({ mode: 'onChange', resolver: zodResolver(schema) });

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit(onSubmit)}>
      <Field title={appLabels.comptesAdminCollectivite}>
        <Controller
          name="collectivite"
          control={control}
          render={({ field }) => (
            <CollectivitePicker
              dataTest="users.admin.rattacher.collectivite"
              value={field.value ?? null}
              onChange={field.onChange}
            />
          )}
        />
      </Field>
      <Field title={appLabels.champNiveauAccesCollectivite}>
        <Controller
          name="role"
          control={control}
          render={({ field }) => (
            <Select
              dataTest="users.admin.rattacher.role"
              options={listUserCollectiviteRoles}
              values={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </Field>
      <ModalFooterOKCancel
        btnOKProps={{
          type: 'submit',
          disabled: !isValid || isPending,
          dataTest: 'users.admin.rattacher.valider',
        }}
        btnCancelProps={{ onClick: onCancel }}
      />
    </form>
  );
};

/**
 * Rattache un email à une collectivité, comme une invitation depuis la gestion
 * des membres : un compte existant est rattaché tout de suite, sinon une
 * invitation part.
 */
export const AttachCollectiviteModal = ({
  email,
  label,
  successMessage,
  dataTest,
}: {
  /** Pour un compte, l'email du profil : c'est sur lui que l'invitation reconnaît le compte. */
  email: string;
  label: string;
  successMessage: string;
  dataTest: string;
}) => {
  const { mutate: attach, isPending } = useAttachToCollectivite(successMessage);

  return (
    <Modal
      title={label}
      subTitle={email}
      size="md"
      render={({ close }) => (
        <AttachCollectiviteForm
          onCancel={close}
          isPending={isPending}
          onSubmit={({ collectivite, role }) => {
            attach(
              {
                collectiviteId: collectivite.id,
                email: email.toLowerCase(),
                role,
              },
              { onSuccess: close }
            );
          }}
        />
      )}
    >
      <Button size="sm" variant="outlined" icon="add-line" dataTest={dataTest}>
        {label}
      </Button>
    </Modal>
  );
};
