export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type EmrProviderId = 'ecw' | 'meditab' | 'nextech';

export type EmrFilterValue = 'all' | EmrProviderId;

export const EMR_LABELS: Record<EmrProviderId, string> = {
  ecw: 'eClinicalWorks',
  meditab: 'Meditab IMS',
  nextech: 'Nextech Practice+',
};

export const EMR_OPTIONS: Array<{ id: EmrFilterValue; label: string }> = [
  { id: 'all', label: 'All EMRs' },
  { id: 'ecw', label: 'eClinicalWorks' },
  { id: 'meditab', label: 'Meditab IMS' },
  { id: 'nextech', label: 'Nextech Practice+' },
];

export type ParameterLocation = 'path' | 'query' | 'header' | 'cookie';

export interface OpenApiSchema {
  $ref?: string;
  type?: string | string[];
  format?: string;
  title?: string;
  description?: string;
  default?: unknown;
  enum?: Array<string | number | boolean>;
  example?: unknown;
  examples?: unknown[];
  nullable?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  deprecated?: boolean;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  items?: OpenApiSchema;
  properties?: Record<string, OpenApiSchema>;
  required?: string[];
  additionalProperties?: boolean | OpenApiSchema;
  allOf?: OpenApiSchema[];
  oneOf?: OpenApiSchema[];
  anyOf?: OpenApiSchema[];
  'x-emrs'?: EmrProviderId[];
  discriminator?: {
    propertyName: string;
    mapping?: Record<string, string>;
  };
}

export interface OpenApiParameter {
  name: string;
  in: ParameterLocation;
  required?: boolean;
  deprecated?: boolean;
  description?: string;
  style?: 'matrix' | 'label' | 'form' | 'simple' | 'spaceDelimited' | 'pipeDelimited' | 'deepObject';
  explode?: boolean;
  schema: OpenApiSchema;
  example?: unknown;
}

export interface OpenApiMediaType {
  schema?: OpenApiSchema;
  example?: unknown;
  examples?: Record<
    string,
    {
      summary?: string;
      description?: string;
      value: unknown;
    }
  >;
}

export interface OpenApiRequestBody {
  description?: string;
  required?: boolean;
  content: Record<string, OpenApiMediaType>;
}

export interface OpenApiResponse {
  description: string;
  headers?: Record<
    string,
    {
      $ref?: string;
      description?: string;
      schema?: OpenApiSchema;
    }
  >;
  content?: Record<string, OpenApiMediaType>;
}

export interface OpenApiOperation {
  operationId: string;
  tags: string[];
  summary: string;
  description: string;
  deprecated?: boolean;
  'x-emrs'?: EmrProviderId[];
  security?: Array<Record<string, string[]>>;
  parameters?: OpenApiParameter[];
  requestBody?: OpenApiRequestBody;
  responses: Record<string, OpenApiResponse>;
}

export interface OpenApiSecurityScheme {
  type: 'http' | 'apiKey' | 'oauth2' | 'openIdConnect';
  scheme?: string;
  bearerFormat?: string;
  in?: 'header' | 'query' | 'cookie';
  name?: string;
  description?: string;
}

export interface OpenApiTag {
  name: string;
  description: string;
}

export interface OpenApiSpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
    contact?: {
      name: string;
      email: string;
      url: string;
    };
  };
  servers: Array<{
    url: string;
    description: string;
  }>;
  tags: OpenApiTag[];
  security: Array<Record<string, string[]>>;
  paths: Record<string, Partial<Record<Lowercase<HttpMethod>, OpenApiOperation>>>;
  components: {
    securitySchemes: Record<string, OpenApiSecurityScheme>;
    schemas: Record<string, OpenApiSchema>;
    headers?: Record<string, unknown>;
  };
}

export interface ParsedOperation {
  id: string;
  slug: string;
  method: HttpMethod;
  path: string;
  tag: string;
  tags: string[];
  summary: string;
  description: string;
  deprecated: boolean;
  supportedEmrs: EmrProviderId[];
  securitySchemes: string[];
  parameters: OpenApiParameter[];
  requestBody?: OpenApiRequestBody;
  responses: Record<string, OpenApiResponse>;
}

export interface TagGroup {
  name: string;
  description: string;
  operations: ParsedOperation[];
}

export interface EditorialSection {
  title: string;
  body: string;
  bullets?: Array<{
    label: string;
    detail: string;
  }>;
  relatedLinks?: Array<{
    label: string;
    method: HttpMethod;
    path: string;
    note: string;
  }>;
}

export interface EditorialOverride {
  overviewNote?: string;
  sections?: EditorialSection[];
  syntheticRequestExample?: {
    params?: Record<string, string>;
    body?: unknown;
  };
}

export interface AuthCredentials {
  clientId: string;
  clientSecret: string;
  accessToken: string;
}

export interface AuthCredentialsUpdate {
  clientId?: string | null;
  clientSecret?: string | null;
  accessToken?: string | null;
}

export interface SavedAuthStatus {
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasAccessToken: boolean;
  masked: {
    clientId: string;
    clientSecret: string;
    accessToken: string;
  };
}

export interface SandboxConfig {
  configured: boolean;
  sandboxBaseUrl: string | null;
  message: string;
}

export interface SandboxResponseState {
  status: number;
  statusText: string;
  elapsedMs: number;
  contentType: string;
  headers: Record<string, string>;
  rawBody: string;
  parsedJson: unknown | null;
  isEmpty: boolean;
  isMocked?: boolean;
  errorMessage?: string;
}
