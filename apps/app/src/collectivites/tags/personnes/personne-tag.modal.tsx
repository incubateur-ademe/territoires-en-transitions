import { appLabels } from '@/app/labels/catalog';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCollectiviteId } from '@tet/api/collectivites';
import { TagEnum } from '@tet/domain/collectivites';
import {
  Alert,
  Field,
  filterOptions,
  getFlatOptions,
  Input,
  Modal,
  ModalFooterOKCancel,
} from '@tet/ui';
import { OpenState } from '@tet/ui/utils/types';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { toPersonneOptions } from '../personnes.utils';
import { useCreateTag } from '../use-create-tag';
import { usePersonneListe } from '../use-list-personnes';
import { useUpdateTag } from '../use-update-tag';
import {
  useMutateRattachements,
  useTagPreview,
  useRefreshPersonnes,
} from './data/use-rattachements';
import { PersonnesLoadError, RattachementsPreview } from './rattachements.list';

type Tag = { id: number; nom: string };

const schema = z.object({ nom: z.string().trim().min(1) });

export function EditPersonneTagModal({
  tag,
  openState,
  onSaved,
}: {
  tag?: Tag;
  openState: OpenState;
  onSaved?: (id: number) => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    formState: { isValid, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    defaultValues: { nom: tag?.nom ?? '' },
    mode: 'onChange',
    resolver: zodResolver(schema),
  });
  const nom = useWatch({ control, name: 'nom' }).trim();
  const id = useId();
  const collectiviteId = useCollectiviteId();
  const {
    data: personnes = [],
    isSuccess,
    isError,
    refetch,
  } = usePersonneListe();
  const options = toPersonneOptions(
    personnes.filter((p) => !tag || p.tagId !== tag.id),
    collectiviteId
  );
  const exact = options.find(
    (option) => option.label.trim().toLowerCase() === nom.toLowerCase()
  );
  const suggestions = nom
    ? getFlatOptions(filterOptions(options, nom)).slice(0, 5)
    : [];
  if (exact && !suggestions.some((option) => option.value === exact.value)) {
    suggestions.unshift(exact);
  }
  const create = useCreateTag({ tagType: TagEnum.Personne });
  const update = useUpdateTag({ tagType: TagEnum.Personne });
  const refresh = useRefreshPersonnes();
  const submit = handleSubmit(async (values) => {
    if (exact || !isSuccess) return;
    const result = await (tag
      ? update.mutateAsync({ id: tag.id, nom: values.nom })
      : create.mutateAsync(values)
    ).catch(() => null);
    if (!result) return;
    await refresh();
    onSaved?.(result.id);
    openState.setIsOpen(false);
  });

  return (
    <Modal
      openState={openState}
      disableDismiss={isSubmitting}
      noCloseButton={isSubmitting}
      title={
        tag
          ? appLabels.personnesPilotesRenommer
          : appLabels.personnesPilotesCreer
      }
      render={({ close }) => (
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            // Le portail reste dans l'arbre React du formulaire qui contient le sélecteur.
            event.stopPropagation();
            return submit(event);
          }}
        >
          <Field title={appLabels.personnesPilotesNom} htmlFor={id}>
            <Input
              {...register('nom')}
              type="text"
              id={id}
              autoFocus
              data-test="personnes.nom"
            />
          </Field>
          {isError && <PersonnesLoadError retry={refetch} />}
          {suggestions.length > 0 && (
            <Alert
              state="warning"
              title={appLabels.personnesPilotesSuggestions}
              description={
                <ul className="text-sm mb-0">
                  {suggestions.map((option) => (
                    <li key={option.value}>
                      {appLabels.personnesPilotesSuggestion(
                        option.label,
                        option.icon === 'user-follow-line'
                      )}
                    </li>
                  ))}
                </ul>
              }
            />
          )}
          <ModalFooterOKCancel
            btnCancelProps={{ onClick: close, disabled: isSubmitting }}
            btnOKProps={{
              'data-test': 'personnes.enregistrer',
              type: 'submit',
              children: appLabels.enregistrer,
              disabled:
                !isValid ||
                !isSuccess ||
                !!exact ||
                nom === tag?.nom ||
                isSubmitting,
              loading: isSubmitting,
            }}
          />
        </form>
      )}
    />
  );
}

export function DeletePersonneTagModal({
  tag,
  openState,
  onDeleted,
}: {
  tag: Tag;
  openState: OpenState;
  onDeleted: () => void;
}) {
  const collectiviteId = useCollectiviteId();
  const source = { tagIds: [tag.id] };
  const { query, keys, onReview } = useTagPreview(source.tagIds);
  const mutation = useMutateRattachements();

  return (
    <Modal
      openState={openState}
      disableDismiss={mutation.isPending}
      noCloseButton={mutation.isPending}
      title={appLabels.personnesPilotesSupprimer}
      subTitle={tag.nom}
      size="md"
      render={() => (
        <>
          <Alert
            state="warning"
            description={appLabels.personnesPilotesSuppression}
          />
          <RattachementsPreview query={query} onReview={onReview} />
        </>
      )}
      renderFooter={({ close }) => (
        <ModalFooterOKCancel
          btnCancelProps={{ onClick: close, disabled: mutation.isPending }}
          btnOKProps={{
            'data-test': 'personnes.confirmer-suppression',
            variant: 'danger',
            children: appLabels.supprimer,
            disabled: !keys || mutation.isPending,
            loading: mutation.isPending,
            onClick: async () => {
              if (!keys) return;
              // Le rafraîchissement des options peut démonter la modale avant le callback de mutate.
              try {
                await mutation.mutateAsync({
                  operation: 'delete',
                  collectiviteId,
                  source,
                  keys,
                });
              } catch {
                return;
              }
              onDeleted();
              close();
            },
          }}
        />
      )}
    />
  );
}
