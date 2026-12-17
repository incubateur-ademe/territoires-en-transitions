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
import { appLabels } from '@/app/labels/catalog';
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
import {
  Accordion,
  Checkbox,
  Field,
  FormSection,
  FormSectionGrid,
  Input,
  Option,
  OptionValue,
  Select,
  SelectFilterNoneOption,
} from '@tet/ui';
import { isNil, pick } from 'es-toolkit';
import { ReactNode, useEffect } from 'react';
import { Control, Controller, useForm } from 'react-hook-form';
import { SousActionsScopeField } from '../sous-actions-scope/sous-actions-scope.field';
import { getPlansForAxesFilter, pruneAxesOfPlans } from './axes-filter.utils';
import { countActiveFicheFilters } from './count-active-fiche-filters';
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

/** Filtres « Sans X », proposés comme première option de leur liste */
type NoneFilterKey = Extract<
  keyof FormFilters,
  | 'noPlan'
  | 'noPilote'
  | 'noServicePilote'
  | 'noReferent'
  | 'noThematique'
  | 'noTag'
>;

type CheckboxFilterKey =
  | 'doesBelongToSeveralPlans'
  | 'sharedWithCollectivites'
  | 'restreint'
  | 'ameliorationContinue';

/** Les groupes de filtres, sous un titre s'il y en a un */
const FiltersContainer = ({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) =>
  title ? (
    <FormSection title={title} className="md:grid-cols-1 gap-8">
      {children}
    </FormSection>
  ) : (
    <div className="flex flex-col gap-6">{children}</div>
  );

/**
 * Reporte la saisie d'un champ date dans le filtre, dès qu'elle change : une
 * date choisie dans le calendrier ne passe pas par la sortie du champ. Une
 * année partielle, en cours de frappe au clavier (0002, 0020…), est ignorée ;
 * un champ vidé retire le filtre.
 */
const applyDateInput = (
  inputValue: string,
  onChange: (value: string) => void
) => {
  if (inputValue === '') {
    onChange(EMPTY_VALUE);
    return;
  }
  const date = getIsoFormattedDate(inputValue);
  if (date && Number(date.slice(0, 4)) >= 1900) {
    onChange(date);
  }
};

/** Groupes de filtres et leurs filtres, pour compter les filtres actifs */
const FILTER_GROUP_KEYS = {
  perimetre: [
    'planActionIds',
    'noPlan',
    'axesId',
    'doesBelongToSeveralPlans',
    'sharedWithCollectivites',
    'restreint',
  ],
  statutEtCalendrier: [
    'statuts',
    'noStatut',
    'priorites',
    'noPriorite',
    'hasDateDeFinPrevisionnelle',
    'typePeriode',
    'debutPeriode',
    'finPeriode',
    'ameliorationContinue',
  ],
  acteurs: [
    'personnePiloteIds',
    'utilisateurPiloteIds',
    'noPilote',
    'servicePiloteIds',
    'noServicePilote',
    'structurePiloteIds',
    'personneReferenteIds',
    'utilisateurReferentIds',
    'noReferent',
    'instanceGouvernanceIds',
    'partenaireIds',
    'cibles',
  ],
  categorisation: [
    'thematiqueIds',
    'noThematique',
    'secteursReglementaires',
    'libreTagsIds',
    'noTag',
  ],
  budget: ['hasBudget', 'financeurIds'],
  indicateursEtMesures: ['hasIndicateurLies', 'hasMesuresLiees'],
  notes: ['notes', 'anneesNotes'],
} as const satisfies Record<string, ReadonlyArray<keyof FormFilters>>;
type FilterGroupKey = keyof typeof FILTER_GROUP_KEYS;

/** Groupes les plus utilisés, toujours dépliés à l'ouverture du panneau */
const ALWAYS_EXPANDED_GROUPS: FilterGroupKey[] = [
  'perimetre',
  'statutEtCalendrier',
  'acteurs',
];

const FILTER_GROUP_TITLES: Record<FilterGroupKey, string> = {
  perimetre: appLabels.filtresGroupePerimetre,
  statutEtCalendrier: appLabels.filtresGroupeStatutEtCalendrier,
  acteurs: appLabels.filtresGroupeActeurs,
  categorisation: appLabels.filtresGroupeCategorisation,
  budget: appLabels.filtresGroupeBudget,
  indicateursEtMesures: appLabels.filtresGroupeIndicateursEtMesures,
  notes: appLabels.filtresGroupeNotes,
};

const countActiveFiltersOfGroup = (
  filters: FormFilters,
  group: FilterGroupKey
) =>
  countActiveFicheFilters(
    pick(filters, [...FILTER_GROUP_KEYS[group]]) as FormFilters
  );

/**
 * Groupe de filtres dans un accordéon, avec le nombre de ses filtres actifs.
 * Les groupes accolés sont séparés par un liseré, sauf le premier.
 */
const FilterGroup = ({
  group,
  values,
  initialValues,
  children,
}: {
  group: FilterGroupKey;
  /** Valeurs en cours du formulaire, pour le nombre de filtres actifs */
  values: FormFilters;
  /** Valeurs à l'ouverture du panneau : seul l'état initial de l'accordéon en
   * dépend, l'utilisateur replie et déplie ensuite à sa guise. Un groupe avec
   * un filtre actif est déplié, pour qu'aucun filtre actif ne reste caché. */
  initialValues: FormFilters;
  children: ReactNode;
}) => {
  const activeCount = countActiveFiltersOfGroup(values, group);
  return (
    <Accordion
      dataTest={`fiches.filtres.groupe.${group}`}
      title={FILTER_GROUP_TITLES[group]}
      subtitle={
        activeCount > 0
          ? appLabels.filtresActifs({ count: activeCount })
          : undefined
      }
      initialState={
        ALWAYS_EXPANDED_GROUPS.includes(group) ||
        countActiveFiltersOfGroup(initialValues, group) > 0
      }
      containerClassname="border-y-0 border-t first:border-t-0"
      headerClassname="py-2 text-sm"
      subtitleClassname="mt-0.5"
      content={
        <FormSectionGrid className="gap-x-6 gap-y-3 pb-4">
          {children}
        </FormSectionGrid>
      }
    />
  );
};

/** Cases à cocher d'un groupe, en bas du groupe, alignées sur les colonnes des champs */
const CheckboxesRow = ({ children }: { children: ReactNode }) => (
  <FormSectionGrid className="md:col-span-2 gap-x-6 gap-y-2">
    {children}
  </FormSectionGrid>
);

type SelectOptionFilterKey =
  | 'hasDateDeFinPrevisionnelle'
  | 'typePeriode'
  | 'hasBudget'
  | 'hasIndicateurLies'
  | 'hasMesuresLiees'
  | 'notes';

/** Liste à choix unique ; désélectionnée, elle vaut `''` (cf. EMPTY_VALUE) */
const SelectOptionFilter = ({
  name,
  options,
  control,
  disabled,
  dataTest,
}: {
  name: SelectOptionFilterKey;
  options: Option[];
  control: Control<FormFilters>;
  disabled: boolean;
  dataTest?: string;
}) => (
  <Field small title={getFilterLabel(name)}>
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <Select
          small
          options={options}
          values={field.value as OptionValue | undefined}
          disabled={disabled}
          dataTest={dataTest}
          onChange={(value) => field.onChange(value ?? EMPTY_VALUE)}
        />
      )}
    />
  </Field>
);

