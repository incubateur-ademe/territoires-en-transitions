import { RiUserFollowLine } from '@remixicon/react';
import { useCreateTag } from '@/app/collectivites/tags/use-create-tag';
import { useDeleteTag } from '@/app/collectivites/tags/use-delete-tag';
import { useUpdateTag } from '@/app/collectivites/tags/use-update-tag';
import { appLabels } from '@/app/labels/catalog';
import { SHARE_ICON } from '@/app/plans/fiches/share-fiche/fiche-share-info';
import { useQueryClient } from '@tanstack/react-query';
import { RouterOutput, useTRPC } from '@tet/api';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { PersonneTagOrUser, TagEnum } from '@tet/domain/collectivites';
import { Option, OptionValue, SelectFilter, SelectFilterProps } from '@tet/ui';
import { useCallback } from 'react';
import { getPersonneStringId } from './personnes.utils';
import { usePersonneListe } from './use-list-personnes';

type Tag = RouterOutput['collectivites']['personnes']['list'][number];

type Props = Omit<
  SelectFilterProps,
  'values' | 'onChange' | 'options' | 'placeholder'
> & {
  /** Texte, ou fonction qui l'adapte selon que l'utilisateur peut créer une personne */
  placeholder?: string | ((isEditionEnabled: boolean) => string);
  values?: string[];
  /**
   * Si spécifié, on récupère les tags de toutes ces collectivités et pas uniquement de la collectivité courante
   */
  collectiviteIds?: number[];
  onChange: ({
    personnes,
    selectedPersonne,
  }: {
    personnes: PersonneTagOrUser[];
    selectedPersonne: PersonneTagOrUser;
  }) => void;
  disabledOptionsIds?: string[];
  disableEdition?: boolean;
  isSearcheable?: boolean;
};

/** Sélecteur de personnes de la collectivité */
const PersonneTagDropdown = ({
  collectiviteIds,
  disabledOptionsIds,
  disableEdition = false,
  isSearcheable = true,
  onChange,
  values,
  dataTest,
  placeholder,
  ...props
}: Props) => {
  const { collectiviteId, hasCollectivitePermission } =
    useCurrentCollectivite();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const isEditionEnabled =
    !disableEdition && hasCollectivitePermission('collectivites.tags.mutate');

  const {
    data: personneListe,
    isLoading,
    refetch,
  } = usePersonneListe(collectiviteIds);

  const getOptionIcon = (personne: Tag) => {
    if (personne.tagId && personne.collectiviteId !== collectiviteId) {
      return { icon: SHARE_ICON, iconClassname: 'text-success-1' };
    }
    if (personne.userId) {
      return { icon: <RiUserFollowLine />, iconClassname: 'text-success-1' };
    }
    return { icon: undefined, iconClassname: undefined };
  };

  const options: Option[] = personneListe
    ? (personneListe as Tag[]).map((personne) => ({
        value: getPersonneStringId(personne),
        label: personne.nom,
        disabled: disabledOptionsIds?.includes(getPersonneStringId(personne)),
        icon: getOptionIcon(personne).icon,
        iconClassname: getOptionIcon(personne).iconClassname,
      }))
    : [];

  const getSelectedPersonnes = useCallback(
    (values?: OptionValue[]) =>
      (personneListe as Tag[])?.filter((p) =>
        values?.some((v) => v === getPersonneStringId(p))
      ) ?? [],
    [personneListe]
  );

  const { mutate: updateTag } = useUpdateTag({
    tagType: TagEnum.Personne,
    onSuccess: () => {
      refetch();
    },
  });

  const { mutate: deleteTag } = useDeleteTag({
    tagType: TagEnum.Personne,
    onSuccess: () => {
      refetch();
    },
  });

  const { mutateAsync: createTag } = useCreateTag({
    tagType: TagEnum.Personne,
    onSuccess: () => {
      refetch();

      queryClient.invalidateQueries({
        queryKey: trpc.collectivites.tags.personnes.list.queryKey({
          collectiviteId,
        }),
      });
    },
  });

  // On s'appuie sur la résolution de la promesse de `mutateAsync` plutôt que
  // sur le callback `onSuccess` de `mutate(args, { onSuccess })` : ce dernier
  // n'est pas appelé si le composant est démonté avant la fin de la mutation
  // (ex. accordéon de filtres replié pendant la création).
  // En cas d'échec, on ne sélectionne rien : le toast d'erreur est affiché par
  // le subscriber global des mutations, et `SelectBase` n'attend pas la
  // promesse, d'où le `catch` pour éviter un rejet non intercepté.
  const handleTagCreate = useCallback(
    async (inputValue: string) => {
      let createdTag: Awaited<ReturnType<typeof createTag>>;
      try {
        createdTag = await createTag({ nom: inputValue });
      } catch {
        return;
      }
      const tag: PersonneTagOrUser = {
        collectiviteId,
        nom: createdTag.nom,
        tagId: createdTag.id ?? null,
        userId: null,
      };

      onChange({
        personnes: [tag, ...getSelectedPersonnes(values)],
        selectedPersonne: tag,
      });
    },
    [collectiviteId, createTag, getSelectedPersonnes, onChange, values]
  );

  return (
    <SelectFilter
      {...props}
      dataTest={dataTest ?? 'personnes'}
      values={values}
      isSearcheable={isSearcheable}
      isLoading={isLoading || props.isLoading}
      options={options}
      placeholder={
        typeof placeholder === 'function'
          ? placeholder(isEditionEnabled)
          : placeholder ??
            appLabels.personnePiloteSelectOrCreatePlaceholder(isEditionEnabled)
      }
      onChange={({ values, selectedValue }) =>
        onChange({
          personnes: getSelectedPersonnes(values),
          selectedPersonne: getSelectedPersonnes([selectedValue])[0],
        })
      }
      createProps={
        isEditionEnabled
          ? {
              userCreatedOptions:
                (personneListe as Tag[])
                  ?.filter(
                    (p) => p.tagId && p.collectiviteId === collectiviteId
                  )
                  .map((p) => p.tagId.toString()) ?? [],
              onUpdate: (tagId, tagName) => {
                updateTag({
                  id: parseInt(tagId as string),
                  nom: tagName,
                });
              },
              onDelete: (tagId) => {
                onChange({
                  personnes: getSelectedPersonnes(
                    values?.filter((v) => v !== tagId)
                  ),
                  selectedPersonne: getSelectedPersonnes(
                    values?.filter((v) => v === tagId)
                  )[0],
                });
                deleteTag(parseInt(tagId as string));
              },
              onCreate: handleTagCreate,
              updateModal: {
                title: 'Éditer le tag',
                fieldTitle: 'Nom de la personne',
              },
              deleteModal: {
                title: 'Supprimer le tag',
                message:
                  'En confirmant la suppression, cela supprimera également l’association de cette personne aux actions, indicateurs et mesures des référentiels.',
              },
            }
          : undefined
      }
    />
  );
};

export default PersonneTagDropdown;
