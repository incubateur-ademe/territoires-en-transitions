'use client';

import { useListMembres } from '@/app/collectivites/membres/list-membres/use-list-membres';
import { appLabels } from '@/app/labels/catalog';
import {
  useCollectiviteId,
  useCurrentCollectivite,
} from '@tet/api/collectivites';
import {
  Alert,
  Button,
  Field,
  getFlatOptions,
  Modal,
  ModalFooterOKCancel,
  OptionSection,
  OptionValue,
  Select,
  SelectMultiple,
} from '@tet/ui';
import { useState } from 'react';
import { useListPersonneTags } from '../use-list-personne-tags';
import {
  Mutation,
  Source,
  useAnciensMembres,
  useMutateRattachements,
  useRattachements,
} from './data/use-rattachements';
import {
  DeletePersonneTagModal,
  EditPersonneTagModal,
} from './personne-tag.modal';
import {
  PersonnesLoadError,
  RattachementsList,
  RattachementsPreview,
} from './rattachements.list';

export function PersonnesPilotesView() {
  const { hasCollectivitePermission } = useCurrentCollectivite();
  return hasCollectivitePermission('collectivites.tags.manage_personnes') ? (
    <ManagePersonnes />
  ) : null;
}

function ManagePersonnes() {
  const tags = useListPersonneTags();
  const membres = useListMembres();
  const anciens = useAnciensMembres();
  const [selection, setValues] = useState<OptionValue[]>([]);
  const available = new Set<OptionValue>([
    ...(tags.data ?? []).map((tag) => tag.tagId),
    ...(membres.data ?? []).map((membre) => membre.userId),
    ...(anciens.data ?? []).map((membre) => membre.userId),
  ]);
  const values = selection.filter((value) => available.has(value));
  const [modal, setModal] = useState<
    | { action: 'create' }
    | { action: 'update' | 'delete'; tag: { id: number; nom: string } }
  >();
  const openState = {
    isOpen: !!modal,
    setIsOpen: (open: boolean) => {
      if (!open) setModal(undefined);
    },
  };
  const source: Source =
    typeof values[0] === 'string'
      ? { userId: values[0] }
      : { tagIds: values.map(Number) };
  const selected = new Set(values);
  const reserved = new Set(
    tags.data?.filter((tag) => tag.invitationId).map((tag) => tag.tagId)
  );
  const selectedTags = (tags.data ?? []).filter((tag) =>
    selected.has(tag.tagId)
  );
  const pending = selectedTags.some((tag) => reserved.has(tag.tagId));
  const singleTag =
    selectedTags.length === 1
      ? { id: selectedTags[0].tagId, nom: selectedTags[0].tagNom }
      : undefined;

  const options = [
    {
      title: appLabels.personnesPilotesTags,
      options: (tags.data ?? [])
        .map((t) => ({
          value: t.tagId,
          label: t.tagNom,
          disabled: 'userId' in source,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    },
    {
      title: appLabels.personnesPilotesComptes,
      options: (membres.data ?? []).map((m) => ({
        value: m.userId,
        label: `${m.prenom} ${m.nom} (${m.email})`,
        icon: 'user-follow-line' as const,
        iconClassname: 'text-success-1',
        disabled: values.length > 0 && !selected.has(m.userId),
      })),
    },
  ];
  const targets = options.map((group) => ({
    ...group,
    options: group.options
      .filter(
        (o) =>
          !selected.has(o.value) &&
          (typeof o.value !== 'number' || !reserved.has(o.value))
      )
      .map((o) => ({ ...o, disabled: false })),
  }));
  const sources = [
    ...options,
    {
      title: appLabels.personnesPilotesAnciensMembres,
      options: (anciens.data ?? []).map((m) => ({
        value: m.userId,
        label: m.nom,
        disabled: values.length > 0 && !selected.has(m.userId),
      })),
    },
  ];
  const sourceLabel = getFlatOptions(sources)
    .filter((o) => selected.has(o.value))
    .map((o) => o.label)
    .join(', ');

  return (
    <section>
      <h2 className="text-lg font-bold text-primary-10 mb-3">
        {appLabels.personnesPilotesGestion}
      </h2>
      <div className="flex flex-col gap-5 p-4 lg:p-8 bg-white border border-grey-3 rounded-xl">
        <p className="text-sm mb-0">{appLabels.personnesPilotesAide}</p>
        <div className="flex flex-wrap gap-3 items-end">
          <Field
            title={appLabels.personnesPilotesSource}
            hint={appLabels.personnesPilotesSourceAide}
            className="min-w-0"
          >
            <SelectMultiple
              dataTest="personnes.source"
              isSearcheable
              options={sources}
              values={values}
              onChange={({ values }) => setValues(values ?? [])}
              isLoading={
                tags.isLoading || membres.isLoading || anciens.isLoading
              }
              ariaLabel={appLabels.personnesPilotesSource}
            />
          </Field>
          <Button
            size="sm"
            variant="outlined"
            icon="add-line"
            data-test="personnes.creer"
            onClick={() => setModal({ action: 'create' })}
          >
            {appLabels.personnesPilotesCreer}
          </Button>
          {singleTag && !pending && (
            <>
              <Button
                size="sm"
                variant="outlined"
                data-test="personnes.renommer"
                onClick={() => setModal({ action: 'update', tag: singleTag })}
              >
                {appLabels.personnesPilotesRenommer}
              </Button>
              <Button
                size="sm"
                variant="grey"
                icon="delete-bin-6-line"
                data-test="personnes.supprimer"
                onClick={() => setModal({ action: 'delete', tag: singleTag })}
              >
                {appLabels.personnesPilotesSupprimer}
              </Button>
            </>
          )}
        </div>
        {(tags.isError || membres.isError || anciens.isError) && (
          <PersonnesLoadError
            retry={() => {
              if (tags.isError) tags.refetch();
              if (membres.isError) membres.refetch();
              if (anciens.isError) anciens.refetch();
            }}
          />
        )}
        {pending && (
          <Alert description={appLabels.personnesPilotesInvitation} />
        )}
        {values.length > 0 && (
          <ManageRattachements
            key={values.join(',')}
            source={source}
            sourceLabel={sourceLabel}
            targets={targets}
            pending={pending}
            onMerged={() => setValues([])}
          />
        )}
        {(modal?.action === 'create' || modal?.action === 'update') && (
          <EditPersonneTagModal
            openState={openState}
            tag={modal.action === 'update' ? modal.tag : undefined}
            onSaved={(id) => setValues([id])}
          />
        )}
        {modal?.action === 'delete' && (
          <DeletePersonneTagModal
            tag={modal.tag}
            openState={openState}
            onDeleted={() => setValues([])}
          />
        )}
      </div>
    </section>
  );
}

function ManageRattachements({
  source,
  sourceLabel,
  targets,
  pending,
  onMerged,
}: {
  source: Source;
  sourceLabel: string;
  targets: OptionSection[];
  pending: boolean;
  onMerged: () => void;
}) {
  const collectiviteId = useCollectiviteId();
  const query = useRattachements(source);
  const mutation = useMutateRattachements();
  const [keys, setKeys] = useState<string[]>([]);
  const [value, setValue] = useState<OptionValue>();
  const [confirmation, setConfirmation] = useState<Mutation>();
  const targetOption = getFlatOptions(targets).find((o) => o.value === value);
  const target =
    typeof value === 'number'
      ? { tagId: value }
      : value
      ? { userId: value }
      : null;
  const items = query.data ?? [];
  const selectedKeys = new Set(keys);
  const selected = items.filter((item) => selectedKeys.has(item.key));
  const disabled =
    !targetOption || !query.isSuccess || query.isFetching || mutation.isPending;
  const mergeLabel =
    typeof value === 'string'
      ? appLabels.associerCompteTag
      : appLabels.personnesPilotesFusionner;
  const isMerge = confirmation?.operation === 'merge';
  const confirmedKeys = new Set(confirmation?.keys);
  const preview = items.filter((item) => confirmedKeys.has(item.key));
  const previewChanged =
    preview.length !== confirmedKeys.size ||
    (isMerge && preview.length !== items.length);

  return (
    <>
      <RattachementsPreview
        query={query}
        selection={pending ? undefined : { keys, onChange: setKeys }}
      />
      {!pending &&
        query.isSuccess &&
        (items.length > 0 || 'tagIds' in source) && (
          <div className="flex flex-wrap items-end gap-3">
            <Field title={appLabels.personnesPilotesCible} className="min-w-0">
              <Select
                dataTest="personnes.cible"
                isSearcheable
                ariaLabel={appLabels.personnesPilotesCible}
                options={targets}
                values={value}
                onChange={setValue}
              />
            </Field>
            {items.length > 0 && (
              <Button
                size="sm"
                data-test="personnes.reattribuer"
                disabled={disabled || !selected.length}
                onClick={() =>
                  target &&
                  setConfirmation({
                    collectiviteId,
                    source,
                    target,
                    operation: 'transfer',
                    keys: selected.map((item) => item.key),
                  })
                }
              >
                {appLabels.personnesPilotesReattribuer}
              </Button>
            )}
            {'tagIds' in source && (
              <Button
                size="sm"
                variant="outlined"
                data-test="personnes.fusionner"
                disabled={
                  disabled ||
                  (selected.length > 0 && selected.length < items.length)
                }
                onClick={() =>
                  target &&
                  setConfirmation({
                    collectiviteId,
                    source,
                    target,
                    operation: 'merge',
                    keys: items.map((item) => item.key),
                  })
                }
              >
                {mergeLabel}
              </Button>
            )}
          </div>
        )}
      {confirmation && targetOption && (
        <Modal
          size="md"
          disableDismiss={mutation.isPending}
          noCloseButton={mutation.isPending}
          openState={{
            isOpen: true,
            setIsOpen: () => setConfirmation(undefined),
          }}
          title={isMerge ? mergeLabel : appLabels.personnesPilotesReattribuer}
          subTitle={appLabels.personnesPilotesConfirmation(
            sourceLabel,
            targetOption.label
          )}
          render={() => (
            <>
              <Alert
                state={isMerge ? 'warning' : 'info'}
                description={
                  isMerge
                    ? typeof value === 'string'
                      ? appLabels.associerCompteTagDescription
                      : appLabels.personnesPilotesFusion
                    : appLabels.personnesPilotesTransfert
                }
              />
              {previewChanged ? (
                <Alert
                  state="error"
                  description={appLabels.personnesPilotesApercuModifie}
                />
              ) : (
                <RattachementsList items={preview} />
              )}
            </>
          )}
          renderFooter={({ close }) => (
            <ModalFooterOKCancel
              btnCancelProps={{
                onClick: close,
                disabled: mutation.isPending,
                'data-test': 'personnes.annuler',
              }}
              btnOKProps={{
                'data-test': 'personnes.confirmer',
                children: appLabels.confirmer,
                disabled: disabled || previewChanged,
                loading: mutation.isPending,
                onClick: () =>
                  mutation.mutate(confirmation, {
                    onSuccess: () => {
                      close();
                      if (isMerge) onMerged();
                      else {
                        setKeys([]);
                        setValue(undefined);
                      }
                    },
                    onError: close,
                  }),
              }}
            />
          )}
        />
      )}
    </>
  );
}
