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

  it('masque les jetons déposés dans le fragment', () => {
    expect(
      redactSensitiveUrl(
        'https://app.example/#access_token=abc&refresh_token=def&type=recovery'
      )
    ).toBe(
      'https://app.example/#access_token=redacted&refresh_token=redacted&type=recovery'
    );
  });

  it('laisse intactes les URL sans paramètre sensible', () => {
    const url = 'https://app.example/collectivite/1/plans?tab=fiches#section';
    expect(redactSensitiveUrl(url)).toBe(url);
  });

  it('laisse intacte une valeur qui n’est pas une URL', () => {
    expect(redactSensitiveUrl('/login?otp=1')).toBe('/login?otp=1');
  });
});

describe('redactSensitiveUrlsBeforeSend', () => {
  it('masque les URL des propriétés, de $set et de $set_once', () => {
    const event = {
      uuid: '1',
      event: '$pageview',
      properties: {
        $current_url: 'https://app.example/login?otp=123456',
        $referrer: 'https://app.example/auth/proconnect?ticket=abc',
        collectivite_id: 1,
      },
      $set: { $current_url: 'https://app.example/login?otp=123456' },
      $set_once: {
        $initial_current_url: 'https://app.example/login?email=a%40b.fr',
      },
    } as unknown as CaptureResult;

    const result = redactSensitiveUrlsBeforeSend(event);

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
});
