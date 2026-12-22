import { describe, expect, test } from 'vitest';
import { toAnonymizedEmail, toDeletionLogEntry } from './delete-user.rules';

const userId = '7b1d3c52-9f4e-4c1a-8f0e-2a6b5d9c8e71';
const supportId = '0c9e8f7a-6b5d-4c3b-a291-8f7e6d5c4b3a';

describe('toAnonymizedEmail', () => {
  test("dérive une adresse unique et non routable de l'identifiant du compte", () => {
    expect(toAnonymizedEmail(userId)).toBe(
      'supprime-7b1d3c52-9f4e-4c1a-8f0e-2a6b5d9c8e71@supprime.invalid'
    );
  });
});

describe('toDeletionLogEntry', () => {
  test('le compte effacé est son propre demandeur', () => {
    expect(toDeletionLogEntry({ userId, origin: 'self' })).toEqual({
      origin: 'self',
      requestedBy: userId,
    });
  });

  test("l'agent support est le demandeur", () => {
    expect(
      toDeletionLogEntry({ userId, origin: 'support', requestedBy: supportId })
    ).toEqual({ origin: 'support', requestedBy: supportId });
  });

  test("un agent support qui efface son propre compte en est l'origine", () => {
    expect(
      toDeletionLogEntry({ userId, origin: 'support', requestedBy: userId })
    ).toEqual({ origin: 'self', requestedBy: userId });
  });

  test("l'inactivité n'a pas de demandeur", () => {
    expect(toDeletionLogEntry({ userId, origin: 'inactivity' })).toEqual({
      origin: 'inactivity',
      requestedBy: null,
    });
  });
});
