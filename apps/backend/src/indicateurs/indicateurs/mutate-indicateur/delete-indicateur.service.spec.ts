import { NotFoundException } from '@nestjs/common';
import { AuthRole } from '@tet/backend/users/models/auth.models';
import { describe, expect, it, vi } from 'vitest';
import { DeleteIndicateurService } from './delete-indicateur.service';

describe('DeleteIndicateurService', () => {
  it('verrouille le graphe avant de supprimer une définition', async () => {
    const events: string[] = [];
    const tx = { name: 'tx' };
    const transactionManager = {
      executeSingle: vi.fn(
        (operation: (transaction: typeof tx) => Promise<unknown>) =>
          operation(tx)
      ),
    };
    const repository = {
      deleteIndicateurPerso: vi.fn(async () => {
        events.push('delete-indicateur');
        return true;
      }),
    };
    const permissionService = {
      assertAllowed: vi.fn().mockResolvedValue(undefined),
    };
    const indicateurLockRepository = {
      lockForIndicateurMutation: vi.fn(async () => {
        events.push('lock-graph');
      }),
    };
    const service = new DeleteIndicateurService(
      transactionManager as never,
      repository as never,
      permissionService as never,
      indicateurLockRepository as never
    );

    await expect(
      service.deleteIndicateurPerso({ indicateurId: 42, collectiviteId: 1 }, {
        id: '00000000-0000-0000-0000-000000000001',
        role: AuthRole.AUTHENTICATED,
      } as never)
    ).resolves.toBeUndefined();

    expect(events).toEqual(['lock-graph', 'delete-indicateur']);
    expect(
      indicateurLockRepository.lockForIndicateurMutation
    ).toHaveBeenCalledWith(tx);
    expect(repository.deleteIndicateurPerso).toHaveBeenCalledWith(
      { indicateurId: 42, collectiviteId: 1 },
      tx
    );
  });

  it('supprime les descendants avant le parent quand on demande de tout supprimer', async () => {
    const events: string[] = [];
    const tx = { name: 'tx' };
    const transactionManager = {
      executeSingle: vi.fn(
        (operation: (transaction: typeof tx) => Promise<unknown>) =>
          operation(tx)
      ),
    };
    const repository = {
      deleteDescendantsPerso: vi.fn(async () => {
        events.push('delete-descendants');
      }),
      deleteIndicateurPerso: vi.fn(async () => {
        events.push('delete-indicateur');
        return true;
      }),
    };
    const service = new DeleteIndicateurService(
      transactionManager as never,
      repository as never,
      { assertAllowed: vi.fn().mockResolvedValue(undefined) } as never,
      { lockForIndicateurMutation: vi.fn() } as never
    );

    await service.deleteIndicateurPerso(
      { indicateurId: 42, collectiviteId: 1, sousIndicateurs: 'supprimer' },
      { id: '00000000-0000-0000-0000-000000000001' } as never
    );

    expect(events).toEqual(['delete-descendants', 'delete-indicateur']);
    expect(repository.deleteDescendantsPerso).toHaveBeenCalledWith(
      { indicateurId: 42, collectiviteId: 1 },
      tx
    );
  });

  it("annule la transaction, donc la suppression des descendants, quand le parent n'est pas supprimable", async () => {
    const tx = {};
    const operationResults: unknown[] = [];
    const transactionManager = {
      executeSingle: vi.fn(
        async (operation: (t: typeof tx) => Promise<unknown>) => {
          const result = await operation(tx);
          operationResults.push(result);
          return result;
        }
      ),
    };
    const repository = {
      deleteDescendantsPerso: vi.fn().mockResolvedValue(undefined),
      deleteIndicateurPerso: vi.fn().mockResolvedValue(false),
    };
    const service = new DeleteIndicateurService(
      transactionManager as never,
      repository as never,
      { assertAllowed: vi.fn().mockResolvedValue(undefined) } as never,
      { lockForIndicateurMutation: vi.fn() } as never
    );

    await expect(
      service.deleteIndicateurPerso(
        { indicateurId: 42, collectiviteId: 1, sousIndicateurs: 'supprimer' },
        { id: '00000000-0000-0000-0000-000000000001' } as never
      )
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(operationResults).toEqual([{ success: false, error: 'NOT_FOUND' }]);
  });

  it('conserve les descendants par défaut', async () => {
    const tx = {};
    const repository = {
      deleteDescendantsPerso: vi.fn(),
      deleteIndicateurPerso: vi.fn().mockResolvedValue(true),
    };
    const service = new DeleteIndicateurService(
      {
        executeSingle: vi.fn((operation: (t: typeof tx) => Promise<unknown>) =>
          operation(tx)
        ),
      } as never,
      repository as never,
      { assertAllowed: vi.fn().mockResolvedValue(undefined) } as never,
      { lockForIndicateurMutation: vi.fn() } as never
    );

    await service.deleteIndicateurPerso(
      { indicateurId: 42, collectiviteId: 1, sousIndicateurs: 'conserver' },
      { id: '00000000-0000-0000-0000-000000000001' } as never
    );

    expect(repository.deleteDescendantsPerso).not.toHaveBeenCalled();
  });

  describe('listSousIndicateursBecomingAutonomous', () => {
    const user = {
      id: '00000000-0000-0000-0000-000000000001',
      role: AuthRole.AUTHENTICATED,
    } as never;

    const createService = ({ isAllowed }: { isAllowed: boolean }) => {
      const repository = {
        listSousIndicateurs: vi.fn(async () => [
          { id: 7, parentId: 42 },
          { id: 8, parentId: 42 },
        ]),
      };
      const permissionService = {
        isAllowed: vi
          .fn()
          .mockResolvedValue(
            isAllowed
              ? { success: true, data: undefined }
              : { success: false, error: 'FORBIDDEN' }
          ),
      };
      const service = new DeleteIndicateurService(
        {} as never,
        repository as never,
        permissionService as never,
        {} as never
      );
      return { service, repository };
    };

    it('renvoie les identifiants des sous-indicateurs du parent', async () => {
      const { service, repository } = createService({ isAllowed: true });

      await expect(
        service.listSousIndicateursBecomingAutonomous(
          { indicateurId: 42, collectiviteId: 1 },
          { user }
        )
      ).resolves.toEqual({ success: true, data: [7, 8] });

      expect(repository.listSousIndicateurs).toHaveBeenCalledWith(
        { parentId: 42, collectiviteId: 1 },
        undefined
      );
    });

    it('refuse sans le droit de supprimer et ne lit rien', async () => {
      const { service, repository } = createService({ isAllowed: false });

      await expect(
        service.listSousIndicateursBecomingAutonomous(
          { indicateurId: 42, collectiviteId: 1 },
          { user }
        )
      ).resolves.toEqual({ success: false, error: 'UNAUTHORIZED' });

      expect(repository.listSousIndicateurs).not.toHaveBeenCalled();
    });
  });
});
