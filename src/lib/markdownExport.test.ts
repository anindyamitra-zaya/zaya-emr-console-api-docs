import test from 'node:test';
import assert from 'node:assert/strict';
import { ZAYA_OPENAPI_SPEC } from '../data/zayaOpenApiSpec';
import { findOperationByMethodPath, parseOpenApiSpec } from './openapiParser';
import { generateEndpointMarkdown, generateLlmsTxt } from './markdownExport';

test('generateEndpointMarkdown renders complete, credential-free Markdown with code-formatted enums and no required on responses', () => {
  const parsed = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  const availOp = findOperationByMethodPath(parsed.operations, 'GET', '/v1/availability')!;
  const md = generateEndpointMarkdown(ZAYA_OPENAPI_SPEC, availOp);

  assert.ok(md.includes('`GET /v1/availability`'));
  assert.ok(md.includes('Allowed values: `gaps`, `slots`, `equal_slots`, `block_grid`'));
  assert.ok(md.includes('client_id: $ZAYA_CLIENT_ID'));
  assert.ok(md.includes('access_token: $ZAYA_ACCESS_TOKEN'));
  assert.ok(md.includes('## Responses'));
  assert.ok(md.includes('### 200 —'));

  const responsesSection = md.split('## Responses')[1] || '';
  assert.ok(!responsesSection.includes(', required)'));

  const publicSlots = findOperationByMethodPath(
    parsed.operations,
    'GET',
    '/public/web-booking/{site_key}/appointment-slots'
  )!;
  const pubMd = generateEndpointMarkdown(ZAYA_OPENAPI_SPEC, publicSlots);
  assert.ok(pubMd.includes('Public endpoint — no authentication headers required.'));
  assert.ok(!pubMd.includes('$ZAYA_CLIENT_ID'));
});

test('generateLlmsTxt indexes all 147 operations and Markdown links for AI agents', () => {
  const parsed = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  const llms = generateLlmsTxt(ZAYA_OPENAPI_SPEC, parsed);

  assert.ok(llms.includes('# Zaya EMR API'));
  assert.ok(llms.includes('**Total Operations:** 147'));
  assert.ok(llms.includes('/openapi.json'));
  assert.ok(llms.includes('[GET /v1/patients/{pid}](/docs/preview/get-v1-patients-pid.md)'));
  assert.ok(llms.includes('[GET /v1/availability](/docs/preview/get-v1-availability.md)'));
  assert.ok(llms.includes('[POST /v1/appointments](/docs/preview/post-v1-appointments.md)'));

  const mdLinks = llms.match(/\]\(\/docs\/preview\/[^)]+\.md\)/g) ?? [];
  assert.equal(mdLinks.length, 147);
});
