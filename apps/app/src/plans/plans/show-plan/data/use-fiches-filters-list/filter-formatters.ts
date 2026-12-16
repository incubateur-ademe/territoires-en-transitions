import {
  EN_COURS_SANS_AVANCEMENT_LABEL,
  ListFichesRequestFilters,
  NON_MODIFIEE_DEPUIS_PLUS_D_UN_AN_LABEL,
  SANS_PILOTE_LABEL,
  SANS_PRIORITE_LABEL,
  SANS_REFERENT_LABEL,
  SANS_STATUT_LABEL,
} from '@tet/domain/plans';
import { Filters, FormFilters, QueryPayload } from './types';

export const toFilters = (filters: Filters): FormFilters => {
  const priorites = [
    ...(filters.priorites ?? []),
    ...(filters.noPriorite ? [SANS_PRIORITE_LABEL] : []),
  ];

  const statuts = [
    ...(filters.statuts ?? []),
    ...(filters.noStatut ? [SANS_STATUT_LABEL] : []),
  ];

  const referents = [
    ...(filters.referents ?? []),
    ...(filters.noReferent ? [SANS_REFERENT_LABEL] : []),
  ];

  const pilotes = [
    ...(filters.pilotes ?? []),
    ...(filters.noPilote ? [SANS_PILOTE_LABEL] : []),
  ];

  const suivi = [
    ...(filters.enCoursSansAvancement ? [EN_COURS_SANS_AVANCEMENT_LABEL] : []),
    ...(filters.notModifiedForOverAYear
      ? [NON_MODIFIEE_DEPUIS_PLUS_D_UN_AN_LABEL]
      : []),
  ];

  return {
    collectiviteId: filters.collectiviteId,
    axes: filters.axes ?? [],
    ...(priorites.length > 0 && { priorites }),
    ...(statuts.length > 0 && { statuts }),
    ...(referents.length > 0 && { referents }),
    ...(pilotes.length > 0 && { pilotes }),
    ...(suivi.length > 0 && { suivi }),
    ...(filters.withSousActionsMatches && { withSousActionsMatches: true }),
    ...(filters.axeIds &&
      filters.axeIds.length > 0 && { axeIds: filters.axeIds }),
    ...(filters.secteursReglementaires &&
      filters.secteursReglementaires.length > 0 && {
        secteursReglementaires: filters.secteursReglementaires,
      }),
  };
};

export const splitReferentsAndPilotesIds = (filters: FormFilters): Filters => {
  const {
    collectiviteId,
    axes,
    priorites,
    statuts,
    referents,
    pilotes,
    suivi,
    withSousActionsMatches,
    axeIds,
    secteursReglementaires,
  } = filters;

  const withNoPriorite = priorites?.includes(SANS_PRIORITE_LABEL);
  const prioritesValues = priorites?.filter((p) => p !== SANS_PRIORITE_LABEL);

  const withNoStatus = statuts?.includes(SANS_STATUT_LABEL);
  const statutsValues = statuts?.filter((s) => s !== SANS_STATUT_LABEL);
  const withNoReferent = referents?.includes(SANS_REFERENT_LABEL);
  const referentsValues = referents?.filter((r) => r !== SANS_REFERENT_LABEL);

  const withNoPilote = pilotes?.includes(SANS_PILOTE_LABEL);
  const pilotesValues = pilotes?.filter((p) => p !== SANS_PILOTE_LABEL);

  return {
    collectiviteId,
    ...(axes.length > 0 && { axes }),
    ...(prioritesValues &&
      prioritesValues.length > 0 && {
        priorites: prioritesValues,
      }),
    ...(withNoPriorite && { noPriorite: true }),
    ...(statutsValues &&
      statutsValues.length > 0 && {
        statuts: statutsValues,
      }),
    ...(withNoStatus && { noStatut: true }),
    ...(referentsValues &&
      referentsValues.length > 0 && {
        referents: referentsValues,
      }),
    ...(withNoReferent && { noReferent: true }),
    ...(pilotesValues &&
      pilotesValues.length > 0 && { pilotes: pilotesValues }),
    ...(withNoPilote && { noPilote: true }),
    ...(suivi?.includes(EN_COURS_SANS_AVANCEMENT_LABEL) && {
      enCoursSansAvancement: true,
    }),
    ...(suivi?.includes(NON_MODIFIEE_DEPUIS_PLUS_D_UN_AN_LABEL) && {
      notModifiedForOverAYear: true,
    }),
    ...(withSousActionsMatches && { withSousActionsMatches: true }),
    ...(axeIds && axeIds.length > 0 && { axeIds }),
    ...(secteursReglementaires &&
      secteursReglementaires.length > 0 && { secteursReglementaires }),
  };
};

export const toQueryPayload = (filters: Filters): QueryPayload => {
  // les axes choisis sont envoyés à part, avec leurs sous-axes (`withSousAxes`)
  const { collectiviteId, axes, axeIds, referents, pilotes, ...rest } = filters;
  return {
    ...rest,
    utilisateurReferentIds: filters.referents?.filter((r) => r.includes('-')),
    personneReferenteIds: filters.referents
      ?.filter((r) => !r.includes('-'))
      .map(Number),
    noReferent: filters.noReferent,

    utilisateurPiloteIds: filters.pilotes?.filter((p) => p.includes('-')),
    personnePiloteIds: filters.pilotes
      ?.filter((p) => !p.includes('-'))
      .map(Number),
  };
};

/**
 * Filtres envoyés à `listFiches` pour la vue d'un plan : les axes choisis
 * (limités à ceux du plan, l'URL pouvant en porter d'autres) restreignent la
 * liste à leurs fiches et à celles de leurs sous-axes ; sinon, toutes les
 * fiches du plan.
 */
export const toPlanQueryFilters = (
  filters: Filters,
  planAxeIds: number[]
): ListFichesRequestFilters => {
  const axeIds = (filters.axeIds ?? []).filter((id) =>
    planAxeIds.includes(id)
  );
  return {
    ...toQueryPayload(filters),
    ...(axeIds.length > 0
      ? { axesId: axeIds, withSousAxes: true }
      : { axesId: planAxeIds }),
  };
};
