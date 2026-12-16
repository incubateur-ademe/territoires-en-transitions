import {
  COMBINE_REQUEST_JSON_SCHEMA,
  COMBINE_RESPONSE_JSON_SCHEMA,
  ESTIMATE_REQUEST_JSON_SCHEMA,
  ESTIMATE_RESPONSE_JSON_SCHEMA,
  SOLUTION_JSON_SCHEMA,
  SOLVE_REQUEST_JSON_SCHEMA,
  type JsonSchema,
} from '@incubateur-ademe/planet';
import { describe, expect, test } from 'vitest';
import { toOpenApiSchema } from './to-open-api-schema';

describe('toOpenApiSchema', () => {
  test('remplace const par un enum à une valeur, à tous les niveaux', () => {
    const schema: JsonSchema = {
      type: 'object',
      properties: {
        level: { const: 'region' },
        levels: { type: 'array', items: { const: 'epci' } },
      },
    };

    expect(toOpenApiSchema(schema)).toEqual({
      type: 'object',
      properties: {
        level: { enum: ['region'] },
        levels: { type: 'array', items: { enum: ['epci'] } },
      },
    });
  });

  test('retire $schema et propertyNames', () => {
    const schema: JsonSchema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      propertyNames: { pattern: '^[a-z]+$' },
      additionalProperties: { type: 'string' },
    };

    expect(toOpenApiSchema(schema)).toEqual({
      type: 'object',
      additionalProperties: { type: 'string' },
    });
  });

  test.each([
    ['COMBINE_REQUEST_JSON_SCHEMA', COMBINE_REQUEST_JSON_SCHEMA],
    ['COMBINE_RESPONSE_JSON_SCHEMA', COMBINE_RESPONSE_JSON_SCHEMA],
    ['ESTIMATE_REQUEST_JSON_SCHEMA', ESTIMATE_REQUEST_JSON_SCHEMA],
    ['ESTIMATE_RESPONSE_JSON_SCHEMA', ESTIMATE_RESPONSE_JSON_SCHEMA],
    ['SOLVE_REQUEST_JSON_SCHEMA', SOLVE_REQUEST_JSON_SCHEMA],
    ['SOLUTION_JSON_SCHEMA', SOLUTION_JSON_SCHEMA],
  ])(
    '%s : plus aucun mot-clé inconnu d’OpenAPI 3.0 après conversion',
    (_name, schema) => {
      const converted = JSON.stringify(toOpenApiSchema(schema));

      expect(converted).not.toMatch(/"(const|propertyNames|\$schema)":/);
    }
  );
});
