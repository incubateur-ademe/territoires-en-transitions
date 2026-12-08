import { ContextStoreService } from '@tet/backend/utils/context/context.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { GetUserRolesAndPermissionsRepository } from './get-user-roles-and-permissions.repository';
import { GetUserRolesAndPermissionsService } from './get-user-roles-and-permissions.service';

function setup() {
  const repository = {
    getPlatformRoles: vi.fn().mockResolvedValue({
      isVerified: true,
      isSupport: false,
      isSuperAdminRoleEnabled: false,
      isAdeme: false,
      hasRoleTeteAdmin: false,
      hasRoleTeteAuditeur: false,
    }),
    getCollectiviteRoles: vi.fn().mockResolvedValue([]),
    getAuditRoles: vi.fn().mockResolvedValue([]),
  };
  const contextStore = new ContextStoreService();
  const service = new GetUserRolesAndPermissionsService(
    repository as unknown as GetUserRolesAndPermissionsRepository,
    contextStore
  );
  const inRequest = <T>(fn: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      const req = { baseUrl: '', path: '/', header: () => undefined };
      const res = { setHeader: () => undefined };
      const next: NextFunction = () => fn().then(resolve, reject);
      contextStore.withContext(
        req as unknown as Request,
        res as unknown as Response,
        next
      );
    });
  return { repository, service, inRequest };
}

describe('GetUserRolesAndPermissionsService', () => {
  it('lit les rôles une seule fois par requête et par utilisateur', async () => {
    const { repository, service, inRequest } = setup();

    await inRequest(() =>
      Promise.all([
        service.getUserRolesAndPermissions({ userId: 'a' }),
        service.getUserRolesAndPermissions({ userId: 'a' }),
        service.getUserRolesAndPermissions({ userId: 'b' }),
      ])
    );
    await inRequest(() => service.getUserRolesAndPermissions({ userId: 'a' }));

    expect(repository.getPlatformRoles).toHaveBeenCalledTimes(3);
  });

  it('partage la lecture entre transaction et hors transaction dans une requête', async () => {
    const { repository, service, inRequest } = setup();
    const tx = {} as Transaction;

    await inRequest(async () => {
      await service.getUserRolesAndPermissions({ userId: 'a', tx });
      await service.getUserRolesAndPermissions({ userId: 'a' });
    });

    expect(repository.getPlatformRoles).toHaveBeenCalledTimes(1);
    expect(repository.getPlatformRoles).toHaveBeenCalledWith('a', tx);
  });

  it('relit les rôles à chaque appel hors requête', async () => {
    const { repository, service } = setup();

    await service.getUserRolesAndPermissions({ userId: 'a' });
    await service.getUserRolesAndPermissions({ userId: 'a' });

    expect(repository.getPlatformRoles).toHaveBeenCalledTimes(2);
  });

  it('ne garde pas en cache une lecture en échec', async () => {
    const { repository, service, inRequest } = setup();
    repository.getPlatformRoles.mockRejectedValueOnce(new Error('db'));

    await inRequest(async () => {
      await expect(
        service.getUserRolesAndPermissions({ userId: 'a' })
      ).rejects.toThrow('db');
      await service.getUserRolesAndPermissions({ userId: 'a' });
    });

    expect(repository.getPlatformRoles).toHaveBeenCalledTimes(2);
  });
});
