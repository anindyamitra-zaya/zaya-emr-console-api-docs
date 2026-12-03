import rawOpenApiSpec from './zaya-openapi-3.1.json';
import { OpenApiSpec } from '../types/openapi';

export const ZAYA_OPENAPI_SPEC: OpenApiSpec = rawOpenApiSpec as unknown as OpenApiSpec;