/**
 * Borne de la période. Sans type de période, le champ est désactivé et vide :
 * la date reste en mémoire dans le formulaire, et revient si on choisit de
 * nouveau un type.
 */
const PeriodeDateFilter = ({
  name,
  control,
  typePeriode,
  disabled,
  min,
  max,
}: {
  name: 'debutPeriode' | 'finPeriode';
  control: Control<FormFilters>;
  typePeriode: FormFilters['typePeriode'];
  disabled: boolean;
  min?: string;
  max?: string;
}) => (
  <Field small title={getFilterLabel(name)}>
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <Input
          type="date"
          displaySize="sm"
          // champ non contrôlé, remonté quand le type de période est vidé ou
          // choisi, pour afficher ou masquer la date mémorisée
          key={typePeriode ? 'active' : 'inactive'}
          disabled={!typePeriode || disabled}
          defaultValue={typePeriode ? field.value : EMPTY_VALUE}
          min={min}
          max={max}
          onChange={(e) => applyDateInput(e.target.value, field.onChange)}
        />
      )}
    />
  </Field>
);

const CheckboxFilter = ({
  name,
  control,
  disabled,
}: {
  name: CheckboxFilterKey;
  control: Control<FormFilters>;
  disabled: boolean;
}) => (
  <Controller
    name={name}
    control={control}
    render={({ field }) => (
      /**
       * Checkbox is controlled hence one must use `Controller`
       * A refactoring of Checkbox would be needed to make it
       * work seemlessly with react-hook-form
       */
      <Checkbox
        size="sm"
        label={getFilterLabel(name)}
        checked={field.value || false}
        disabled={disabled}
        onChange={(event) => {
          field.onChange(event.target.checked);
        }}
      />
    )}
  />
);

