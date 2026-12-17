'use client';

import { referentielToName } from '@/app/app/labels';
import { useResolveActionsByIds } from '@/app/referentiels/actions/use-resolve-actions-by-ids';
import { useCollectiviteId } from '@tet/api/collectivites';
import { ReferentielId } from '@tet/domain/referentiels';
import { BadgeFilters } from '@tet/ui';
import { useCallback, useMemo } from 'react';
import { useListPersonnalisationThematiques } from '../data/use-list-personnalisation-thematiques';
import { formatToPrintableFilters } from './format-to-printable-filters';
import { usePersonnalisationFilters } from './personnalisation-filters-context';
import type { PersonnalisationFilterKeys } from './personnalisation-filters.types';

const actionLabel = (action: {
  identifiant: string;
  nom: string;
  referentiel: string;
}): string => `${action.referentiel} ${action.identifiant} - ${action.nom}`;

export const PersonnalisationFilterBadges = () => {
  const collectiviteId = useCollectiviteId();
  const { data } = useListPersonnalisationThematiques(collectiviteId);
  const thematiques = data?.thematiques;
  const { filters, resetFilters, onDeleteFilterValue, onDeleteFilterCategory } =
    usePersonnalisationFilters();

  const { data: actionsFiltrees } = useResolveActionsByIds(filters.actionIds, {
    enabled: Boolean(filters.actionIds?.length),
  });

  const getValueLabel = useCallback(
    (key: PersonnalisationFilterKeys, value: string): string => {
      if (key === 'referentielIds') {
        return referentielToName[value as ReferentielId];
      }
      if (key === 'thematiqueIds') {
        return thematiques?.find((t) => t.id === value)?.nom ?? value;
      }
      if (key === 'actionIds') {
        const action = actionsFiltrees?.find((a) => a.actionId === value);
        return action ? actionLabel(action) : value;
      }
      return value;
    },
    [actionsFiltrees, thematiques]
  );

  const formattedFilterCategories = useMemo(
    () => formatToPrintableFilters(filters, {}, getValueLabel),
    [filters, getValueLabel]
  );

  if (formattedFilterCategories.length === 0) {
    return null;
  }

  return (
    <BadgeFilters<PersonnalisationFilterKeys>
      filterCategories={formattedFilterCategories}
      onDeleteFilterValue={({ categoryKey, valueToDelete }) => {
        const key = Array.isArray(categoryKey) ? categoryKey[0] : categoryKey;
        onDeleteFilterValue({ categoryKey: key, valueToDelete });
      }}
      onDeleteFilterCategory={(categoryKey) => {
        const key = Array.isArray(categoryKey) ? categoryKey[0] : categoryKey;
        onDeleteFilterCategory(key);
      }}
      onClearAllFilters={resetFilters}
    />
  );
};
