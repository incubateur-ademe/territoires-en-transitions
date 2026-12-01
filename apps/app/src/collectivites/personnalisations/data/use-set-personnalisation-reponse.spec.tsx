import {
  QueryClient,
  QueryClientProvider,
  QueryKey,
} from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { AppRouter, useTRPC } from '@tet/api';
import { QuestionWithChoices } from '@tet/domain/collectivites';
import { createTRPCClient } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { useSetPersonnalisationReponse } from './use-set-personnalisation-reponse';

vi.mock('@tet/api', () => ({ useTRPC: vi.fn() }));
vi.mock('@tet/api/collectivites', () => ({ useCollectiviteId: () => 1 }));

const question: QuestionWithChoices = {
  id: 'SPASER',
  type: 'binaire',
  formulation: 'La collectivité est-elle soumise au SPASER ?',
  description: '',
  version: '1',
  thematiqueId: null,
  ordonnancement: null,
  competenceCode: null,
  consignesJustification: null,
  exprVisible: null,
};

it('rafraîchit les parcours inactifs de la collectivité après une personnalisation, pour chaque étoile visée', async () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000 },
      mutations: { retry: false },
    },
  });
  let personnalisationSaved = false;
  const trpc = createTRPCOptionsProxy<AppRouter>({
    queryClient,
    client: createTRPCClient<AppRouter>({
      // Simule uniquement la réponse serveur, les clés tRPC et le cache sont réels.
      links: [
        () => () =>
          observable((observer) => {
            personnalisationSaved = true;
            observer.next({ result: { data: null } });
            observer.complete();
          }),
      ],
    }),
  });
  vi.mocked(useTRPC).mockReturnValue(trpc);

  queryClient.setQueryData(
    trpc.collectivites.personnalisations.listQuestionsReponses.queryKey({
      collectiviteId: 1,
    }),
    []
  );

  const initialParcours = {
    criteresAction: [{ actionId: 'eci_3.2.0', atteint: false }],
  };
  const parcoursKeys: QueryKey[] = [
    trpc.referentiels.labellisations.getParcours.queryKey({
      collectiviteId: 1,
      referentielId: 'eci',
    }),
    trpc.referentiels.labellisations.getParcours.queryKey({
      collectiviteId: 1,
      referentielId: 'eci',
      etoileVisee: 4,
    }),
    trpc.referentiels.labellisations.getParcours.queryKey({
      collectiviteId: 2,
      referentielId: 'eci',
    }),
  ];
  await Promise.all(
    parcoursKeys.map((queryKey) =>
      queryClient.fetchQuery({
        queryKey,
        queryFn: async () =>
          personnalisationSaved ? { criteresAction: [] } : initialParcours,
      })
    )
  );

  const { result, unmount } = renderHook(useSetPersonnalisationReponse, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });

  try {
    await act(async () => {
      result.current(question, false);
    });

    expect(parcoursKeys.map((key) => queryClient.getQueryData(key))).toEqual([
      { criteresAction: [] },
      { criteresAction: [] },
      initialParcours,
    ]);
  } finally {
    unmount();
    queryClient.clear();
  }
});
