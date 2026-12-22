import { Option } from '@tet/ui';
import { useMemo } from 'react';

import { useListSousThematiques } from '@/app/shared/thematiques/use-list-sous-thematiques';

import { useListThematiques } from '@/app/shared/thematiques/use-list-thematiques';

import { SousThematique, Thematique } from '@tet/domain/shared';

export const useGetThematiqueOptions = (): {
  thematiqueOptions: Array<Option>;
  thematiqueListe: Thematique[];
} => {
  const { data: thematiqueListe = [] } = useListThematiques();
  return {
    thematiqueOptions: thematiqueListe.map((thematique) => ({
      value: thematique.id,
      label: thematique.nom,
    })),
    thematiqueListe,
  };
};

export const keepSousThematiquesOfThematiques = (
  sousThematiques: SousThematique[],
  thematiques: Thematique[]
): SousThematique[] => {
  const thematiqueIds = new Set(thematiques.map(({ id }) => id));
  return sousThematiques.filter(({ thematiqueId }) =>
    thematiqueIds.has(thematiqueId)
  );
};

export const useGetThematiqueAndSousThematiqueOptions = ({
  selectedThematiques,
}: {
  selectedThematiques: Thematique[];
}): {
  thematiqueOptions: Array<Option>;
  sousThematiqueOptions: Array<Option>;
  thematiqueListe: Thematique[];
  sousThematiqueListe: SousThematique[];
} => {
  const { thematiqueListe, thematiqueOptions } = useGetThematiqueOptions();
  const { data: sousThematiqueListe = [] } = useListSousThematiques();

  const sousThematiqueOptions = useMemo(
    () =>
      keepSousThematiquesOfThematiques(
        sousThematiqueListe,
        selectedThematiques
      ).map(({ id, nom }) => ({
        value: id,
        label: nom,
      })),
    [sousThematiqueListe, selectedThematiques]
  );

  return {
    sousThematiqueOptions,
    thematiqueOptions,
    thematiqueListe,
    sousThematiqueListe,
  };
};
