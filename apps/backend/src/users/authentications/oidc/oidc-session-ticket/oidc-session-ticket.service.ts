import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { OidcClaims, OidcProvider, oidcClaimsSchema } from '../oidc.models';

export const OIDC_TICKET_TTL_SECONDS = 15 * 60;

export type TicketOidcPayload = {
  provider: OidcProvider;
  claims: OidcClaims;
};

/**
 * Secret aléatoire posé en cookie httpOnly dans le navigateur qui a fait le
 * parcours OIDC ; le ticket n'en porte que l'empreinte. Sans lui, un ticket
 * transmis par lien à un tiers connecté ne peut pas lier l'identité de
 * l'émetteur au compte de ce tiers.
 */
export function generateTicketBinding(): string {
  return randomBytes(32).toString('base64url');
}

const hashBinding = (binding: string): Buffer =>
  createHash('sha256').update(binding).digest();

export const ticketOidcErrors = ['TICKET_INVALIDE', 'TICKET_EXPIRE'] as const;
export type TicketOidcError = (typeof ticketOidcErrors)[number];

/**
 * Ticket JWT signé : porte les claims OIDC vérifiés d'une
 * connexion sans correspondance (cas 3) entre le callback et la réponse de
 * l'utilisateur à la dialog de bienvenue. TTL 15 min. Aucune donnée n'est
 * créée tant que le ticket n'a pas été consommé.
 */
@Injectable()
export class OidcSessionTicketService {
  private readonly logger = new Logger(OidcSessionTicketService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configurationService: ConfigurationService
  ) {}

  signer(payload: TicketOidcPayload, binding?: string): string {
    const bnd = binding
      ? hashBinding(binding).toString('base64url')
      : undefined;
    return this.jwtService.sign(
      { ...payload, ...(bnd && { bnd }) },
      {
        secret: this.secret(),
        expiresIn: OIDC_TICKET_TTL_SECONDS,
      }
    );
  }

  /**
   * `binding` fourni : le ticket doit avoir été émis pour ce navigateur
   * (cf. `generateTicketBinding`), sinon `TICKET_INVALIDE`.
   */
  verifier(
    ticket: string,
    options?: { binding: string | undefined }
  ): Result<TicketOidcPayload, TicketOidcError> {
    try {
      const decoded = this.jwtService.verify<
        TicketOidcPayload & { iat: number; exp: number; bnd?: string }
      >(ticket, { secret: this.secret() });

      if (options && !this.isBoundTo(decoded.bnd, options.binding)) {
        this.logger.warn('Ticket OIDC présenté hors du navigateur émetteur');
        return failure('TICKET_INVALIDE');
      }

      const claims = oidcClaimsSchema.safeParse(decoded.claims);
      if (!claims.success || !decoded.provider) {
        this.logger.warn('Ticket OIDC décodé mais claims invalides');
        return failure('TICKET_INVALIDE');
      }

      return success({ provider: decoded.provider, claims: claims.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const expire = message.toLowerCase().includes('expired');
      this.logger.warn(
        `Ticket OIDC rejeté (${expire ? 'expiré' : 'invalide'})`
      );
      return failure(expire ? 'TICKET_EXPIRE' : 'TICKET_INVALIDE');
    }
  }

  private isBoundTo(
    expectedHash: string | undefined,
    binding: string | undefined
  ): boolean {
    if (!expectedHash || !binding) {
      return false;
    }
    const expected = Buffer.from(expectedHash, 'base64url');
    const actual = hashBinding(binding);
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  }

  private secret(): string {
    const secret = this.configurationService.get('OIDC_TICKET_SECRET');
    if (!secret) {
      throw new Error('OIDC_TICKET_SECRET manquant');
    }
    return secret;
  }
}
