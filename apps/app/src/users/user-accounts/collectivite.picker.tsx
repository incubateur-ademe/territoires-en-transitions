import { appLabels } from '@/app/labels/catalog';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { Badge, Select } from '@tet/ui';
import { useState } from 'react';

export type PickedCollectivite = {
  id: number;
  nom: string;
  isActivated: boolean;
};

const CollectiviteItem = ({
  collectivite,
}: {
  collectivite: PickedCollectivite;
}) => (
  <span className="flex items-center gap-2">
    <span>{collectivite.nom}</span>
    <span className="text-xs text-grey-7">
      {appLabels.comptesAdminCollectiviteId(collectivite.id)}
    </span>
    <Badge
      size="xs"
      variant={collectivite.isActivated ? 'success' : 'grey'}
      title={
        collectivite.isActivated
          ? appLabels.comptesAdminCollectiviteActivee
          : appLabels.comptesAdminCollectiviteNonActivee
      }
    />
  </span>
);

/**
 * Recherche une collectivité par son nom ; chaque résultat montre son id et si
 * elle est activée, ce que le support vérifie avant de rattacher.
 */
export const CollectivitePicker = ({
  value,
  onChange,
  dataTest,
}: {
  value: PickedCollectivite | null;
  onChange: (collectivite: PickedCollectivite | null) => void;
  dataTest: string;
}) => {
  const trpc = useTRPC();
  const [search, setSearch] = useState('');
  const { data, isFetching } = useQuery({
    ...trpc.collectivites.collectivites.list.queryOptions({
      text: search,
      limit: 20,
    }),
    placeholderData: keepPreviousData,
  });

  const found: PickedCollectivite[] = (data ?? []).map((c) => ({
    id: c.id,
    nom: c.nom ?? '',
    isActivated: c.isActivated,
  }));
  // La sélection reste affichée quand une autre recherche ne la renvoie plus.
  const collectivites =
    value && !found.some((c) => c.id === value.id) ? [value, ...found] : found;
  const byId = new Map(collectivites.map((c) => [c.id, c]));

  return (
    <Select
      dataTest={dataTest}
      placeholder={appLabels.comptesAdminRechercheCollectivitePlaceholder}
      isSearcheable
      debounce={300}
      onSearch={setSearch}
      isLoading={isFetching}
      options={collectivites.map((c) => ({ value: c.id, label: c.nom }))}
      values={value?.id}
      onChange={(id) =>
        onChange(id === undefined ? null : byId.get(Number(id)) ?? null)
      }
      custom={{
        renderOptionItem: (option) => {
          const collectivite = byId.get(Number(option.value));
          return collectivite ? (
            <CollectiviteItem collectivite={collectivite} />
          ) : (
            <span>{option.label}</span>
          );
        },
      }}
    />
  );
};
