import type { JsonSchema } from '@incubateur-ademe/planet';
import type { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';

const KEYWORDS_UNKNOWN_TO_OPEN_API_3_0 = ['$schema', 'propertyNames'];

const toOpenApiNode = (node: unknown): unknown => {
  if (Array.isArray(node)) {
    return node.map(toOpenApiNode);
  }
  if (typeof node !== 'object' || node === null) {
    return node;
  }
  return Object.fromEntries(
    Object.entries(node)
      .filter(
        ([keyword]) => !KEYWORDS_UNKNOWN_TO_OPEN_API_3_0.includes(keyword)
      )
      .map(([keyword, value]) =>
        keyword === 'const'
          ? ['enum', [value]]
          : [keyword, toOpenApiNode(value)]
      )
  );
};

export const toOpenApiSchema = (schema: JsonSchema): SchemaObject =>
  toOpenApiNode(schema) as SchemaObject;
