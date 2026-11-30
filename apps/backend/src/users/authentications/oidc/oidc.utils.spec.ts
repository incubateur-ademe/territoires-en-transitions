import { describe, expect, it } from 'vitest';
import { getOidcFlowRedirectUrl, sanitizeNextPath } from './oidc.utils';

const appUrl = 'https://app.territoiresentransitions.fr';
const originalUrl = '/api/v1/proconnect/login?mode=link';
const onApp = `${appUrl}/api/v1/proconnect/callback`;
const onApi =
  'https://api.territoiresentransitions.fr/api/v1/proconnect/callback';

const redirectUrl = (redirectUri: string, headers: Record<string, string>) =>
  getOidcFlowRedirectUrl({
    req: { headers, originalUrl },
    appUrl,
    redirectUri,
  });

describe('getOidcFlowRedirectUrl', () => {
  it("renvoie vers l'origine de l'app une requête arrivée par api.*", () => {
    expect(
      redirectUrl(onApp, { host: 'api.territoiresentransitions.fr' })
    ).toBe(`${appUrl}${originalUrl}`);
  });

  it('ne renvoie pas une requête déjà passée par le proxy (pas de boucle)', () => {
    expect(
      redirectUrl(onApp, {
        host: 'api.territoiresentransitions.fr',
        'x-forwarded-host': 'app.territoiresentransitions.fr',
      })
    ).toBeNull();
  });

  it('ne fait rien tant que la redirect URI est sur api.*', () => {
    expect(redirectUrl(onApi, { host: 'autre.example.fr' })).toBeNull();
  });
});

describe('sanitizeNextPath', () => {
  it('accepte un chemin relatif sûr et le renvoie normalisé', () => {
    expect(sanitizeNextPath('/collectivite/1?tab=fiches')).toBe(
      '/collectivite/1?tab=fiches'
    );
    expect(sanitizeNextPath('/a/../collectivite/1')).toBe('/collectivite/1');
  });

  it('rejette les destinations externes', () => {
    expect(sanitizeNextPath('//evil.example.com')).toBeUndefined();
    expect(sanitizeNextPath('https://evil.example.com')).toBeUndefined();
    expect(sanitizeNextPath('/\\evil.example.com')).toBeUndefined();
  });

  it('rejette les caractères de contrôle que le parseur supprimerait', () => {
    expect(sanitizeNextPath('/\t/evil.example.com')).toBeUndefined();
    expect(sanitizeNextPath('/\n/evil.example.com')).toBeUndefined();
    expect(sanitizeNextPath('/\r/evil.example.com')).toBeUndefined();
  });

  it('rejette un chemin qui devient protocole-relatif une fois normalisé', () => {
    expect(sanitizeNextPath('/.//evil.example.com')).toBeUndefined();
    expect(sanitizeNextPath('/a/..//evil.example.com')).toBeUndefined();
  });
});
