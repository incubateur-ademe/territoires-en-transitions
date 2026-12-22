import { describe, expect, test } from 'vitest';
import {
  AuthJwtPayload,
  AuthRole,
  isHumanSession,
  jwtToUser,
} from './auth.models';

const humanPayload: AuthJwtPayload = {
  role: AuthRole.AUTHENTICATED,
  sub: 'b6b8e4b6-0b5e-4f0a-9a4e-0b5e4f0a9a4e',
  is_anonymous: false,
};

describe('isHumanSession', () => {
  test.each([
    { session: 'utilisateur connecté', payload: humanPayload, expected: true },
    {
      session: "clé d'API",
      payload: { ...humanPayload, client_id: 'cle-api-test' },
      expected: false,
    },
    {
      session: "jeton restreint à une liste d'opérations",
      payload: { ...humanPayload, permissions: ['users.delete'] },
      expected: false,
    },
    {
      session: 'service role',
      payload: { role: AuthRole.SERVICE_ROLE, is_anonymous: true },
      expected: false,
    },
    {
      session: 'visiteur anonyme',
      payload: { role: AuthRole.ANON, is_anonymous: true },
      expected: false,
    },
  ] satisfies { session: string; payload: AuthJwtPayload; expected: boolean }[])(
    '$session → $expected',
    ({ payload, expected }) => {
      expect(isHumanSession(jwtToUser(payload))).toBe(expected);
    }
  );
});
