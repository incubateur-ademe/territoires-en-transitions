import { describe, expect, it } from 'vitest';
import { startImpersonationInputSchema } from './impersonation.schema';

const isValidReason = (reason: string) =>
  startImpersonationInputSchema.safeParse({
    email: 'cible@example.com',
    reason,
  }).success;

describe('startImpersonationInputSchema', () => {
  it('compte le motif en caractères, comme la base, et non en unités UTF-16', () => {
    expect(isValidReason('🔥'.repeat(9))).toBe(false);
    expect(isValidReason('🔥'.repeat(10))).toBe(true);
    expect(isValidReason('🔥'.repeat(500))).toBe(true);
    expect(isValidReason('🔥'.repeat(501))).toBe(false);
  });

  it('compte le motif sans ses espaces de début et de fin', () => {
    expect(isValidReason(`  ${'a'.repeat(9)}  `)).toBe(false);
  });
});
