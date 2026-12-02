import type { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import type { JsonSchema } from '@incubateur-ademe/planet';
import { omit } from 'es-toolkit';

export const toOpenApiSchema = (schema: JsonSchema): SchemaObject =>
  omit(schema, ['$schema']) as SchemaObject;
