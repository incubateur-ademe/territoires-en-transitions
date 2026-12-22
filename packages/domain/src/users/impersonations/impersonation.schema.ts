import z from 'zod';

/** Session « se connecter en tant que » en cours, vue par le compte usurpé. */
export const userImpersonationSchema = z.object({
  sessionId: z.string(),
  impersonatorId: z.string(),
  expiresAt: z.string(),
});

export type UserImpersonation = z.infer<typeof userImpersonationSchema>;

/**
 * En-tête par lequel le navigateur annonce la session « en tant que » que la
 * page affiche (`sessionId`, ou `none` hors usurpation). Le backend refuse
 * toute requête dont l'en-tête ne correspond plus à la session effective.
 */
export const IMPERSONATION_SESSION_HEADER = 'x-impersonation-session-id';
export const NO_IMPERSONATION_SESSION = 'none';

/** Code d'erreur (`data.errorKey`) d'une requête partie d'une page périmée. */
export const IMPERSONATION_STATE_CHANGED_ERROR = 'IMPERSONATION_STATE_CHANGED';

export const startImpersonationInputSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(
      z.email({
        pattern: z.regexes.unicodeEmail,
        error: 'Adresse e-mail invalide',
      })
    ),
  reason: z
    .string()
    .trim()
    .min(10, 'Le motif doit faire au moins 10 caractères')
    .max(500, 'Le motif doit faire au plus 500 caractères'),
});

export type StartImpersonationInput = z.infer<
  typeof startImpersonationInputSchema
>;
