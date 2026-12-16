import FinanceurTagDropdown from '@/app/collectivites/tags/financeur-tag.dropdown';
import { InstanceGouvernanceTagDropdown } from '@/app/collectivites/tags/instance-gouvernance-tag.dropdown';
import { LibreTagDropdown } from '@/app/collectivites/tags/libre-tag.dropdown';
import { PartenaireTagDropdown } from '@/app/collectivites/tags/partenaire-tag.dropdown';
import PersonneTagDropdown from '@/app/collectivites/tags/personne-tag.dropdown';
import {
  getPilotesValues,
  getReferentsValues,
  splitPilotePersonnesAndUsers,
  splitReferentPersonnesAndUsers,
} from '@/app/collectivites/tags/personnes.utils';
import ServiceTagDropdown from '@/app/collectivites/tags/service-tag.dropdown';
import { StructureTagDropdown } from '@/app/collectivites/tags/structure-tag.dropdown';
import { useShareFicheEnabled } from '@/app/plans/fiches/share-fiche/use-share-fiche-enabled';
import { AxesFilterDropdown } from '@/app/plans/plans/components/axes-filter.dropdown';
import {
  isSecteursFilterVisible,
  toAxesFilterOptions,
} from '@/app/plans/plans/components/filter-options';
import { SecteursFilterDropdown } from '@/app/plans/plans/components/secteurs-filter.dropdown';
import { useListPlans } from '@/app/plans/plans/list-all-plans/data/use-list-plans';
import { useListPlanSecteursCounts } from '@/app/plans/plans/secteurs-counts/data/use-list-plan-secteurs-counts';
import ThematiquesDropdown from '@/app/shared/thematiques/thematiques.dropdown';
import CiblesDropdown from '@/app/ui/dropdownLists/ficheAction/CiblesDropdown/CiblesDropdown';
import { NoteYearsDropdown } from '@/app/ui/dropdownLists/ficheAction/notes/note-years.dropdown';
import PrioritesFilterDropdown from '@/app/ui/dropdownLists/ficheAction/priorites/PrioritesFilterDropdown';
import StatutsFilterDropdown from '@/app/ui/dropdownLists/ficheAction/statuts/StatutsFilterDropdown';
import PlansActionDropdown from '@/app/ui/dropdownLists/PlansActionDropdown';
import { getIsoFormattedDate } from '@/app/utils/formatUtils';
import { useCollectiviteId } from '@tet/api/collectivites';
import { ListFichesRequestFilters as Filtres } from '@tet/domain/plans';
import {
  Checkbox,
  Field,
  FormSection,
  FormSectionGrid,
  Input,
  Select,
  Spacer,
} from '@tet/ui';
import { isNil } from 'es-toolkit';
import { useEffect, useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { SousActionsScopeField } from '../sous-actions-scope/sous-actions-scope.field';
import { getPlansForAxesFilter, pruneAxesOfPlans } from './axes-filter.utils';
import { getFilterLabel } from './labels';
import {
  BUDGET_OPTIONS,
  FILTRE_DATE_DE_FIN_PREVISIONNELLE_OPTIONS,
  INDICATEURS_OPTIONS,
  MESURES_LIEES_OPTIONS,
  NOTES_OPTIONS,
  OPTIONS_PERIOD_TYPE,
} from './options';
import { FormFilters } from './types';

/**
 * https://react-hook-form.com/docs/usecontroller/controller
 * "onChange" must not be called with undefined values otherwise the form will use default values
 */
const EMPTY_VALUE = '';
const EMPTY_ARRAY_VALUE: number[] | string[] = [];

export const ToutesLesFichesFiltersForm = ({
  title = 'Filtres',
  filters,
  readonlyFilters = {},
  hiddenFilters = [],
  setFilters,
  showsSousActionsScope = false,
}: {
  title?: string;
  filters: FormFilters;
  readonlyFilters?: Partial<FormFilters>;
  hiddenFilters?: ReadonlyArray<keyof FormFilters>;
  setFilters: (filters: Partial<FormFilters>) => void;
  /** Affiche l'interrupteur « Inclure les sous-actions » */
  showsSousActionsScope?: boolean;
}) => {
  const pilotes = getPilotesValues(filters);
  const referents = getReferentsValues(filters);
  const shareFicheEnabled = useShareFicheEnabled();
  const isFilterVisible = (key: keyof FormFilters) =>
    !hiddenFilters.includes(key);

  const debutPeriodeRef = useRef<HTMLInputElement>(null);
  const finPeriodeRef = useRef<HTMLInputElement>(null);

  const { control, subscribe, setValue, getValues, watch } =
    useForm<FormFilters>({
      defaultValues: filters,
    });

  const [
    typePeriode,
    finPeriode,
    debutPeriode,
    planActionIds,
    secteursReglementaires,
  ] = watch([
    'typePeriode',
    'finPeriode',
    'debutPeriode',
    'planActionIds',
    'secteursReglementaires',
  ]);

  const collectiviteId = useCollectiviteId();
  const { plans } = useListPlans(collectiviteId);
  const plansForAxesFilter = getPlansForAxesFilter(plans, planActionIds);
  // plans imposés : leurs comptes (déjà en cache dans la vue plan) ; sinon
  // les comptes de tous les plans (par lots de 100, plafond de l'API), que la
  // sélection ne fait que lire ; filtre masqué : aucune requête
  const { isEnabled: isSecteursEnabled, countsByPlanId } =
    useListPlanSecteursCounts(
    collectiviteId,
    !isFilterVisible('secteursReglementaires')
      ? []
      : readonlyFilters.planActionIds ?? plans.map((plan) => plan.id)
  );
  const showsSecteursFilter =
    isSecteursEnabled &&
    isFilterVisible('secteursReglementaires') &&
    isSecteursFilterVisible({
      selected: secteursReglementaires,
      planIds: plansForAxesFilter.map((plan) => plan.id),
      countsByPlanId,
    });

  const onSubmit = (data: FormFilters) => {
    setFilters(data);
  };

  useEffect(() => {
    const unsubscribe = subscribe({
      formState: {
        values: true,
      },
      callback: (data) => {
        onSubmit(data.values);
      },
    });
    return () => unsubscribe();
  }, [subscribe]);

  return (
    <div className="p-4 lg:p-8">
      <form>
        <FormSection
          title={title}
          className="grid-cols-1 md:grid-cols-2 gap-x-8"
        >
          {showsSousActionsScope && (
            <div className="col-span-full">
              <Controller
                name="withSousActionsMatches"
                control={control}
                render={({ field }) => (
                  <SousActionsScopeField
                    withSousActionsMatches={!!field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
          )}
          <div className="*:mb-4 first:!mb-0">
            <Field title="Plans">
              <Controller
                name="planActionIds"
                control={control}
                render={({ field }) => (
                  <PlansActionDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.planActionIds)}
                    onChange={({ plans: selectedPlanIds }) => {
                      field.onChange(
                        selectedPlanIds && selectedPlanIds.length > 0
                          ? selectedPlanIds
                          : EMPTY_ARRAY_VALUE
                      );
                      setValue(
                        'axesId',
                        pruneAxesOfPlans(
                          getValues('axesId'),
                          getPlansForAxesFilter(plans, selectedPlanIds)
                        )
                      );
                    }}
                  />
                )}
              />
            </Field>

            {isFilterVisible('axesId') && (
              <Field title={getFilterLabel('axesId')}>
                <Controller
                  name="axesId"
                  control={control}
                  render={({ field }) => (
                    <AxesFilterDropdown
                      options={toAxesFilterOptions(plansForAxesFilter)}
                      values={field.value ?? []}
                      disabled={!isNil(readonlyFilters.axesId)}
                      onChange={field.onChange}
                      dataTest="fiches.filtres.axes"
                    />
                  )}
                />
              </Field>
            )}

            <Field title={getFilterLabel('personnePiloteIds')}>
              <Controller
                name="personnePiloteIds"
                control={control}
                render={({ field }) => (
                  <PersonneTagDropdown
                    values={pilotes}
                    disabled={
                      !isNil(readonlyFilters.personnePiloteIds) ||
                      !isNil(readonlyFilters.utilisateurPiloteIds)
                    }
                    onChange={({ personnes }) => {
                      const {
                        personnePiloteIds: pIds,
                        utilisateurPiloteIds: uIds,
                      } = splitPilotePersonnesAndUsers(personnes);
                      field.onChange(
                        pIds.length > 0 ? pIds : (EMPTY_ARRAY_VALUE as number[])
                      );
                      setValue(
                        'utilisateurPiloteIds',
                        uIds.length > 0 ? uIds : (EMPTY_ARRAY_VALUE as string[])
                      );
                    }}
                  />
                )}
              />
            </Field>

            <Field title={getFilterLabel('servicePiloteIds')}>
              <Controller
                name="servicePiloteIds"
                control={control}
                render={({ field }) => (
                  <ServiceTagDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.servicePiloteIds)}
                    onChange={({ values: services }) => {
                      const serviceIds =
                        services.length > 0
                          ? services.map((s) => s.id)
                          : EMPTY_ARRAY_VALUE;
                      field.onChange(serviceIds);
                    }}
                  />
                )}
              />
            </Field>

            <Field title={getFilterLabel('structurePiloteIds')}>
              <Controller
                name="structurePiloteIds"
                control={control}
                render={({ field }) => (
                  <StructureTagDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.structurePiloteIds)}
                    onChange={({ values }) => {
                      const structureIds =
                        values.length > 0
                          ? values.map((s) => s.id)
                          : EMPTY_ARRAY_VALUE;
                      field.onChange(structureIds);
                    }}
                  />
                )}
              />
            </Field>

            <Field title={getFilterLabel('libreTagsIds')}>
              <Controller
                name="libreTagsIds"
                control={control}
                render={({ field }) => (
                  <LibreTagDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.libreTagsIds)}
                    onChange={({ values }) => {
                      const tagIds =
                        values.length > 0
                          ? values.map((t) => t.id)
                          : EMPTY_ARRAY_VALUE;
                      field.onChange(tagIds);
                    }}
                  />
                )}
              />
            </Field>
            {isFilterVisible('instanceGouvernanceIds') && (
              <Field title={getFilterLabel('instanceGouvernanceIds')}>
                <Controller
                  name="instanceGouvernanceIds"
                  control={control}
                  render={({ field }) => (
                    <InstanceGouvernanceTagDropdown
                      values={field.value}
                      onChange={({ values }) =>
                        field.onChange(values.map((t) => t.id))
                      }
                      disableEdition={true}
                    />
                  )}
                />
              </Field>
            )}

            <Field title={getFilterLabel('personneReferenteIds')}>
              <Controller
                name="personneReferenteIds"
                control={control}
                render={({ field }) => (
                  <PersonneTagDropdown
                    values={referents}
                    disabled={
                      !isNil(readonlyFilters.personneReferenteIds) ||
                      !isNil(readonlyFilters.utilisateurReferentIds)
                    }
                    onChange={({ personnes }) => {
                      const {
                        personneReferenteIds: pIds,
                        utilisateurReferentIds: uIds,
                      } = splitReferentPersonnesAndUsers(personnes);
                      field.onChange(
                        pIds.length > 0 ? pIds : (EMPTY_ARRAY_VALUE as number[])
                      );
                      setValue(
                        'utilisateurReferentIds',
                        uIds.length > 0 ? uIds : (EMPTY_ARRAY_VALUE as string[])
                      );
                    }}
                  />
                )}
              />
            </Field>

            <Field title={getFilterLabel('hasIndicateurLies')}>
              <Controller
                name="hasIndicateurLies"
                control={control}
                render={({ field }) => (
                  <Select
                    options={INDICATEURS_OPTIONS}
                    values={field.value}
                    disabled={!isNil(readonlyFilters.hasIndicateurLies)}
                    onChange={(v) => field.onChange(v ?? EMPTY_VALUE)}
                  />
                )}
              />
            </Field>

            {isFilterVisible('notes') && (
              <Field title="Notes">
                <Controller
                  name="notes"
                  control={control}
                  render={({ field }) => (
                    <Select
                      options={NOTES_OPTIONS}
                      values={field.value}
                      disabled={!isNil(readonlyFilters.notes)}
                      onChange={(v) => field.onChange(v ?? EMPTY_VALUE)}
                    />
                  )}
                />
              </Field>
            )}

            <Field title={getFilterLabel('hasMesuresLiees')}>
              <Controller
                name="hasMesuresLiees"
                control={control}
                render={({ field }) => (
                  <Select
                    options={MESURES_LIEES_OPTIONS}
                    values={field.value}
                    disabled={!isNil(readonlyFilters.hasMesuresLiees)}
                    onChange={(v) => field.onChange(v ?? EMPTY_VALUE)}
                  />
                )}
              />
            </Field>
          </div>

          <div className="*:mb-4 first:!mb-0">
            <Field title="Statut de l'action">
              <Controller
                name="statuts"
                control={control}
                render={({ field }) => (
                  <StatutsFilterDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.statuts)}
                    onChange={(statuts) => {
                      field.onChange(statuts ?? EMPTY_ARRAY_VALUE);
                    }}
                  />
                )}
              />
            </Field>
            <Field title={getFilterLabel('priorites')}>
              <Controller
                name="priorites"
                control={control}
                render={({ field }) => (
                  <PrioritesFilterDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.priorites)}
                    onChange={(priorites) => {
                      field.onChange(priorites ?? EMPTY_ARRAY_VALUE);
                    }}
                  />
                )}
              />
            </Field>
            <Field title={getFilterLabel('thematiqueIds')}>
              <Controller
                name="thematiqueIds"
                control={control}
                render={({ field }) => (
                  <ThematiquesDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.thematiqueIds)}
                    onChange={(thematiques) => {
                      const thematiqueIds =
                        thematiques.length > 0
                          ? thematiques
                          : EMPTY_ARRAY_VALUE;
                      field.onChange(thematiqueIds);
                    }}
                  />
                )}
              />
            </Field>
            {showsSecteursFilter && (
              <Field title={getFilterLabel('secteursReglementaires')}>
                <Controller
                  name="secteursReglementaires"
                  control={control}
                  render={({ field }) => (
                    <SecteursFilterDropdown
                      values={field.value ?? []}
                      disabled={!isNil(readonlyFilters.secteursReglementaires)}
                      onChange={field.onChange}
                      dataTest="fiches.filtres.secteurs"
                    />
                  )}
                />
              </Field>
            )}
            <Field title={getFilterLabel('financeurIds')}>
              <Controller
                name="financeurIds"
                control={control}
                render={({ field }) => (
                  <FinanceurTagDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.financeurIds)}
                    onChange={({ values: financeurs }) => {
                      const financeurIds =
                        financeurs.length > 0
                          ? financeurs.map((f) => f.id)
                          : EMPTY_ARRAY_VALUE;
                      field.onChange(financeurIds);
                    }}
                  />
                )}
              />
            </Field>
            <Field title={getFilterLabel('partenaireIds')}>
              <Controller
                name="partenaireIds"
                control={control}
                render={({ field }) => (
                  <PartenaireTagDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.partenaireIds)}
                    onChange={({ values }) => {
                      const partenaireIds =
                        values.length > 0
                          ? values.map((p) => p.id)
                          : EMPTY_ARRAY_VALUE;
                      field.onChange(partenaireIds);
                    }}
                  />
                )}
              />
            </Field>
            <Field title={getFilterLabel('cibles')}>
              <Controller
                name="cibles"
                control={control}
                render={({ field }) => (
                  <CiblesDropdown
                    values={field.value}
                    disabled={!isNil(readonlyFilters.cibles)}
                    onChange={({ cibles: newCibles }) => {
                      const cibles =
                        newCibles.length > 0
                          ? newCibles.map((c) => c)
                          : EMPTY_ARRAY_VALUE;
                      field.onChange(cibles);
                    }}
                  />
                )}
              />
            </Field>
            {isFilterVisible('hasDateDeFinPrevisionnelle') && (
              <Field title={getFilterLabel('hasDateDeFinPrevisionnelle')}>
                <Controller
                  name="hasDateDeFinPrevisionnelle"
                  control={control}
                  render={({ field }) => (
                    <Select
                      values={field.value as string}
                      disabled={
                        !isNil(readonlyFilters.hasDateDeFinPrevisionnelle)
                      }
                      dataTest="hasDateDeFinPrevisionnelle"
                      options={FILTRE_DATE_DE_FIN_PREVISIONNELLE_OPTIONS}
                      onChange={(value) => {
                        field.onChange(value ?? EMPTY_VALUE);
                      }}
                    />
                  )}
                />
              </Field>
            )}
            {isFilterVisible('anneesNotes') && (
              <Field title={getFilterLabel('anneesNotes')}>
                <Controller
                  name="anneesNotes"
                  control={control}
                  render={({ field }) => (
                    <NoteYearsDropdown
                      values={field.value}
                      disabled={!isNil(readonlyFilters.anneesNotes)}
                      onChange={(value: string[]) => {
                        const anneesNotes =
                          value && value.length > 0 ? value : EMPTY_ARRAY_VALUE;
                        field.onChange(anneesNotes ?? EMPTY_VALUE);
                      }}
                    />
                  )}
                />
              </Field>
            )}
            <Field title={getFilterLabel('hasBudget')}>
              <Controller
                name="hasBudget"
                control={control}
                render={({ field }) => (
                  <Select
                    options={BUDGET_OPTIONS}
                    values={field.value}
                    onChange={(v) => field.onChange(v ?? EMPTY_VALUE)}
                  />
                )}
              />
            </Field>
          </div>
        </FormSection>

        <FormSectionGrid className="mb-4">
          <Field className="col-span-2" title={getFilterLabel('typePeriode')}>
            <Controller
              name="typePeriode"
              control={control}
              render={({ field }) => (
                <Select
                  options={OPTIONS_PERIOD_TYPE}
                  values={field.value}
                  disabled={!isNil(readonlyFilters.typePeriode)}
                  onChange={(value) => {
                    const typePeriode = value as Filtres['typePeriode'];
                    if (!typePeriode) {
                      setValue('debutPeriode', EMPTY_VALUE);
                      setValue('finPeriode', EMPTY_VALUE);
                    }
                    field.onChange(typePeriode ?? EMPTY_VALUE);
                  }}
                />
              )}
            />
          </Field>

          <Field title={getFilterLabel('debutPeriode')}>
            <Controller
              name="debutPeriode"
              control={control}
              render={({ field }) => (
                <Input
                  type="date"
                  ref={debutPeriodeRef}
                  disabled={
                    !typePeriode || !isNil(readonlyFilters.debutPeriode)
                  }
                  defaultValue={field.value}
                  max={finPeriode}
                  onBlurCapture={(e) => {
                    const date = getIsoFormattedDate(e.target.value);
                    if (date) {
                      field.onChange(date);
                    }
                  }}
                />
              )}
            />
          </Field>

          <Field title={getFilterLabel('finPeriode')}>
            <Controller
              name="finPeriode"
              control={control}
              render={({ field }) => (
                <Input
                  type="date"
                  ref={finPeriodeRef}
                  disabled={!typePeriode || !isNil(readonlyFilters.finPeriode)}
                  defaultValue={field.value}
                  min={debutPeriode}
                  onBlurCapture={(e) => {
                    const date = getIsoFormattedDate(e.target.value);
                    if (date) {
                      field.onChange(date);
                    }
                  }}
                />
              )}
            />
          </Field>
        </FormSectionGrid>

        <Spacer height={1} />
        <FormSectionGrid className="mb-4">
          <div className="flex flex-col gap-4">
            <Controller
              name="noPilote"
              control={control}
              render={({ field }) => (
                /**
                 * Checkbox is controlled hence one must use `Controller`
                 * A refactoring of Checkbox would be needed to make it
                 * work seemlessly with react-hook-form
                 */
                <Checkbox
                  label={getFilterLabel('noPilote')}
                  disabled={!isNil(readonlyFilters.noPilote)}
                  checked={field.value}
                  onChange={(event) => {
                    field.onChange(event.target.checked ?? undefined);
                  }}
                />
              )}
            />

            <Controller
              name="noServicePilote"
              control={control}
              render={({ field }) => (
                <Checkbox
                  label={getFilterLabel('noServicePilote')}
                  checked={field.value || false}
                  disabled={!isNil(readonlyFilters.noServicePilote)}
                  onChange={(event) => {
                    field.onChange(event.target.checked);
                  }}
                />
              )}
            />

            {isFilterVisible('noReferent') && (
              <Controller
                name="noReferent"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    label={getFilterLabel('noReferent')}
                    checked={field.value || false}
                    disabled={!isNil(readonlyFilters.noReferent)}
                    onChange={(event) => {
                      field.onChange(event.target.checked);
                    }}
                  />
                )}
              />
            )}

            {shareFicheEnabled &&
              isFilterVisible('sharedWithCollectivites') && (
                <Controller
                  name="sharedWithCollectivites"
                  control={control}
                  render={({ field }) => (
                    <Checkbox
                      label={getFilterLabel('sharedWithCollectivites')}
                      checked={field.value || false}
                      disabled={!isNil(readonlyFilters.sharedWithCollectivites)}
                      onChange={(event) => {
                        field.onChange(event.target.checked);
                      }}
                    />
                  )}
                />
              )}

            {isFilterVisible('noTag') && (
              <Controller
                name="noTag"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    label={getFilterLabel('noTag')}
                    checked={field.value || false}
                    disabled={!isNil(readonlyFilters.noTag)}
                    onChange={(event) => {
                      field.onChange(event.target.checked);
                    }}
                  />
                )}
              />
            )}
            {isFilterVisible('noThematique') && (
              <Controller
                name="noThematique"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    data-test="plans.fiches.filters.no-thematique"
                    label={getFilterLabel('noThematique')}
                    checked={field.value || false}
                    disabled={!isNil(readonlyFilters.noThematique)}
                    onChange={(event) => {
                      field.onChange(event.target.checked);
                    }}
                  />
                )}
              />
            )}
          </div>

          <div className="flex flex-col gap-4">
            {isFilterVisible('noPlan') && (
              <Controller
                name="noPlan"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    label={getFilterLabel('noPlan')}
                    checked={field.value || false}
                    disabled={!isNil(readonlyFilters.noPlan)}
                    onChange={(event) => {
                      field.onChange(event.target.checked);
                    }}
                  />
                )}
              />
            )}
            {isFilterVisible('restreint') && (
              <Controller
                name="restreint"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    label={getFilterLabel('restreint')}
                    checked={field.value || false}
                    disabled={!isNil(readonlyFilters.restreint)}
                    onChange={(event) => {
                      field.onChange(event.target.checked);
                    }}
                  />
                )}
              />
            )}

            <Controller
              name="ameliorationContinue"
              control={control}
              render={({ field }) => (
                <Checkbox
                  label={getFilterLabel('ameliorationContinue')}
                  checked={field.value || false}
                  disabled={!isNil(readonlyFilters.ameliorationContinue)}
                  onChange={(event) => {
                    field.onChange(event.target.checked);
                  }}
                />
              )}
            />

            {isFilterVisible('doesBelongToSeveralPlans') && (
              <Controller
                name="doesBelongToSeveralPlans"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    label={getFilterLabel('doesBelongToSeveralPlans')}
                    checked={field.value || false}
                    disabled={!isNil(readonlyFilters.doesBelongToSeveralPlans)}
                    onChange={(event) => {
                      field.onChange(event.target.checked);
                    }}
                  />
                )}
              />
            )}
          </div>
        </FormSectionGrid>
      </form>
    </div>
  );
};
