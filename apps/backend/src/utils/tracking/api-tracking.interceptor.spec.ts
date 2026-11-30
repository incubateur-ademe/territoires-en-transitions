import { describe, expect, it } from 'vitest';
import { redactTokenFromUrl } from './api-tracking.interceptor';

describe('redactTokenFromUrl', () => {
  it('masque le jeton passé en query', () => {
    expect(
      redactTokenFromUrl('/api/v1/collectivites/1/fiches?token=eyJ.abc&page=2')
    ).toBe('/api/v1/collectivites/1/fiches?token=redacted&page=2');
  });

  it('laisse intacte une URL sans jeton', () => {
    expect(redactTokenFromUrl('/api/v1/collectivites/1/fiches?page=2')).toBe(
      '/api/v1/collectivites/1/fiches?page=2'
    );
  });
});
