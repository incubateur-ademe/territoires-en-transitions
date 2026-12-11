'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import {
  collectivitePcaetObligationValues,
  pcaetStatutInstructionValues,
  STATUTS_INSTRUCTION_PAR_DEFAUT,
  type CollectivitePcaetObligation,
  type PcaetStatutInstruction,
} from '@tet/domain/demarches';
import {
  parseAsArrayOf,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from 'nuqs';
import { useEffect } from 'react';

const SORT_VALUES = [
  'priorite',
  'echeance',
  'dateSaisine',
  'dateAdoption',
  'collectivite',
  'pilote',
  'statut',
] as const;
const DIRECTION_VALUES = ['asc', 'desc'] as const;

export type TriDossiers = (typeof SORT_VALUES)[number];
/** La priorité, tri par défaut, n'est celui d'aucune colonne. */
export type ColonneTriable = Exclude<TriDossiers, 'priorite'>;
export type DirectionTri = (typeof DIRECTION_VALUES)[number];

const LIMIT = 25;

const parsers = {
  page: parseAsInteger.withDefault(1),
  // Voir le défaut serveur : les dossiers en instruction en tête.
  sort: parseAsStringLiteral(SORT_VALUES).withDefault('priorite'),
  direction: parseAsStringLiteral(DIRECTION_VALUES).withDefault('desc'),
  /**
   * Le défaut vient du domaine, comme côté serveur : l'URL sans paramètre et
   * la requête sans filtre doivent montrer la même chose.
   */
  statuts: parseAsArrayOf(
    parseAsStringLiteral(pcaetStatutInstructionValues)
  ).withDefault([...STATUTS_INSTRUCTION_PAR_DEFAUT]),
  obligations: parseAsArrayOf(
    parseAsStringLiteral(collectivitePcaetObligationValues)
  ).withDefault([]),
  regions: parseAsArrayOf(parseAsString).withDefault([]),
  departements: parseAsArrayOf(parseAsString).withDefault([]),
  /** Les collectivités choisies parmi les suggestions de recherche. */
  collectivites: parseAsArrayOf(parseAsInteger).withDefault([]),
  recherche: parseAsString.withDefault(''),
};

/**
 * La sélection de statuts est-elle celle que l'écran propose de lui-même ?
 *
 * Ce défaut n'est pas un choix de l'agent : le badge du filtre ne doit pas
 * l'annoncer à quelqu'un qui vient d'arriver.
 */
const estDefautStatuts = (statuts: PcaetStatutInstruction[]): boolean =>
  statuts.length === STATUTS_INSTRUCTION_PAR_DEFAUT.length &&
  STATUTS_INSTRUCTION_PAR_DEFAUT.every((statut) => statuts.includes(statut));

/**
 * Ce que chaque filtre retient, défaut mis à part : le nombre que porte son
 * badge.
 *
 * Une liste vide ne compte pas — c'est l'absence de filtre, ce que dit
 * « Désélectionner les options ». Le défaut de statuts ne compte pas non plus,
 * pour la même raison : personne ne l'a posé.
 */
export type NbFiltresActifs = {
  statuts: number;
  obligations: number;
  regions: number;
  departements: number;
};

export type DossiersInstructionSelection = ReturnType<
  typeof useListDossiersInstruction
>['selection'];

export const useListDossiersInstruction = (serviceId: number) => {
  const trpc = useTRPC();

  const [
    {
      page,
      sort,
      direction,
      statuts,
      obligations,
      regions,
      departements,
      collectivites,
      recherche,
    },
    setParams,
  ] = useQueryStates(parsers, {
    urlKeys: {
      page: '$p',
      sort: '$s',
      direction: '$d',
      statuts: '$st',
      obligations: '$ob',
      regions: '$rg',
      departements: '$dp',
      collectivites: '$c',
      recherche: '$q',
    },
    // Un tri, une page ou un filtre ne sont pas des étapes de navigation :
    // les empiler obligerait à autant de retours en arrière pour quitter
    // l'écran.
    history: 'replace',
  });

  /**
   * Ce qui choisit et ordonne les lignes, pagination exceptée : ce que reprend
   * l'export des dossiers, pour exporter ce que l'agent voit.
   */
  const selection = {
    collectiviteId: serviceId,
    sort,
    direction,
    statuts,
    // Un filtre vide n'est pas un filtre : l'omettre laisse le serveur
    // répondre pour tout le périmètre.
    obligations: obligations.length > 0 ? obligations : undefined,
    regionCodes: regions.length > 0 ? regions : undefined,
    departementCodes: departements.length > 0 ? departements : undefined,
    collectiviteIds: collectivites.length > 0 ? collectivites : undefined,
    // Le serveur refuse une recherche vide une fois rognée.
    recherche: recherche.trim() || undefined,
  };

  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery(
    trpc.demarches.pcaet.listDossiersInstruction.queryOptions(
      { ...selection, page, limit: LIMIT },
      {
        /**
         * Garder la page précédente le temps du rechargement.
         *
         * Sans cela, chaque filtre coché vide `data`, l'écran repasse par son
         * chargement et démonte le tableau — donc le menu de filtre qu'on est en
         * train d'utiliser se referme, et cocher deux statuts d'affilée devient
         * impossible. La pagination clignotait de la même façon.
         */
        placeholderData: keepPreviousData,
      }
    )
  );

  /**
   * Une page hors plage — un lien partagé, un filtre resserré depuis la page 4 —
   * ne doit pas laisser l'écran sur un tableau vide expliqué par « aucun dossier
   * ne correspond à ces filtres » pendant que la pagination en annonce deux. Le
   * serveur ramène déjà à la dernière page garnie : l'URL le suit, sinon elle
   * mentirait sur ce qui est affiché.
   */
  const nbPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : null;
  useEffect(() => {
    if (nbPages !== null && page > nbPages) {
      setParams({ page: nbPages });
    }
  }, [nbPages, page, setParams]);

  const trierPar = (colonne: ColonneTriable) =>
    setParams({
      sort: colonne,
      direction: sort === colonne && direction === 'asc' ? 'desc' : 'asc',
      page: 1,
    });

  /** Tout changement de filtre ramène à la première page. */
  const setFiltres = (filtres: {
    statuts?: PcaetStatutInstruction[];
    obligations?: CollectivitePcaetObligation[];
    regions?: string[];
    departements?: string[];
    collectivites?: number[];
  }) => setParams({ ...filtres, page: 1 });

  const setRecherche = (nouvelle: string) =>
    setParams({ recherche: nouvelle.trim() ? nouvelle : null, page: 1 });

  const reinitialiserFiltres = () =>
    setParams({
      statuts: null,
      obligations: null,
      regions: null,
      departements: null,
      collectivites: null,
      recherche: null,
      page: 1,
    });

  return {
    data,
    /** `data` est celle des paramètres précédents, le temps du rechargement. */
    isPlaceholderData,
    isLoading,
    isError,
    refetch,
    page: nbPages === null ? page : Math.min(page, nbPages),
    limit: LIMIT,
    sort,
    direction,
    filtres: { statuts, obligations, regions, departements, collectivites },
    selection,
    nbFiltresActifs: {
      statuts: estDefautStatuts(statuts) ? 0 : statuts.length,
      obligations: obligations.length,
      regions: regions.length,
      departements: departements.length,
    } satisfies NbFiltresActifs,
    setFiltres,
    recherche,
    setRecherche,
    reinitialiserFiltres,
    setPage: (nouvellePage: number) => setParams({ page: nouvellePage }),
    trierPar,
  };
};
