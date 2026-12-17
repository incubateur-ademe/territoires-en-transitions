import { appLabels } from '@/app/labels/catalog';
import { NotesOption } from '@tet/domain/plans';
import {
  Filters,
  WITH,
  WITH_RECENT,
  WithOrWithoutFilterKeys,
  WithOrWithoutOptions,
  WITHOUT,
  WITHOUT_RECENT,
} from './types';

export const OPTIONS_PERIOD_TYPE: Array<{
  value: NonNullable<Filters['typePeriode']>;
  label: string;
}> = [
  { value: 'creation', label: appLabels.typePeriodeCreation },
  { value: 'modification', label: appLabels.typePeriodeModification },
  { value: 'debut', label: appLabels.typePeriodeDebut },
  { value: 'fin', label: appLabels.typePeriodeFin },
];

const NOTES_PROPERTIES: Record<
  NotesOption,
  { label: string; value: NotesOption }
> = {
  WITH: { label: appLabels.optionActionsAvecNotes, value: WITH },
  WITHOUT: { label: appLabels.optionActionsSansNotes, value: WITHOUT },
  WITH_RECENT: {
    label: appLabels.optionActionsAvecNotesRecentes,
    value: WITH_RECENT,
  },
  WITHOUT_RECENT: {
    label: appLabels.optionActionsSansNotesRecentes,
    value: WITHOUT_RECENT,
  },
};

export const NOTES_OPTIONS = Object.values(NOTES_PROPERTIES);

const withOrWithoutOptions = (
  withLabel: string,
  withoutLabel: string
): Array<{ label: string; value: WithOrWithoutOptions }> => [
  { label: withLabel, value: WITH },
  { label: withoutLabel, value: WITHOUT },
];

/** Options des filtres « avec / sans », par filtre */
export const WITH_OR_WITHOUT_FILTERS_OPTIONS: Record<
  WithOrWithoutFilterKeys,
  Array<{ label: string; value: WithOrWithoutOptions }>
> = {
  hasIndicateurLies: withOrWithoutOptions(
    appLabels.optionActionsAvecIndicateurs,
    appLabels.optionActionsSansIndicateurs
  ),
  hasMesuresLiees: withOrWithoutOptions(
    appLabels.optionAvecMesuresLiees,
    appLabels.optionSansMesuresLiees
  ),
  hasDocumentsLies: withOrWithoutOptions(
    appLabels.optionAvecDocumentsLies,
    appLabels.optionSansDocumentsLies
  ),
  hasDateDeFinPrevisionnelle: withOrWithoutOptions(
    appLabels.optionDateRenseignee,
    appLabels.optionDateNonRenseignee
  ),
  hasBudget: withOrWithoutOptions(
    appLabels.optionActionsAvecBudget,
    appLabels.optionActionsSansBudget
  ),
};
