import type { CaptureResult } from 'posthog-js';
import { describe, expect, it } from 'vitest';
import {
  redactSensitiveUrl,
  redactSensitiveUrlsBeforeSend,
} from './redact-sensitive-urls';

describe('redactSensitiveUrl', () => {
  it("masque l'OTP et l'email d'un lien de connexion", () => {
    expect(
      redactSensitiveUrl(
        'https://app.example/login?view=verify&email=a%40b.fr&otp=123456'
      )
    ).toBe('https://app.example/login?view=verify&email=redacted&otp=redacted');
  });

  it('masque le ticket OIDC', () => {
    expect(
      redactSensitiveUrl('https://app.example/auth/proconnect?ticket=abc.def')
    ).toBe('https://app.example/auth/proconnect?ticket=redacted');
  });

  it('masque les jetons déposés dans le fragment, même encodés', () => {
    expect(
      redactSensitiveUrl(
        'https://app.example/#access_token=a%2Bb%3D&refresh_token=def&type=recovery'
      )
    ).toBe(
      'https://app.example/#access_token=redacted&refresh_token=redacted&type=recovery'
    );
  });

  it("masque le jeton d'invitation porté par le chemin", () => {
    expect(
      redactSensitiveUrl(
        'https://app.example/invitation/550e8400-e29b-41d4-a716-446655440000'
      )
    ).toBe('https://app.example/invitation/redacted');
  });

  it('masque les secrets des URL imbriquées dans redirect_to', () => {
    const url = new URL('https://app.example/signup');
    url.searchParams.set('email', 'a@b.fr');
    url.searchParams.set(
      'redirect_to',
      '/auth/proconnect/confirmer-session?ticket=abc&next=/invitation/xyz'
    );

    const redacted = new URL(redactSensitiveUrl(url.href));

    expect(redacted.searchParams.get('email')).toBe('redacted');
    expect(redacted.searchParams.get('redirect_to')).toBe(
      '/auth/proconnect/confirmer-session?ticket=redacted&next=%2Finvitation%2Fredacted'
    );
  });

  it('masque aussi un chemin relatif', () => {
    expect(redactSensitiveUrl('/login?otp=1')).toBe('/login?otp=redacted');
  });

  it('laisse intactes les URL sans secret', () => {
    const url =
      'https://app.example/collectivite/1/plans?tab=fiches&redirect_to=%2Fcollectivite%2F1#section';
    expect(redactSensitiveUrl(url)).toBe(url);
  });

  it("laisse intacte une valeur qui n'est pas une URL", () => {
    expect(redactSensitiveUrl('pas une url')).toBe('pas une url');
  });
});

const buildEvent = (overrides: Partial<CaptureResult>): CaptureResult => ({
  uuid: '00000000-0000-0000-0000-000000000000',
  event: '$pageview',
  properties: {},
  ...overrides,
});

describe('redactSensitiveUrlsBeforeSend', () => {
  it('masque les URL des propriétés, de $set et de $set_once', () => {
    const result = redactSensitiveUrlsBeforeSend(
      buildEvent({
        properties: {
          $current_url: 'https://app.example/login?otp=123456',
          $referrer: 'https://app.example/auth/proconnect?ticket=abc',
          collectivite_id: 1,
        },
        $set: { $current_url: 'https://app.example/login?otp=123456' },
        $set_once: {
          $initial_current_url: 'https://app.example/login?email=a%40b.fr',
        },
      })
    );

    expect(result?.properties).toMatchObject({
      $current_url: 'https://app.example/login?otp=redacted',
      $referrer: 'https://app.example/auth/proconnect?ticket=redacted',
      collectivite_id: 1,
    });
    expect(result?.$set).toEqual({
      $current_url: 'https://app.example/login?otp=redacted',
    });
    expect(result?.$set_once).toEqual({
      $initial_current_url: 'https://app.example/login?email=redacted',
    });
  });

  it('parcourt les objets et tableaux imbriqués', () => {
    const result = redactSensitiveUrlsBeforeSend(
      buildEvent({
        event: '$exception',
        properties: {
          $exception_list: [
            {
              value: 'boom',
              stacktrace: { frames: [{ url: 'https://app.example/?otp=1' }] },
            },
          ],
        },
      })
    );

    expect(JSON.stringify(result?.properties)).not.toContain('otp=1');
    expect(JSON.stringify(result?.properties)).toContain('otp=redacted');
  });

  it("masque les URL citées dans un texte libre, comme un message d'exception", () => {
    const result = redactSensitiveUrlsBeforeSend(
      buildEvent({
        event: '$exception',
        properties: {
          $exception_message:
            'Échec du fetch https://app.example/auth/verify?token_hash=secret (500)',
        },
      })
    );

    expect(result?.properties.$exception_message).toBe(
      'Échec du fetch https://app.example/auth/verify?token_hash=redacted (500)'
    );
  });
});
