import { OpenApiSchema, OpenApiSpec, ParsedOperation } from '../types/openapi';
import { getEditorialOverride } from '../data/editorialOverrides';
import {
  generateCurlSnippet,
  getInitialParamValues,
  getOperationRequestExample,
  getOperationResponseExamples,
  getRefName,
  ParsedSpecResult,
  resolveSchema,
} from './openapiParser';

function formatTypeLabel(schema: OpenApiSchema): string {
  if (schema.oneOf) return 'oneOf';
  if (schema.anyOf) return 'anyOf';
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : ['object'];
  const isNullable = types.includes('null');
  const nonNullTypes = types.filter((t) => t !== 'null');
  const primary = nonNullTypes[0] ?? 'null';

  if (primary === 'array' && schema.items) {
    const itemType = schema.items.$ref
      ? getRefName(schema.items.$ref)
      : schema.items.oneOf
      ? 'oneOf'
      : schema.items.anyOf
      ? 'anyOf'
      : Array.isArray(schema.items.type)
      ? schema.items.type.join(' | ')
      : schema.items.type ?? 'object';
    const others = nonNullTypes.slice(1);
    return [`array<${itemType}>`, ...others, ...(isNullable ? ['null'] : [])].join(' | ');
  }
  const base = types.join(' | ');
  return schema.format ? `${base} (${schema.format})` : base;
}

function formatInlineCodeValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((item) => formatInlineCodeValue(item)).join(', ');
  return JSON.stringify(value);
}

function renderSchemaFieldsMarkdown(
  spec: OpenApiSpec,
  schema: OpenApiSchema | undefined,
  depth = 0,
  visited: Set<string> = new Set(),
  lines: string[] = [],
  showRequired = true
): string[] {
  if (!schema || depth > 4) return lines;

  if (schema.$ref && visited.has(schema.$ref)) {
    return lines;
  }
  const nextVisited = new Set(visited);
  if (schema.$ref) nextVisited.add(schema.$ref);

  const resolved = resolveSchema(spec, schema, visited);
  const variants = resolved.oneOf ?? resolved.anyOf;
  const effective = variants ? resolveSchema(spec, variants[0], nextVisited) : resolved;

  const indent = '  '.repeat(depth);
  const requiredSet = new Set(effective.required ?? []);

  if (effective.properties) {
    for (const [propName, propSchema] of Object.entries(effective.properties)) {
      const propResolved = resolveSchema(spec, propSchema, nextVisited);
      const isReq = showRequired && requiredSet.has(propName);
      const badges: string[] = [formatTypeLabel(propResolved)];
      if (isReq) badges.push('required');
      if (propResolved.nullable) badges.push('nullable');
      if (propResolved.default !== undefined) {
        badges.push(`default: \`${formatInlineCodeValue(propResolved.default)}\``);
      }
      const allowed = propResolved.enum?.map((v) => `\`${String(v)}\``).join(', ');
      const allowedText = allowed ? ` Allowed values: ${allowed}.` : '';
      const desc = propResolved.description || `${propName} field.`;

      lines.push(`${indent}- \`${propName}\` (${badges.join(', ')}): ${desc}${allowedText}`);

      const propIsArray =
        propResolved.type === 'array' ||
        (Array.isArray(propResolved.type) && propResolved.type.includes('array'));
      if (propResolved.properties || propResolved.oneOf || propResolved.anyOf) {
        renderSchemaFieldsMarkdown(spec, propSchema, depth + 1, nextVisited, lines, showRequired);
      } else if (propIsArray && propResolved.items) {
        const itemResolved = resolveSchema(spec, propResolved.items, nextVisited);
        if (itemResolved.properties) {
          renderSchemaFieldsMarkdown(spec, propResolved.items, depth + 1, nextVisited, lines, showRequired);
        }
      }
    }
  } else if (
    (effective.type === 'array' ||
      (Array.isArray(effective.type) && effective.type.includes('array'))) &&
    effective.items
  ) {
    renderSchemaFieldsMarkdown(spec, effective.items, depth, nextVisited, lines, showRequired);
  }

  return lines;
}

