import { LibreTagDropdown } from '@/app/collectivites/tags/libre-tag.dropdown';
import { appLabels } from '@/app/labels/catalog';
import {
  keepSousThematiquesOfThematiques,
  useGetThematiqueAndSousThematiqueOptions,
} from '@/app/shared/thematiques/use-get-thematique-and-sous-thematique-options';
import { DetailedAction } from '@/app/ui/detailed-action/detailed-action.layout';
import EffetsAttendusDropdown from '@/app/ui/dropdownLists/ficheAction/EffetsAttendusDropdown/EffetsAttendusDropdown';
import { ficheSchema } from '@tet/domain/plans';
import {
  FieldMessage,
  RichTextEditor,
  SelectMultiple,
  Tooltip,
  VisibleWhen,
} from '@tet/ui';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useFicheContext } from '../../../context/fiche-context';
import { InlineEditableItem } from '../editable-item';
import { Secteurs } from '../secteurs';
import { DescriptionFormValues } from './description-schema';
import { getFieldLabel } from './labels';

export const Description = () => {
  const { fiche, isReadonly, update } = useFicheContext();
  const { control, watch, getValues, setValue } =
    useForm<DescriptionFormValues>({
      defaultValues: {
        description: fiche.description,
        objectifs: fiche.objectifs,
        effetsAttendus: fiche.effetsAttendus,
        thematiques: fiche.thematiques,
        sousThematiques: fiche.sousThematiques,
        libreTags: fiche.libreTags,
      },
    });

  const selectedThematiques = watch('thematiques');
  const selectedSousThematiques = watch('sousThematiques');
  const selectedLibreTags = watch('libreTags');
  const {
    thematiqueOptions,
    sousThematiqueOptions,
    thematiqueListe,
    sousThematiqueListe,
  } = useGetThematiqueAndSousThematiqueOptions({
    selectedThematiques: selectedThematiques ?? [],
  });

  useEffect(() => {
    const subscription = watch((_formValues, { name }) => {
      if (name) {
        update({
          ficheId: fiche.id,
          ficheFields: { [name]: getValues(name) },
        });
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, update, fiche.id, getValues]);

  // RichTextEditor behaves strangely when controlled hence
  // only the initial value is used on first mount to keep the
  // component uncontrolled
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialDescription = useMemo(() => fiche.description ?? '', []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialObjectifs = useMemo(() => fiche.objectifs ?? '', []);

  const descriptionErrorId = useId();
  const [descriptionError, setDescriptionError] = useState<string>();

  const validateDescription = (html: string) => {
    const result = ficheSchema.shape.description.safeParse(html);
    setDescriptionError(result.error?.issues[0]?.message);
    return result.success;
  };

  const showSousThematiquesTooltip =
    !selectedThematiques || selectedThematiques.length === 0;

  return (
    <>
      <div className="flex flex-col">
        <DetailedAction.FieldTitle>
          {getFieldLabel('description', fiche.description)}
        </DetailedAction.FieldTitle>
        <VisibleWhen condition={isReadonly && !initialDescription}>
          {appLabels.placeholderARenseigner}
        </VisibleWhen>
        <RichTextEditor
          unstyled
          placeholder={appLabels.descriptionWritePlaceholder}
          ariaLabel={appLabels.description()}
          contentStyle={{
            size: 'sm',
            color: 'primary',
          }}
          initialValue={initialDescription}
          errorMessageId={descriptionError ? descriptionErrorId : undefined}
          onChange={descriptionError ? validateDescription : undefined}
          onBlurTextChanged={(html) => {
            if (validateDescription(html)) {
              setValue('description', html);
            }
          }}
          disabled={isReadonly}
        />
        {descriptionError && (
          <div id={descriptionErrorId} role="alert">
            <FieldMessage
              state="error"
              message={appLabels.ficheDescriptionNonEnregistree(
                descriptionError
              )}
            />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <DetailedAction.FieldTitle size="normal">
          {getFieldLabel('objectifs', fiche.objectifs)}
        </DetailedAction.FieldTitle>
        <VisibleWhen condition={isReadonly && !initialObjectifs}>
          {appLabels.placeholderARenseigner}
        </VisibleWhen>
        <RichTextEditor
          unstyled
          placeholder={appLabels.ficheObjectifWritePlaceholder}
          ariaLabel={appLabels.ficheObjectif({ plural: true })}
          contentStyle={{
            size: 'sm',
            color: 'primary',
          }}
          initialValue={initialObjectifs}
          onBlurTextChanged={(html) => setValue('objectifs', html)}
          disabled={isReadonly}
        />
      </div>
      <div className="grid grid-cols-2 gap-4 mt-4">
        <Controller
          name="effetsAttendus"
          control={control}
          render={({ field }) => (
            <InlineEditableItem
              small
              icon="line-chart-line"
              label={getFieldLabel('effetsAttendus', fiche.effetsAttendus)}
              value={
                fiche.effetsAttendus
                  ? fiche.effetsAttendus.map((effet) => effet.nom).join(', ')
                  : undefined
              }
              isReadonly={isReadonly}
              renderOnEdit={({ openState }) => (
                <div className="w-full max-w-[400px]">
                  <EffetsAttendusDropdown
                    inlineEdit
                    openState={openState}
                    values={field.value ?? undefined}
                    onChange={({ effets }) => {
                      field.onChange(effets);
                    }}
                  />
                </div>
              )}
            />
          )}
        />
        <Controller
          name="libreTags"
          control={control}
          render={({ field }) => (
            <InlineEditableItem
              small
              icon="bookmark-line"
              label={getFieldLabel('libreTags', selectedLibreTags)}
              value={
                selectedLibreTags?.map((tag) => tag.nom).join(', ') ?? undefined
              }
              isReadonly={isReadonly}
              renderOnEdit={({ openState }) => (
                <LibreTagDropdown
                  inlineEdit
                  openState={openState}
                  values={(field.value ?? []).map((tag) => tag.id)}
                  onChange={({ values }) => {
                    field.onChange(values);
                  }}
                />
              )}
            />
          )}
        />
        <Controller
          name="thematiques"
          control={control}
          render={({ field }) => (
            <InlineEditableItem
              small
              icon="folder-line"
              label={getFieldLabel('thematiques', selectedThematiques)}
              value={
                selectedThematiques?.length
                  ? selectedThematiques
                      .map((thematique) => thematique.nom)
                      .join(', ')
                  : appLabels.placeholderARenseigner
              }
              isReadonly={isReadonly}
              renderOnEdit={({ openState }) => (
                <SelectMultiple
                  inlineEdit
                  placeholder={appLabels.thematiquePlaceholderSelection}
                  openState={openState}
                  options={thematiqueOptions}
                  values={field.value?.map((thematique) => thematique.id)}
                  onChange={({ values }) => {
                    const thematiques = thematiqueListe.filter((thematique) =>
                      values?.some((v) => v === thematique.id)
                    );
                    field.onChange(thematiques);
                    const sousThematiques = selectedSousThematiques ?? [];
                    const keptSousThematiques =
                      keepSousThematiquesOfThematiques(
                        sousThematiques,
                        thematiques
                      );
                    if (keptSousThematiques.length !== sousThematiques.length) {
                      setValue('sousThematiques', keptSousThematiques);
                    }
                  }}
                />
              )}
            />
          )}
        />
        <Controller
          name="sousThematiques"
          control={control}
          render={({ field }) => (
            <InlineEditableItem
              small
              icon="folders-line"
              label={getFieldLabel('sousThematiques', selectedSousThematiques)}
              value={
                showSousThematiquesTooltip ? (
                  <Tooltip label={appLabels.sousThematiqueSelectionTooltip}>
                    <span>{appLabels.placeholderARenseigner}</span>
                  </Tooltip>
                ) : (
                  selectedSousThematiques
                    ?.map((sousThematique) => sousThematique.nom)
                    .join(', ') ?? undefined
                )
              }
              isReadonly={isReadonly || !selectedThematiques?.length}
              renderOnEdit={({ openState }) => (
                <SelectMultiple
                  inlineEdit
                  options={sousThematiqueOptions}
                  values={field.value?.map(
                    (sousThematique) => sousThematique.id
                  )}
                  openState={openState}
                  onChange={({ values }) => {
                    field.onChange(
                      sousThematiqueListe.filter((sousThematique) =>
                        values?.some((v) => v === sousThematique.id)
                      )
                    );
                  }}
                />
              )}
            />
          )}
        />
        <Secteurs />
      </div>
    </>
  );
};
