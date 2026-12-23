import { appLabels } from '@/app/labels/catalog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RouterInput, RouterOutput, useTRPC } from '@tet/api';
import { useCollectiviteId } from '@tet/api/collectivites';
import { useState } from 'react';
import { useListPersonneTags } from '../../use-list-personne-tags';

type Personnes = RouterInput['collectivites']['tags']['personnes'];
export type Source = Personnes['listRattachements']['source'];
export type Mutation = Personnes['mutateRattachements'];
export type Rattachement =
  RouterOutput['collectivites']['tags']['personnes']['listRattachements'][number];

export function useAnciensMembres() {
  const trpc = useTRPC();
  const collectiviteId = useCollectiviteId();
  return useQuery(
    trpc.collectivites.tags.personnes.listAnciensMembres.queryOptions({
      collectiviteId,
    })
  );
}

export function useRattachements(source: Source) {
  const trpc = useTRPC();
  const collectiviteId = useCollectiviteId();
  return useQuery(
    trpc.collectivites.tags.personnes.listRattachements.queryOptions(
      { collectiviteId, source },
      {
        enabled: 'userId' in source || source.tagIds.length > 0,
        gcTime: 0,
        staleTime: 0,
      }
    )
  );
}

export function useTagPreview(tagIds: number[]) {
  const query = useRattachements({ tagIds });
  const source = tagIds.join(',');
  const [preview, setPreview] = useState<{ source: string; keys: string[] }>();
  const current =
    source && query.isSuccess && !query.isFetching
      ? { source, keys: query.data.map((item) => item.key).sort() }
      : undefined;
  // Seul un changement de sélection ou une validation explicite remplace l'aperçu.
  if (preview?.source !== source && (preview || current)) setPreview(current);
  const changed =
    current &&
    preview &&
    (current.keys.length !== preview.keys.length ||
      current.keys.some((key, index) => key !== preview.keys[index]));
  return {
    query,
    keys: current && !changed ? preview?.keys : undefined,
    onReview: changed ? () => setPreview(current) : undefined,
  };
}

export function useTagsToReplace(tagIds: number[]) {
  const tags = useListPersonneTags();
  const preview = useTagPreview(tagIds);
  const options = (tags.data ?? [])
    .filter((tag) => !tag.invitationId)
    .map((tag) => ({ value: tag.tagId, label: tag.tagNom }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  const available = new Set(options.map((option) => option.value));
  const unavailable = tags.isSuccess
    ? tagIds.filter((id) => !available.has(id))
    : [];
  return {
    tags,
    tagIds,
    options,
    unavailable,
    preview,
    keys:
      tags.isSuccess && !tags.isFetching && !unavailable.length
        ? preview.keys
        : undefined,
  };
}

export function useRefreshPersonnes() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        trpc.collectivites.tags.personnes.list.pathKey(),
        trpc.collectivites.tags.personnes.listAnciensMembres.pathKey(),
        trpc.collectivites.tags.list.pathKey(),
        trpc.collectivites.personnes.list.pathKey(),
        trpc.plans.pathKey(),
        trpc.indicateurs.indicateurs.pathKey(),
        trpc.referentiels.actions.pathKey(),
        trpc.demarches.pcaet.pathKey(),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    );
}

export function useMutateRattachements() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = useRefreshPersonnes();
  return useMutation(
    trpc.collectivites.tags.personnes.mutateRattachements.mutationOptions({
      onSuccess: async (_, input) => {
        await refresh();
        if (input.operation === 'transfer') {
          await queryClient.invalidateQueries({
            queryKey:
              trpc.collectivites.tags.personnes.listRattachements.pathKey(),
          });
        } else if (input.operation === 'merge' && 'userId' in input.target) {
          await queryClient.invalidateQueries({
            queryKey:
              trpc.collectivites.tags.personnes.listRattachements.queryKey({
                collectiviteId: input.collectiviteId,
                source: input.target,
              }),
          });
        }
      },
      onError: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.collectivites.tags.personnes.pathKey(),
        }),
      meta: {
        success: appLabels.personnesPilotesModification,
        error: appLabels.personnesPilotesEchec,
      },
    })
  );
}
