import assert from 'node:assert';
import { describe, expect, test } from 'vitest';
import { ImportReferenceRules } from './import-reference.rules';

const appUrl = 'http://localhost:3000';

describe('ImportReferenceRules', () => {
  test.each([
    'https://preprod-app.territoiresentransitions.fr/collectivite/1/actions/2/details',
    'https://app.territoiresentransitions.fr.evil.test/collectivite/1/actions/2/details',
  ])("explique le refus d'un domaine étranger : %s", (url) => {
    const result = ImportReferenceRules.parse(url, appUrl);
    assert(!result.success);
    expect(result.error).toContainEqual(
      expect.objectContaining({
        code: 'IMPORT_REFERENCE_ORIGIN_MISMATCH',
        message: expect.stringContaining(appUrl),
      })
    );
    expect(result.error[0].message).toContain(url);
  });
});