export function generateEndpointMarkdown(spec: OpenApiSpec, operation: ParsedOperation): string {
  const editorial = getEditorialOverride(operation.method, operation.path);
  const apiBase = spec.servers[0]?.url || 'https://zaya-emr-console-zjj2qolkja-uc.a.run.app';
  const lines: string[] = [];

  lines.push(`# ${operation.summary}`);
  lines.push('');
  lines.push(`**Endpoint:** \`${operation.method} ${operation.path}\`  `);
  lines.push(`**Resource Group:** ${operation.tag}  `);
  lines.push(`**Operation ID:** \`${operation.id}\`  `);
  lines.push(`**Documentation URL:** \`/docs/preview/${operation.slug}\``);
  if (operation.deprecated) {
    lines.push('**Status:** DEPRECATED');
  }
  lines.push('');
  lines.push(editorial?.overviewNote || operation.description);
  lines.push('');

  if (editorial?.sections && editorial.sections.length > 0) {
    for (const sec of editorial.sections) {
      lines.push(`## ${sec.title}`);
      lines.push('');
      lines.push(sec.body);
      if (sec.bullets && sec.bullets.length > 0) {
        lines.push('');
        for (const b of sec.bullets) {
          lines.push(`- **${b.label}:** ${b.detail}`);
        }
      }
      if (sec.relatedLinks && sec.relatedLinks.length > 0) {
        lines.push('');
        for (const rel of sec.relatedLinks) {
          lines.push(`- Related: \`${rel.method} ${rel.path}\` — ${rel.note}`);
        }
      }
      lines.push('');
    }
  }

  lines.push('## Authentication');
  lines.push('');
  if (operation.securitySchemes.length === 0) {
    lines.push('Public endpoint — no authentication headers required.');
  } else {
    for (const schemeName of operation.securitySchemes) {
      const scheme = spec.components.securitySchemes[schemeName];
      if (!scheme) continue;
      const detail =
        scheme.type === 'http'
          ? `HTTP ${scheme.scheme} (${scheme.bearerFormat ?? 'token'})`
          : `${scheme.type} in ${scheme.in}: \`${scheme.name}\``;
      lines.push(`- \`${schemeName}\` (${detail}): ${scheme.description ?? ''}`);
    }
  }
  lines.push('');

  if (operation.parameters.length > 0) {
    lines.push('## Parameters');
    lines.push('');
    for (const param of operation.parameters) {
      const typeLabel = formatTypeLabel(param.schema);
      const meta: string[] = [param.in, typeLabel];
      if (param.required) meta.push('required');
      if (param.schema.default !== undefined) {
        meta.push(`default: \`${formatInlineCodeValue(param.schema.default)}\``);
      }
      const allowedList = param.schema.enum ?? param.schema.items?.enum;
      const allowedText = allowedList
        ? ` Allowed values: ${allowedList.map((v) => `\`${String(v)}\``).join(', ')}.`
        : '';
      const desc = param.description || `${param.name} parameter.`;
      lines.push(`- \`${param.name}\` (${meta.join(', ')}): ${desc}${allowedText}`);
    }
    lines.push('');
  }

  const reqExample = getOperationRequestExample(spec, operation);
  if (operation.requestBody) {
    lines.push(`## Request Body${operation.requestBody.required ? ' (required)' : ''}`);
    lines.push('');
    const firstMedia = Object.entries(operation.requestBody.content)[0];
    if (firstMedia?.[1].schema) {
      lines.push(...renderSchemaFieldsMarkdown(spec, firstMedia[1].schema));
      lines.push('');
    }
    if (reqExample) {
      lines.push('### Request Example');
      lines.push('');
      lines.push('```json');
      lines.push(JSON.stringify(reqExample.value, null, 2));
      lines.push('```');
      lines.push('');
    }
  }

  lines.push('## cURL Example');
  lines.push('');
  lines.push('```bash');
  lines.push(
    generateCurlSnippet(
      apiBase,
      operation,
      getInitialParamValues(operation),
      reqExample ? JSON.stringify(reqExample.value, null, 2) : ''
    )
  );
  lines.push('```');
  lines.push('');

  lines.push('## Responses');
  lines.push('');
  const respExamples = getOperationResponseExamples(spec, operation);
  for (const [status, resp] of Object.entries(operation.responses)) {
    lines.push(`### ${status} — ${resp.description}`);
    lines.push('');
    const firstMedia = resp.content ? Object.entries(resp.content)[0] : undefined;
    if (firstMedia?.[1].schema) {
      lines.push(...renderSchemaFieldsMarkdown(spec, firstMedia[1].schema, 0, new Set(), [], false));
      lines.push('');
    }
    const matchingEx = respExamples.find((r) => r.status === status);
    if (matchingEx?.example) {
      lines.push('```json');
      lines.push(JSON.stringify(matchingEx.example.value, null, 2));
      lines.push('```');
      lines.push('');
    }
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function generateLlmsTxt(spec: OpenApiSpec, parsed: ParsedSpecResult): string {
  const lines: string[] = [];
  lines.push(`# ${spec.info.title} (v${spec.info.version})`);
  lines.push('');
  lines.push(`> ${spec.info.description}`);
  lines.push('');
  lines.push('## API Overview & Conventions');
  lines.push('');
  lines.push(`- **OpenAPI Spec JSON:** \`/openapi.json\``);
  lines.push(`- **Interactive Reference:** \`/docs/preview\``);
  lines.push(`- **Total Operations:** ${parsed.inventoryAudit.actualCount}`);
  lines.push(
    `- **Authentication:** Pass \`client_id\`, \`client_secret\`, and \`access_token\` headers (hyphenated aliases \`client-id\`, \`client-secret\`, \`access-token\` are also accepted). Organization-scoped routes omit \`access_token\`; \`/public/web-booking/*\` routes are unauthenticated.`
  );
  lines.push(
    `- **Async Writes & EMR Coverage:** Reads serve from Zaya's synced cache unless noted; writes queue async jobs (\`202 Accepted\`) tracked via \`GET /v1/jobs/{job_id}\` and webhooks. Each operation declares \`x-emrs\` (\`ecw\`, \`meditab\`, \`nextech\`, or \`[]\` for routes without a production adapter).`
  );
  lines.push('');
  lines.push('## Endpoints by Resource Group');
  lines.push('');

  for (const group of parsed.tagGroups) {
    lines.push(`### ${group.name} (${group.operations.length})`);
    if (group.description) {
      lines.push('');
      lines.push(group.description);
    }
    lines.push('');
    for (const op of group.operations) {
      const deprecatedTag = op.deprecated ? ' [DEPRECATED]' : '';
      lines.push(
        `- [${op.method} ${op.path}](/docs/preview/${op.slug}.md): ${op.summary}${deprecatedTag} — ${op.description}`
      );
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}
