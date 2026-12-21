import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { getErrorMessage } from '@tet/domain/utils';
import { and, eq, gt, isNull, not, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { utilisateurSupportTable } from '../authorizations/roles/utilisateur-support.table';
import {
  AuthRole,
  AuthUser,
  AuthenticatedUser,
  isAuthenticatedUser,
} from '../models/auth.models';
import { dcpTable } from '../models/dcp.table';
import { impersonationSessionTable } from './impersonation-session.table';

const adminSupport = alias(utilisateurSupportTable, 'admin_support');
const targetSupport = alias(utilisateurSupportTable, 'target_support');

@Injectable()
export class ResolveImpersonationService {
  private readonly logger = new Logger(ResolveImpersonationService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Utilisateur effectif d'une requête : la cible d'une session « en tant
   * que » ouverte par `user`, sinon `user` lui-même. Toutes les conditions
   * sont revérifiées à chaque requête, en une seule lecture : la session de
   * connexion, l'expiration, le mode super-admin de l'admin et la cible.
   * Au moindre doute, y compris sur erreur, c'est l'identité réelle qui
   * l'emporte, jamais la cible.
   */
  async resolve(user: AuthUser): Promise<AuthUser> {
    const sessionId = user.jwtPayload.session_id;
    if (
      !isAuthenticatedUser(user) ||
      user.jwtPayload.client_id !== undefined ||
      user.jwtPayload.permissions !== undefined ||
      !sessionId
    ) {
      return user;
    }

    try {
      const [session] = await this.databaseService.db
        .select({
          id: impersonationSessionTable.id,
          targetUserId: impersonationSessionTable.targetUserId,
          expiresAt: impersonationSessionTable.expiresAt,
          targetEmail: dcpTable.email,
        })
        .from(impersonationSessionTable)
        .innerJoin(
          adminSupport,
          and(
            eq(adminSupport.userId, impersonationSessionTable.adminUserId),
            eq(adminSupport.isSupport, true),
            eq(adminSupport.isSuperAdminRoleEnabled, true)
          )
        )
        .innerJoin(
          dcpTable,
          and(
            eq(dcpTable.id, impersonationSessionTable.targetUserId),
            eq(dcpTable.deleted, false)
          )
        )
        .leftJoin(
          targetSupport,
          eq(targetSupport.userId, impersonationSessionTable.targetUserId)
        )
        .where(
          and(
            eq(impersonationSessionTable.adminUserId, user.id),
            eq(impersonationSessionTable.adminSessionId, sessionId),
            isNull(impersonationSessionTable.endedAt),
            gt(impersonationSessionTable.expiresAt, sql`now()`),
            not(sql`coalesce(${targetSupport.isSupport}, false)`)
          )
        )
        .limit(1);

      if (!session) {
        return user;
      }

      // Un utilisateur neuf, et non une copie du jeton de l'admin : aucun de
      // ses claims (session, fournisseur…) ne doit passer à la cible.
      const target: AuthenticatedUser = {
        id: session.targetUserId,
        role: AuthRole.AUTHENTICATED,
        isAnonymous: false,
        jwtPayload: {
          role: AuthRole.AUTHENTICATED,
          sub: session.targetUserId,
          email: session.targetEmail,
        },
        impersonation: {
          sessionId: session.id,
          impersonatorId: user.id,
          expiresAt: new Date(session.expiresAt).toISOString(),
        },
      };
      return target;
    } catch (error) {
      this.logger.error(
        `Lecture de la session « en tant que » de ${
          user.id
        } impossible : ${getErrorMessage(error)}`
      );
      return user;
    }
  }
}