export const ToutesLesFichesFiltersForm = ({
  title,
  className,
  filters,
  readonlyFilters = {},
  hiddenFilters = [],
  setFilters,
  showsSousActionsScope = false,
}: {
  /** Titre au-dessus des groupes (ex. dans la modale d'un module) */
  title?: string;
  /** Marges autour du formulaire */
  className?: string;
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
  const isReadonly = (key: keyof FormFilters) => !isNil(readonlyFilters[key]);

  const { control, subscribe, setValue, getValues, watch } =
    useForm<FormFilters>({
      defaultValues: filters,
    });

  // toutes les valeurs : le nombre de filtres actifs de chaque groupe en dépend
  const formValues = watch();
  const {
    typePeriode,
    finPeriode,
    debutPeriode,
    planActionIds,
    secteursReglementaires,
  } = formValues;
  const groupProps = { values: formValues, initialValues: filters };

  /** Option « Sans X » de la liste, si ce filtre n'est pas masqué */
  const getNoneOption = (
    key: NoneFilterKey
  ): SelectFilterNoneOption | undefined =>
    isFilterVisible(key)
      ? {
          label: getFilterLabel(key),
          selected: !!formValues[key],
          onChange: (selected) => setValue(key, selected),
          disabled: isReadonly(key),
        }
      : undefined;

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
    // sans type de période, les dates restent en mémoire dans le formulaire
    // (elles reviennent si on choisit à nouveau un type) mais ne filtrent pas
    setFilters(
      data.typePeriode
        ? data
        : { ...data, debutPeriode: EMPTY_VALUE, finPeriode: EMPTY_VALUE }
    );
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

  const isNotesGroupVisible =
    isFilterVisible('notes') || isFilterVisible('anneesNotes');

  return (
    <div className={className}>
      <form>
        <FiltersContainer title={title}>
          {/* accordéons accolés : un seul liseré entre deux groupes */}
          <div>
            <FilterGroup group="perimetre" {...groupProps}>
              {showsSousActionsScope && (
                <div className="md:col-span-2">
                  <Controller
                    name="withSousActionsMatches"
                    control={control}
                    render={({ field }) => (
                      <SousActionsScopeField
                        small
                        withSousActionsMatches={!!field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                </div>
              )}

              <Field small title={getFilterLabel('planActionIds')}>
                <Controller
                  name="planActionIds"
                  control={control}
                  render={({ field }) => (
                    <PlansActionDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('planActionIds')}
                      noneOption={getNoneOption('noPlan')}
                      onChange={({ plans: selectedPlanIds }) => {
                        field.onChange(selectedPlanIds ?? EMPTY_ARRAY_VALUE);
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
                <Field small title={getFilterLabel('axesId')}>
                  <Controller
                    name="axesId"
                    control={control}
                    render={({ field }) => (
                      <AxesFilterDropdown
                        small
                        options={toAxesFilterOptions(plansForAxesFilter)}
                        values={field.value ?? []}
                        disabled={isReadonly('axesId')}
                        onChange={field.onChange}
                        dataTest="fiches.filtres.axes"
                      />
                    )}
                  />
                </Field>
              )}

              <CheckboxesRow>
                {isFilterVisible('doesBelongToSeveralPlans') && (
                  <CheckboxFilter
                    name="doesBelongToSeveralPlans"
                    control={control}
                    disabled={isReadonly('doesBelongToSeveralPlans')}
                  />
                )}
                {isFilterVisible('restreint') && (
                  <CheckboxFilter
                    name="restreint"
                    control={control}
                    disabled={isReadonly('restreint')}
                  />
                )}
                {shareFicheEnabled &&
                  isFilterVisible('sharedWithCollectivites') && (
                    // libellé long : sur les deux colonnes, pour tenir sur une ligne
                    <div className="md:col-span-2">
                      <CheckboxFilter
                        name="sharedWithCollectivites"
                        control={control}
                        disabled={isReadonly('sharedWithCollectivites')}
                      />
                    </div>
                  )}
              </CheckboxesRow>
            </FilterGroup>

            <FilterGroup group="statutEtCalendrier" {...groupProps}>
              <Field small title={getFilterLabel('statuts')}>
                <Controller
                  name="statuts"
                  control={control}
                  render={({ field }) => (
                    <StatutsFilterDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('statuts')}
                      onChange={(statuts) => {
                        field.onChange(statuts ?? EMPTY_ARRAY_VALUE);
                      }}
                    />
                  )}
                />
              </Field>

              <Field small title={getFilterLabel('priorites')}>
                <Controller
                  name="priorites"
                  control={control}
                  render={({ field }) => (
                    <PrioritesFilterDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('priorites')}
                      onChange={(priorites) => {
                        field.onChange(priorites ?? EMPTY_ARRAY_VALUE);
                      }}
                    />
                  )}
                />
              </Field>

              {isFilterVisible('hasDateDeFinPrevisionnelle') && (
                <SelectOptionFilter
                  name="hasDateDeFinPrevisionnelle"
                  options={FILTRE_DATE_DE_FIN_PREVISIONNELLE_OPTIONS}
                  control={control}
                  disabled={isReadonly('hasDateDeFinPrevisionnelle')}
                  dataTest="hasDateDeFinPrevisionnelle"
                />
              )}

              <SelectOptionFilter
                name="typePeriode"
                options={OPTIONS_PERIOD_TYPE}
                control={control}
                disabled={isReadonly('typePeriode')}
              />

              <PeriodeDateFilter
                name="debutPeriode"
                control={control}
                typePeriode={typePeriode}
                disabled={isReadonly('debutPeriode')}
                max={finPeriode}
              />

              <PeriodeDateFilter
                name="finPeriode"
                control={control}
                typePeriode={typePeriode}
                disabled={isReadonly('finPeriode')}
                min={debutPeriode}
              />

              <CheckboxesRow>
                <CheckboxFilter
                  name="ameliorationContinue"
                  control={control}
                  disabled={isReadonly('ameliorationContinue')}
                />
              </CheckboxesRow>
            </FilterGroup>

            <FilterGroup group="acteurs" {...groupProps}>
              <Field small title={getFilterLabel('personnePiloteIds')}>
                <Controller
                  name="personnePiloteIds"
                  control={control}
                  render={({ field }) => (
                    <PersonneTagDropdown
                      small
                      values={pilotes}
                      disabled={
                        isReadonly('personnePiloteIds') ||
                        isReadonly('utilisateurPiloteIds')
                      }
                      noneOption={getNoneOption('noPilote')}
                      onChange={({ personnes }) => {
                        const {
                          personnePiloteIds: pIds,
                          utilisateurPiloteIds: uIds,
                        } = splitPilotePersonnesAndUsers(personnes);
                        field.onChange(pIds);
                        setValue('utilisateurPiloteIds', uIds);
                      }}
                    />
                  )}
                />
              </Field>

              <Field small title={getFilterLabel('servicePiloteIds')}>
                <Controller
                  name="servicePiloteIds"
                  control={control}
                  render={({ field }) => (
                    <ServiceTagDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('servicePiloteIds')}
                      noneOption={getNoneOption('noServicePilote')}
                      onChange={({ values: services }) => {
                        field.onChange(services.map((s) => s.id));
                      }}
                    />
                  )}
                />
              </Field>

              <Field small title={getFilterLabel('structurePiloteIds')}>
                <Controller
                  name="structurePiloteIds"
                  control={control}
                  render={({ field }) => (
                    <StructureTagDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('structurePiloteIds')}
                      onChange={({ values }) => {
                        field.onChange(values.map((s) => s.id));
                      }}
                    />
                  )}
                />
              </Field>

              <Field small title={getFilterLabel('personneReferenteIds')}>
                <Controller
                  name="personneReferenteIds"
                  control={control}
                  render={({ field }) => (
                    <PersonneTagDropdown
                      small
                      values={referents}
                      placeholder={
                        appLabels.personneElueSelectOrCreatePlaceholder
                      }
                      disabled={
                        isReadonly('personneReferenteIds') ||
                        isReadonly('utilisateurReferentIds')
                      }
                      noneOption={getNoneOption('noReferent')}
                      onChange={({ personnes }) => {
                        const {
                          personneReferenteIds: pIds,
                          utilisateurReferentIds: uIds,
                        } = splitReferentPersonnesAndUsers(personnes);
                        field.onChange(pIds);
                        setValue('utilisateurReferentIds', uIds);
                      }}
                    />
                  )}
                />
              </Field>

              {isFilterVisible('instanceGouvernanceIds') && (
                <Field small title={getFilterLabel('instanceGouvernanceIds')}>
                  <Controller
                    name="instanceGouvernanceIds"
                    control={control}
                    render={({ field }) => (
                      <InstanceGouvernanceTagDropdown
                        small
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

              <Field small title={getFilterLabel('partenaireIds')}>
                <Controller
                  name="partenaireIds"
                  control={control}
                  render={({ field }) => (
                    <PartenaireTagDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('partenaireIds')}
                      onChange={({ values }) => {
                        field.onChange(values.map((p) => p.id));
                      }}
                    />
                  )}
                />
              </Field>

              <Field small title={getFilterLabel('cibles')}>
                <Controller
                  name="cibles"
                  control={control}
                  render={({ field }) => (
                    <CiblesDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('cibles')}
                      onChange={({ cibles }) => field.onChange(cibles)}
                    />
                  )}
                />
              </Field>
            </FilterGroup>

            <FilterGroup group="categorisation" {...groupProps}>
              <Field small title={getFilterLabel('thematiqueIds')}>
                <Controller
                  name="thematiqueIds"
                  control={control}
                  render={({ field }) => (
                    <ThematiquesDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('thematiqueIds')}
                      noneOption={getNoneOption('noThematique')}
                      onChange={field.onChange}
                    />
                  )}
                />
              </Field>

              {showsSecteursFilter && (
                <Field small title={getFilterLabel('secteursReglementaires')}>
                  <Controller
                    name="secteursReglementaires"
                    control={control}
                    render={({ field }) => (
                      <SecteursFilterDropdown
                        small
                        values={field.value ?? []}
                        disabled={isReadonly('secteursReglementaires')}
                        onChange={field.onChange}
                        dataTest="fiches.filtres.secteurs"
                      />
                    )}
                  />
                </Field>
              )}

              <Field small title={getFilterLabel('libreTagsIds')}>
                <Controller
                  name="libreTagsIds"
                  control={control}
                  render={({ field }) => (
                    <LibreTagDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('libreTagsIds')}
                      noneOption={getNoneOption('noTag')}
                      onChange={({ values }) => {
                        field.onChange(values.map((t) => t.id));
                      }}
                    />
                  )}
                />
              </Field>
            </FilterGroup>

            <FilterGroup group="budget" {...groupProps}>
              <SelectOptionFilter
                name="hasBudget"
                options={BUDGET_OPTIONS}
                control={control}
                disabled={isReadonly('hasBudget')}
              />

              <Field small title={getFilterLabel('financeurIds')}>
                <Controller
                  name="financeurIds"
                  control={control}
                  render={({ field }) => (
                    <FinanceurTagDropdown
                      small
                      values={field.value}
                      disabled={isReadonly('financeurIds')}
                      onChange={({ values: financeurs }) => {
                        field.onChange(financeurs.map((f) => f.id));
                      }}
                    />
                  )}
                />
              </Field>
            </FilterGroup>

            <FilterGroup group="indicateursEtMesures" {...groupProps}>
              <SelectOptionFilter
                name="hasIndicateurLies"
                options={INDICATEURS_OPTIONS}
                control={control}
                disabled={isReadonly('hasIndicateurLies')}
              />

              <SelectOptionFilter
                name="hasMesuresLiees"
                options={MESURES_LIEES_OPTIONS}
                control={control}
                disabled={isReadonly('hasMesuresLiees')}
              />
            </FilterGroup>

            {isNotesGroupVisible && (
              <FilterGroup group="notes" {...groupProps}>
                {isFilterVisible('notes') && (
                  <SelectOptionFilter
                    name="notes"
                    options={NOTES_OPTIONS}
                    control={control}
                    disabled={isReadonly('notes')}
                  />
                )}

                {isFilterVisible('anneesNotes') && (
                  <Field small title={getFilterLabel('anneesNotes')}>
                    <Controller
                      name="anneesNotes"
                      control={control}
                      render={({ field }) => (
                        <NoteYearsDropdown
                          small
                          values={field.value}
                          disabled={isReadonly('anneesNotes')}
                          onChange={(value: string[]) =>
                            field.onChange(value ?? EMPTY_ARRAY_VALUE)
                          }
                        />
                      )}
                    />
                  </Field>
                )}
              </FilterGroup>
            )}
          </div>
        </FiltersContainer>
      </form>
    </div>
  );
};
