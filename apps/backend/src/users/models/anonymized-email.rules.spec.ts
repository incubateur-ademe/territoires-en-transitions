import { describe, expect, test } from 'vitest';
import { isAnonymizedEmail, toAnonymizedEmail } from './anonymized-email.rules';

const userId = '7b1d3c52-9f4e-4c1a-8f0e-2a6b5d9c8e71';

describe('toAnonymizedEmail', () => {
  test("dérive une adresse unique et non routable de l'identifiant du compte", () => {
    expect(toAnonymizedEmail(userId)).toBe(
      'supprime-7b1d3c52-9f4e-4c1a-8f0e-2a6b5d9c8e71@supprime.invalid'
    );
  });
});

describe('isAnonymizedEmail', () => {
  test("reconnaît l'adresse anonymisée d'un compte supprimé, quelle que soit sa casse", () => {
    expect({
      anonymized: isAnonymizedEmail(toAnonymizedEmail(userId)),
      uppercased: isAnonymizedEmail(toAnonymizedEmail(userId).toUpperCase()),
      realAddress: isAnonymizedEmail('camille@collectivite.fr'),
      lookalikeDomain: isAnonymizedEmail('camille@supprime.invalid.fr'),
    }).toEqual({
      anonymized: true,
      uppercased: true,
      realAddress: false,
      lookalikeDomain: false,
    });
  });
});
