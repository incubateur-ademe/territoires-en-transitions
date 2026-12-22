import { appLabels } from '@/app/labels/catalog';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUpdateEmail } from './use-update-email';

const { updateUser, impersonation } = vi.hoisted(() => ({
  updateUser: vi.fn(),
  impersonation: { active: false },
}));

vi.mock('@tet/api', () => ({
  useSupabase: () => ({ auth: { updateUser } }),
  useIsImpersonating: () => impersonation.active,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const renderUpdateEmail = () => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useUpdateEmail(), { wrapper });
  return { result, mutationCache: queryClient.getMutationCache() };
};

describe('useUpdateEmail', () => {
  beforeEach(() => {
    updateUser.mockReset().mockResolvedValue({ error: null });
    impersonation.active = false;
  });

  it("change l'email de la session GoTrue de l'utilisateur connecté", async () => {
    const { result } = renderUpdateEmail();

    result.current.handleUpdateEmail({ email: 'nouveau@exemple.fr' });

    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith({ email: 'nouveau@exemple.fr' })
    );
  });

  it("n'écrit pas dans GoTrue sous « en tant que » et signale la lecture seule", async () => {
    impersonation.active = true;
    const { result, mutationCache } = renderUpdateEmail();

    result.current.handleUpdateEmail({ email: 'nouveau@exemple.fr' });

    await waitFor(() =>
      expect(mutationCache.getAll()[0]?.state.status).toBe('error')
    );
    // Le toast des mutations traduit ce code en libellé de lecture seule.
    expect(mutationCache.getAll()[0].state.error).toMatchObject({
      data: { errorKey: 'IMPERSONATION_READ_ONLY' },
    });
    expect(appLabels.erreursApi.IMPERSONATION_READ_ONLY).toBe(
      appLabels.enTantQueErreurLectureSeule
    );
    expect(updateUser).not.toHaveBeenCalled();
  });
});
