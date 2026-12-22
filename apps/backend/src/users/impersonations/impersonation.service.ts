import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { StartImpersonationInput } from '@tet/domain/users';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { utilisateurSupportTable } from '../authorizations/roles/utilisateur-support.table';
import { PermissionService } from '../authorizations/permission.service';
import { AuthenticatedUser } from '../models/auth.models';
import { dcpTable } from '../models/dcp.table';
import { ImpersonationError } from './impersonation.errors';
import { impersonationSessionTable } from './impersonation-session.table';

/**
 * Durée fixe, sans prolongation : pour continuer, l'admin rouvre une session
 * avec un nouveau motif.
 */
export const IMPERSONATION_DURATION_MINUTES = 30;

@Injectable()
export class ImpersonationService {
  private readonly logger = new Logger(ImpersonationService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly transactionManager: TransactionManager,
    private readonly permissionService: PermissionService
  ) {}

  async start(
    {
      email,
      reason,
      clientIp,
    }: StartImpersonationInput & { clientIp?: string },
    { user }: { user: AuthenticatedUser }
  ): Promise<Result<{ expiresAt: string }, ImpersonationError>> {
    if (!(await this.permissionService.hasSuperAdminRole(user))) {
      return failure('UNAUTHORIZED');
    }

    const adminSessionId = user.jwtPayload.session_id;
    if (!adminSessionId) {
      return failure('IMPERSONATION_SESSION_ID_MISSING');
    }

    const [target] = await this.databaseService.db
      .select({
        id: dcpTable.id,
        isSupport: sql<boolean>`coalesce(${utilisateurSupportTable.isSupport}, false)`,
      })
      .from(dcpTable)
      .leftJoin(
        utilisateurSupportTable,
        eq(utilisateurSupportTable.userId, dcpTable.id)
      )
      .where(
        and(
          sql`lower(${dcpTable.email}) = ${email}`,
          eq(dcpTable.deleted, false)
        )
      )
      .limit(1);

    if (!target) {
      return failure('IMPERSONATION_TARGET_NOT_FOUND');
    }
    if (target.id === user.id) {
      return failure('IMPERSONATION_TARGET_IS_SELF');
    }
    // Un compte support verrait ses droits élevés : on ne l'usurpe jamais.
    if (target.isSupport) {
      return failure('IMPERSONATION_TARGET_IS_SUPPORT');
    }

    const result = await this.transactionManager.executeSingle<
      { id: string; expiresAt: string },
      ImpersonationError
    >(async (tx) => {
      // Une usurpation par session de connexion, comme le veut l'index unique
      // `impersonation_session_active_idx` : il fait aussi échouer le second
      // de deux démarrages concurrents.
      await tx
        .update(impersonationSessionTable)
        .set({ endedAt: sql`now()` })
        .where(
          and(
            eq(impersonationSessionTable.adminUserId, user.id),
            eq(impersonationSessionTable.adminSessionId, adminSessionId),
            isNull(impersonationSessionTable.endedAt)
          )
        );

      const [session] = await tx
        .insert(impersonationSessionTable)
        .values({
          adminUserId: user.id,
          targetUserId: target.id,
          adminSessionId,
          reason,
          clientIp,
          expiresAt: sql`now() + make_interval(mins => ${IMPERSONATION_DURATION_MINUTES})`,
        })
        .returning({
          id: impersonationSessionTable.id,
          expiresAt: impersonationSessionTable.expiresAt,
        });

      return success(session);
    });

    if (!result.success) {
      return result;
    }

    this.logger.log(
      `Session « en tant que » ${result.data.id} ouverte par ${user.id} sur ${target.id}`
    );
    return success({
      expiresAt: new Date(result.data.expiresAt).toISOString(),
    });
  }

  async stop({
    user,
  }: {
    user: AuthenticatedUser;
  }): Promise<Result<void, ImpersonationError>> {
    // Sans usurpation résolue, on ferme quand même la session ouverte de cette
    // session de connexion : une lecture en échec du résolveur l'aurait
    // laissée ouverte, prête à revenir à la lecture suivante.
    const adminSessionId = user.jwtPayload.session_id;
    const session = user.impersonation
      ? and(
          eq(impersonationSessionTable.id, user.impersonation.sessionId),
          eq(
            impersonationSessionTable.adminUserId,
            user.impersonation.impersonatorId
          )
        )
      : adminSessionId &&
        and(
          eq(impersonationSessionTable.adminUserId, user.id),
          eq(impersonationSessionTable.adminSessionId, adminSessionId)
        );
    if (!session) {
      return success(undefined);
    }

    const closed = await this.databaseService.db
      .update(impersonationSessionTable)
      .set({ endedAt: sql`now()` })
      .where(and(session, isNull(impersonationSessionTable.endedAt)))
      .returning({
        id: impersonationSessionTable.id,
        adminUserId: impersonationSessionTable.adminUserId,
      });

    for (const { id, adminUserId } of closed) {
      this.logger.log(
        `Session « en tant que » ${id} fermée par ${adminUserId}`
      );
    }
    return success(undefined);
  }
}
