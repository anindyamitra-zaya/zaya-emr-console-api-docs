import {
  AuthCredentials,
  EmrFilterValue,
  EmrProviderId,
  HttpMethod,
  OpenApiParameter,
  OpenApiSchema,
  OpenApiSpec,
  ParsedOperation,
  TagGroup,
} from '../types/openapi';

const DEFAULT_SUPPORTED_EMRS: EmrProviderId[] = ['ecw', 'meditab', 'nextech'];

export function isEmrFilterValue(value: string | null | undefined): value is EmrFilterValue {
  return value === 'all' || value === 'ecw' || value === 'meditab' || value === 'nextech';
}

const HTTP_METHOD_ORDER: Array<Lowercase<HttpMethod>> = ['get', 'post', 'put', 'patch', 'delete'];

export interface InventoryAudit {
  expectedCount: number;
  actualCount: number;
  uniqueKeys: string[];
  duplicateKeys: string[];
  matchesExpected: boolean;
  byTag: Array<{ tag: string; count: number }>;
}

export interface ParsedSpecResult {
  operations: ParsedOperation[];
  tagGroups: TagGroup[];
  inventoryAudit: InventoryAudit;
}

export function getOperationSlug(method: HttpMethod, path: string): string {
  const normalizedPath = path
    .replace(/^\//, '')
    .replace(/[{}]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${method.toLowerCase()}-${normalizedPath}`;
}

export function findOperationBySlug(operations: ParsedOperation[], slug: string | null | undefined): ParsedOperation | undefined {
  if (!slug) return undefined;
  const cleaned = slug.trim().toLowerCase();
  return operations.find((op) => op.slug === cleaned || op.id.toLowerCase() === cleaned);
}

export function findOperationByMethodPath(
  operations: ParsedOperation[],
  method: HttpMethod,
  path: string
): ParsedOperation | undefined {
  return operations.find((op) => op.method === method.toUpperCase() && op.path === path);
}

export function parseOpenApiSpec(spec: OpenApiSpec, expectedCount = 147): ParsedSpecResult {
  const operations: ParsedOperation[] = [];
  const seenKeys = new Set<string>();
  const duplicateKeys: string[] = [];

  for (const [path, pathItem] of Object.entries(spec.paths || {})) {
    if (!pathItem) continue;
    for (const methodLower of HTTP_METHOD_ORDER) {
      const op = pathItem[methodLower];
      if (!op) continue;
      const method = methodLower.toUpperCase() as HttpMethod;
      const uniqueKey = `${method} ${path}`;
      if (seenKeys.has(uniqueKey)) {
        duplicateKeys.push(uniqueKey);
      }
      seenKeys.add(uniqueKey);

      const tags = op.tags && op.tags.length > 0 ? op.tags : ['General'];
      const securityList = op.security !== undefined ? op.security : (spec.security ?? []);
      const securitySchemes = Array.from(
        new Set(securityList.flatMap((entry) => Object.keys(entry)))
      );

      operations.push({
        id: op.operationId || getOperationSlug(method, path),
        slug: getOperationSlug(method, path),
        method,
        path,
        tag: tags[0],
        tags,
        summary: op.summary || `${method} ${path}`,
        description: op.description || '',
        deprecated: Boolean(op.deprecated),
        supportedEmrs: Array.isArray(op['x-emrs']) ? op['x-emrs'] : DEFAULT_SUPPORTED_EMRS,
        securitySchemes,
        parameters: op.parameters ?? [],
        requestBody: op.requestBody,
        responses: op.responses ?? {},
      });
    }
  }

  const tagDescriptionMap = new Map<string, string>(
    (spec.tags ?? []).map((t) => [t.name, t.description])
  );
  const grouped = new Map<string, ParsedOperation[]>();

  for (const t of spec.tags ?? []) {
    grouped.set(t.name, []);
  }
  for (const op of operations) {
    if (!grouped.has(op.tag)) {
      grouped.set(op.tag, []);
    }
    grouped.get(op.tag)!.push(op);
  }

  const tagGroups: TagGroup[] = Array.from(grouped.entries())
    .filter(([, ops]) => ops.length > 0)
    .map(([name, ops]) => ({
      name,
      description: tagDescriptionMap.get(name) ?? '',
      operations: ops,
    }));

  const uniqueKeys = Array.from(seenKeys);
  const inventoryAudit: InventoryAudit = {
    expectedCount,
    actualCount: uniqueKeys.length,
    uniqueKeys,
    duplicateKeys,
    matchesExpected: uniqueKeys.length === expectedCount && duplicateKeys.length === 0,
    byTag: tagGroups.map((g) => ({ tag: g.name, count: g.operations.length })),
  };

  return { operations, tagGroups, inventoryAudit };
}

export function resolveSchemaRef(
  spec: OpenApiSpec,
  ref: string
): OpenApiSchema | undefined {
  if (!ref.startsWith('#/components/schemas/')) return undefined;
  const schemaName = ref.slice('#/components/schemas/'.length);
  return spec.components?.schemas?.[schemaName];
}

export function getRefName(ref?: string): string | undefined {
  if (!ref) return undefined;
  const parts = ref.split('/');
  return parts[parts.length - 1];
}

export function resolveSchema(
  spec: OpenApiSpec,
  schema: OpenApiSchema | undefined,
  visited: Set<string> = new Set()
): OpenApiSchema {
  if (!schema) return { type: 'object' };

  if (schema.$ref) {
    if (visited.has(schema.$ref)) {
      return {
        type: 'object',
        description: `Recursive reference to ${getRefName(schema.$ref)}`,
      };
    }
    const target = resolveSchemaRef(spec, schema.$ref);
    if (!target) {
      return {
        type: 'object',
        description: `Unresolved reference ${schema.$ref}`,
      };
    }
    const nextVisited = new Set(visited);
    nextVisited.add(schema.$ref);
    const resolvedTarget = resolveSchema(spec, target, nextVisited);
    return {
      ...resolvedTarget,
      title: schema.title ?? resolvedTarget.title ?? getRefName(schema.$ref),
      description: schema.description ?? resolvedTarget.description,
    };
  }

  if (schema.allOf && schema.allOf.length > 0) {
    const mergedProps: Record<string, OpenApiSchema> = {};
    const mergedRequired = new Set<string>(schema.required ?? []);
    let mergedDesc = schema.description;

    for (const sub of schema.allOf) {
      const resolvedSub = resolveSchema(spec, sub, visited);
      if (!mergedDesc && resolvedSub.description) mergedDesc = resolvedSub.description;
      if (resolvedSub.properties) {
        Object.assign(mergedProps, resolvedSub.properties);
      }
      if (resolvedSub.required) {
        for (const r of resolvedSub.required) mergedRequired.add(r);
      }
    }
    if (schema.properties) {
      Object.assign(mergedProps, schema.properties);
    }
    return {
      ...schema,
      type: 'object',
      description: mergedDesc,
      properties: mergedProps,
      required: Array.from(mergedRequired),
      allOf: undefined,
    };
  }

  return schema;
}

export function generateSyntheticExample(
  spec: OpenApiSpec,
  schema: OpenApiSchema | undefined,
  depth = 0,
  visited: Set<string> = new Set()
): unknown {
  if (!schema || depth > 5) return {};

  if (schema.$ref) {
    if (visited.has(schema.$ref)) return {};
    const target = resolveSchemaRef(spec, schema.$ref);
    if (!target) return {};
    const nextVisited = new Set(visited);
    nextVisited.add(schema.$ref);
    return generateSyntheticExample(spec, target, depth + 1, nextVisited);
  }

  if (schema.example !== undefined) return schema.example;
  if (schema.examples && schema.examples.length > 0) return schema.examples[0];
  if (schema.default !== undefined) return schema.default;
  if (schema.enum && schema.enum.length > 0) return schema.enum[0];

  const resolved = resolveSchema(spec, schema, visited);
  if (resolved.example !== undefined) return resolved.example;
  if (resolved.examples && resolved.examples.length > 0) return resolved.examples[0];
  if (resolved.default !== undefined) return resolved.default;
  if (resolved.enum && resolved.enum.length > 0) return resolved.enum[0];

  if (resolved.oneOf && resolved.oneOf.length > 0) {
    const nonNullVariant = resolved.oneOf.find((v) => v.type !== 'null') ?? resolved.oneOf[0];
    return generateSyntheticExample(spec, nonNullVariant, depth + 1, visited);
  }
  if (resolved.anyOf && resolved.anyOf.length > 0) {
    const nonNullVariant = resolved.anyOf.find((v) => v.type !== 'null') ?? resolved.anyOf[0];
    return generateSyntheticExample(spec, nonNullVariant, depth + 1, visited);
  }

  const primaryType = Array.isArray(resolved.type)
    ? resolved.type.find((t) => t !== 'null') ?? resolved.type[0]
    : resolved.type;

  if (primaryType === 'array') {
    const itemExample = generateSyntheticExample(spec, resolved.items, depth + 1, visited);
    return [itemExample];
  }

  if (primaryType === 'object' || resolved.properties) {
    const out: Record<string, unknown> = {};
    for (const [propKey, propSchema] of Object.entries(resolved.properties ?? {})) {
      out[propKey] = generateSyntheticExample(spec, propSchema, depth + 1, visited);
    }
    if (Object.keys(out).length === 0 && resolved.additionalProperties) {
      out['custom_key'] = 'synthetic_value';
    }
    return out;
  }

  if (primaryType === 'integer' || primaryType === 'number') {
    return resolved.minimum ?? 1;
  }
  if (primaryType === 'boolean') {
    return true;
  }

  switch (resolved.format) {
    case 'date':
      return '2026-12-07';
    case 'date-time':
      return '2026-12-07T09:00:00-05:00';
    case 'email':
      return 'maya.lin.test@example.zaya.invalid';
    case 'uri':
      return 'https://sandbox.example.zaya.invalid/callback';
    default:
      return 'synthetic_sample';
  }
}

export interface ResolvedExample {
  value: unknown;
  source: 'documented' | 'synthetic';
  mediaType: string;
}

export function getOperationRequestExample(
  spec: OpenApiSpec,
  operation: ParsedOperation,
  emrFilter: EmrFilterValue = 'all'
): ResolvedExample | undefined {
  if (!operation.requestBody?.content) return undefined;
  const entries = Object.entries(operation.requestBody.content);
  if (entries.length === 0) return undefined;

  const [mediaType, media] = entries[0];
  if (media.examples) {
    if (emrFilter !== 'all' && media.examples[emrFilter]) {
      return { value: media.examples[emrFilter].value, source: 'documented', mediaType };
    }
    const firstEx = Object.values(media.examples)[0];
    if (firstEx) return { value: firstEx.value, source: 'documented', mediaType };
  }
  if (media.example !== undefined) {
    return { value: media.example, source: 'documented', mediaType };
  }
  return {
    value: generateSyntheticExample(spec, media.schema),
    source: 'synthetic',
    mediaType,
  };
}

export function getOperationResponseExamples(
  spec: OpenApiSpec,
  operation: ParsedOperation,
  emrFilter: EmrFilterValue = 'all'
): Array<{ status: string; description: string; example: ResolvedExample | null }> {
  return Object.entries(operation.responses).map(([status, resp]) => {
    if (!resp.content) {
      return { status, description: resp.description, example: null };
    }
    const entries = Object.entries(resp.content);
    if (entries.length === 0) {
      return { status, description: resp.description, example: null };
    }
    const [mediaType, media] = entries[0];
    if (media.examples) {
      if (emrFilter !== 'all' && media.examples[emrFilter]) {
        return {
          status,
          description: resp.description,
          example: { value: media.examples[emrFilter].value, source: 'documented', mediaType },
        };
      }
      const firstEx = Object.values(media.examples)[0];
      if (firstEx) {
        return {
          status,
          description: resp.description,
          example: { value: firstEx.value, source: 'documented', mediaType },
        };
      }
    }
    if (media.example !== undefined) {
      return {
        status,
        description: resp.description,
        example: { value: media.example, source: 'documented', mediaType },
      };
    }
    return {
      status,
      description: resp.description,
      example: {
        value: generateSyntheticExample(spec, media.schema),
        source: 'synthetic',
        mediaType,
      },
    };
  });
}

const SENSITIVE_HEADER_NAMES = new Set([
  'client_id',
  'client-id',
  'client_secret',
  'client-secret',
  'access_token',
  'access-token',
  'authorization',
]);

export function isSensitiveHeaderName(name: string): boolean {
  return SENSITIVE_HEADER_NAMES.has(name.trim().toLowerCase());
}

export function getInitialParamValues(operation: ParsedOperation): Record<string, string> {
  const values: Record<string, string> = {};
  for (const param of operation.parameters) {
    if (param.in === 'header' && isSensitiveHeaderName(param.name)) {
      values[param.name] = '';
      continue;
    }
    const schemaExample =
      param.schema?.example !== undefined
        ? param.schema.example
        : param.schema?.examples && param.schema.examples.length > 0
        ? param.schema.examples[0]
        : undefined;
    if (param.example !== undefined) {
      values[param.name] = Array.isArray(param.example)
        ? param.example.join(',')
        : String(param.example);
    } else if (schemaExample !== undefined) {
      values[param.name] = Array.isArray(schemaExample)
        ? schemaExample.join(',')
        : String(schemaExample);
    } else if (param.schema?.default !== undefined) {
      values[param.name] = Array.isArray(param.schema.default)
        ? param.schema.default.join(',')
        : String(param.schema.default);
    } else if (param.required && param.in === 'path') {
      values[param.name] = `${param.name}_test_01`;
    } else {
      values[param.name] = '';
    }
  }
  return values;
}

export interface SerializedRequestResult {
  resolvedPath: string;
  fullUrl: string;
  queryString: string;
  headerParams: Record<string, string>;
  missingRequired: string[];
  validationErrors: string[];
}

export function serializeOperationRequest(
  baseUrl: string,
  operation: ParsedOperation,
  paramValues: Record<string, string>
): SerializedRequestResult {
  let resolvedPath = operation.path;
  const queryParts: string[] = [];
  const headerParams: Record<string, string> = {};
  const missingRequired: string[] = [];
  const validationErrors: string[] = [];

  for (const param of operation.parameters) {
    const raw = (paramValues[param.name] ?? '').trim();
    if (!raw) {
      if (param.required) {
        missingRequired.push(param.name);
      }
      continue;
    }

    const paramType = Array.isArray(param.schema?.type)
      ? param.schema.type.find((t) => t !== 'null') ?? param.schema.type[0]
      : param.schema?.type;

    if (paramType === 'integer') {
      if (!/^-?\d+$/.test(raw)) {
        validationErrors.push(`Parameter "${param.name}" must be an integer.`);
      } else {
        const parsedInt = Number(raw);
        if (param.schema?.minimum !== undefined && parsedInt < param.schema.minimum) {
          validationErrors.push(`Parameter "${param.name}" must be at least ${param.schema.minimum}.`);
        }
        if (param.schema?.maximum !== undefined && parsedInt > param.schema.maximum) {
          validationErrors.push(`Parameter "${param.name}" must be at most ${param.schema.maximum}.`);
        }
      }
    }
    if (paramType === 'number') {
      const parsedNum = Number(raw);
      if (Number.isNaN(parsedNum)) {
        validationErrors.push(`Parameter "${param.name}" must be a number.`);
      } else {
        if (param.schema?.minimum !== undefined && parsedNum < param.schema.minimum) {
          validationErrors.push(`Parameter "${param.name}" must be at least ${param.schema.minimum}.`);
        }
        if (param.schema?.maximum !== undefined && parsedNum > param.schema.maximum) {
          validationErrors.push(`Parameter "${param.name}" must be at most ${param.schema.maximum}.`);
        }
      }
    }
    if (paramType === 'boolean' && raw !== 'true' && raw !== 'false') {
      validationErrors.push(`Parameter "${param.name}" must be "true" or "false".`);
    }
    if (param.schema?.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      validationErrors.push(`Parameter "${param.name}" must match YYYY-MM-DD.`);
    }
    if (param.schema?.pattern) {
      try {
        if (!new RegExp(param.schema.pattern).test(raw)) {
          validationErrors.push(`Parameter "${param.name}" does not match expected format (${param.schema.pattern}).`);
        }
      } catch {
        // Ignore invalid schema regex
      }
    }
    if (param.schema?.enum && !param.schema.enum.map(String).includes(raw)) {
      validationErrors.push(
        `Parameter "${param.name}" must be one of: ${param.schema.enum.join(', ')}.`
      );
    }
    if (paramType === 'array' && param.schema?.items?.enum) {
      const allowedItems = param.schema.items.enum.map(String);
      const items = raw.split(',').map((s) => s.trim()).filter(Boolean);
      const invalidItem = items.find((item) => !allowedItems.includes(item));
      if (invalidItem) {
        validationErrors.push(
          `Parameter "${param.name}" contains invalid value "${invalidItem}". Allowed: ${allowedItems.join(', ')}.`
        );
      }
    }

    if (param.in === 'path') {
      resolvedPath = resolvedPath.replace(`{${param.name}}`, encodeURIComponent(raw));
    } else if (param.in === 'query') {
      const isArray = paramType === 'array';
      const explode = param.explode ?? true;
      if (isArray) {
        const items = raw.split(',').map((s) => s.trim()).filter(Boolean);
        if (explode) {
          for (const item of items) {
            queryParts.push(`${encodeURIComponent(param.name)}=${encodeURIComponent(item)}`);
          }
        } else {
          const delimiter =
            param.style === 'pipeDelimited'
              ? '|'
              : param.style === 'spaceDelimited'
              ? ' '
              : ',';
          queryParts.push(
            `${encodeURIComponent(param.name)}=${encodeURIComponent(items.join(delimiter))}`
          );
        }
      } else {
        queryParts.push(`${encodeURIComponent(param.name)}=${encodeURIComponent(raw)}`);
      }
    } else if (param.in === 'header') {
      headerParams[param.name] = raw;
    }
  }

  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return {
    resolvedPath: `${resolvedPath}${queryString}`,
    fullUrl: `${normalizedBase}${resolvedPath}${queryString}`,
    queryString,
    headerParams,
    missingRequired,
    validationErrors,
  };
}

export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  return `${trimmed.slice(0, 3)}••••••${trimmed.slice(-2)}`;
}

const AUTH_SCHEME_MAP: Record<
  string,
  { header: string; envVar: string; authField: keyof AuthCredentials }
> = {
  clientId: { header: 'client_id', envVar: 'ZAYA_CLIENT_ID', authField: 'clientId' },
  clientSecret: { header: 'client_secret', envVar: 'ZAYA_CLIENT_SECRET', authField: 'clientSecret' },
  accessToken: { header: 'access_token', envVar: 'ZAYA_ACCESS_TOKEN', authField: 'accessToken' },
};

const DEFAULT_AUTH_SCHEMES = ['clientId', 'clientSecret', 'accessToken'];

export function buildMaskedAuthHeaders(
  auth: AuthCredentials,
  securitySchemes?: string[]
): Record<string, string> {
  const activeSchemes = securitySchemes !== undefined ? securitySchemes : DEFAULT_AUTH_SCHEMES;
  const out: Record<string, string> = {};
  for (const scheme of activeSchemes) {
    const meta = AUTH_SCHEME_MAP[scheme];
    if (!meta) continue;
    const raw = auth[meta.authField];
    out[meta.header] = raw.trim() ? maskSecret(raw) : '<not_set>';
  }
  return out;
}

function escapeDoubleQuotedShell(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function toPythonLiteral(value: unknown, indent = 0): string {
  const pad = ' '.repeat(indent);
  const nextPad = ' '.repeat(indent + 4);
  if (value === null || value === undefined) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'None';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const items = value.map((item) => `${nextPad}${toPythonLiteral(item, indent + 4)}`);
    return `[\n${items.join(',\n')}\n${pad}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    const lines = entries.map(
      ([k, v]) => `${nextPad}${JSON.stringify(k)}: ${toPythonLiteral(v, indent + 4)}`
    );
    return `{\n${lines.join(',\n')}\n${pad}}`;
  }
  return JSON.stringify(String(value));
}

export function generateCurlSnippet(
  baseUrl: string,
  operation: ParsedOperation,
  paramValues: Record<string, string>,
  requestBodyText?: string
): string {
  const serialized = serializeOperationRequest(baseUrl, operation, paramValues);
  const lines: string[] = [`curl -X ${operation.method} "${serialized.fullUrl}"`];

  const addedHeaders = new Set<string>();
  for (const scheme of operation.securitySchemes) {
    const meta = AUTH_SCHEME_MAP[scheme];
    if (!meta) continue;
    lines.push(`  -H "${meta.header}: $${meta.envVar}"`);
    addedHeaders.add(meta.header.toLowerCase());
  }
  lines.push(`  -H "Accept: application/json"`);

  for (const [k, v] of Object.entries(serialized.headerParams)) {
    const lower = k.toLowerCase();
    if (addedHeaders.has(lower)) continue;
    if (isSensitiveHeaderName(lower)) {
      const envName =
        lower === 'access_token' || lower === 'access-token'
          ? 'ZAYA_ACCESS_TOKEN'
          : lower === 'client_id' || lower === 'client-id'
          ? 'ZAYA_CLIENT_ID'
          : lower === 'client_secret' || lower === 'client-secret'
          ? 'ZAYA_CLIENT_SECRET'
          : 'ZAYA_AUTH_HEADER';
      lines.push(`  -H "${k}: $${envName}"`);
    } else {
      lines.push(`  -H "${escapeDoubleQuotedShell(k)}: ${escapeDoubleQuotedShell(v)}"`);
    }
  }

  if (operation.requestBody && requestBodyText && requestBodyText.trim()) {
    lines.push(`  -H "Content-Type: application/json"`);
    const escapedBody = requestBodyText.replace(/'/g, `'\\''`);
    lines.push(`  -d '${escapedBody}'`);
  }

  return lines.join(' \\\n');
}

export function generatePythonSnippet(
  baseUrl: string,
  operation: ParsedOperation,
  paramValues: Record<string, string>,
  requestBodyText?: string
): string {
  const serialized = serializeOperationRequest(baseUrl, operation, paramValues);
  const hasSensitiveHeaderParam = Object.keys(serialized.headerParams).some((k) =>
    isSensitiveHeaderName(k)
  );
  const needsOs =
    operation.securitySchemes.some((s) => Boolean(AUTH_SCHEME_MAP[s])) || hasSensitiveHeaderParam;
  const lines: string[] = [];
  if (needsOs) {
    lines.push('import os');
  }
  lines.push('import requests', '', `url = ${JSON.stringify(serialized.fullUrl)}`, 'headers = {');

  const addedHeaders = new Set<string>();
  for (const scheme of operation.securitySchemes) {
    const meta = AUTH_SCHEME_MAP[scheme];
    if (!meta) continue;
    lines.push(`    "${meta.header}": os.environ['${meta.envVar}'],`);
    addedHeaders.add(meta.header.toLowerCase());
  }
  lines.push('    "Accept": "application/json",');

  for (const [k, v] of Object.entries(serialized.headerParams)) {
    const lower = k.toLowerCase();
    if (addedHeaders.has(lower)) continue;
    if (isSensitiveHeaderName(lower)) {
      const envName =
        lower === 'access_token' || lower === 'access-token'
          ? 'ZAYA_ACCESS_TOKEN'
          : lower === 'client_id' || lower === 'client-id'
          ? 'ZAYA_CLIENT_ID'
          : lower === 'client_secret' || lower === 'client-secret'
          ? 'ZAYA_CLIENT_SECRET'
          : 'ZAYA_AUTH_HEADER';
      lines.push(`    ${JSON.stringify(k)}: os.environ['${envName}'],`);
    } else {
      lines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
  }
  if (operation.requestBody && requestBodyText && requestBodyText.trim()) {
    lines.push('    "Content-Type": "application/json",');
  }
  lines.push('}');

  if (operation.requestBody && requestBodyText && requestBodyText.trim()) {
    lines.push('');
    let pythonPayload: string;
    try {
      pythonPayload = toPythonLiteral(JSON.parse(requestBodyText));
    } catch {
      pythonPayload = requestBodyText;
    }
    lines.push(`payload = ${pythonPayload}`);
    lines.push('');
    lines.push(
      `response = requests.request("${operation.method}", url, headers=headers, json=payload, timeout=15)`
    );
  } else {
    lines.push('');
    lines.push(`response = requests.request("${operation.method}", url, headers=headers, timeout=15)`);
  }

  lines.push('print(response.status_code)');
  lines.push('print(response.json() if response.content else None)');
  return lines.join('\n');
}

export function operationSupportsEmr(
  op: ParsedOperation,
  emr: EmrFilterValue
): boolean {
  if (emr === 'all') return true;
  return op.supportedEmrs.includes(emr);
}

export function filterOperationsByEmr(
  operations: ParsedOperation[],
  emr: EmrFilterValue
): ParsedOperation[] {
  if (emr === 'all') return operations;
  return operations.filter((op) => operationSupportsEmr(op, emr));
}

export function filterTagGroupsByEmr(
  tagGroups: TagGroup[],
  emr: EmrFilterValue
): TagGroup[] {
  if (emr === 'all') return tagGroups;
  return tagGroups
    .map((group) => ({
      ...group,
      operations: group.operations.filter((op) => operationSupportsEmr(op, emr)),
    }))
    .filter((group) => group.operations.length > 0);
}

export function filterTagGroups(
  tagGroups: TagGroup[],
  query: string,
  emr: EmrFilterValue = 'all'
): TagGroup[] {
  const emrGroups = filterTagGroupsByEmr(tagGroups, emr);
  const q = query.trim().toLowerCase();
  if (!q) return emrGroups;

  return emrGroups
    .map((group) => {
      const groupMatches = group.name.toLowerCase().includes(q);
      const filteredOps = groupMatches
        ? group.operations
        : group.operations.filter(
            (op) =>
              op.summary.toLowerCase().includes(q) ||
              op.path.toLowerCase().includes(q) ||
              op.method.toLowerCase().includes(q) ||
              op.id.toLowerCase().includes(q)
          );
      return { ...group, operations: filteredOps };
    })
    .filter((g) => g.operations.length > 0);
}
