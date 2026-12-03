import test from 'node:test';
import assert from 'node:assert/strict';
import { ZAYA_OPENAPI_SPEC } from '../data/zayaOpenApiSpec';
import { getEditorialOverride } from '../data/editorialOverrides';
import {
  buildMaskedAuthHeaders,
  filterOperationsByEmr,
  filterTagGroups,
  filterTagGroupsByEmr,
  findOperationByMethodPath,
  findOperationBySlug,
  generateCurlSnippet,
  generatePythonSnippet,
  generateSyntheticExample,
  getInitialParamValues,
  getOperationRequestExample,
  getOperationResponseExamples,
  getOperationSlug,
  isEmrFilterValue,
  isSensitiveHeaderName,
  operationSupportsEmr,
  parseOpenApiSpec,
  resolveSchema,
  serializeOperationRequest,
  toPythonLiteral,
} from './openapiParser';

test('OpenAPI inventory contains exactly 147 unique HTTP method + path operations across 25 tag groups', () => {
  const parsed = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  assert.equal(parsed.inventoryAudit.actualCount, 147);
  assert.equal(parsed.inventoryAudit.duplicateKeys.length, 0);
  assert.equal(parsed.inventoryAudit.matchesExpected, true);
  assert.equal(parsed.operations.length, 147);
  assert.equal(parsed.tagGroups.length, 25);

  const uniqueOpIds = new Set(parsed.operations.map((op) => op.id));
  assert.equal(uniqueOpIds.size, 147);
});

test('All $ref schemas resolve cleanly without dangling references', () => {
  const parsed = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  for (const op of parsed.operations) {
    if (op.requestBody) {
      for (const media of Object.values(op.requestBody.content)) {
        const resolved = resolveSchema(ZAYA_OPENAPI_SPEC, media.schema);
        assert.ok(!resolved.description?.startsWith('Unresolved reference'), `Unresolved ref in ${op.id}`);
      }
    }
    for (const resp of Object.values(op.responses)) {
      if (resp.content) {
        for (const media of Object.values(resp.content)) {
          const resolved = resolveSchema(ZAYA_OPENAPI_SPEC, media.schema);
          assert.ok(!resolved.description?.startsWith('Unresolved reference'), `Unresolved response ref in ${op.id}`);
        }
      }
    }
  }
});

test('Key Zaya EMR API endpoints exist with expected contracts and editorial overrides', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);

  const getPatient = findOperationByMethodPath(operations, 'GET', '/v1/patients/{pid}');
  assert.ok(getPatient);
  assert.equal(getPatient.parameters[0].name, 'pid');
  assert.equal(getPatient.parameters[0].required, true);
  assert.ok(getEditorialOverride('GET', '/v1/patients/{pid}'));

  const getAvail = findOperationByMethodPath(operations, 'GET', '/v1/availability');
  assert.ok(getAvail);
  const availParams = new Set(getAvail.parameters.map((p) => p.name));
  for (const expectedParam of [
    'start_date',
    'end_date',
    'provider_ids',
    'location_ids',
    'calculation_method',
    'appointment_type_id',
  ]) {
    assert.ok(availParams.has(expectedParam), `Missing ${expectedParam} on GET /v1/availability`);
  }
  assert.ok(getEditorialOverride('GET', '/v1/availability'));

  const createAppt = findOperationByMethodPath(operations, 'POST', '/v1/appointments');
  assert.ok(createAppt);
  assert.ok(createAppt.responses['202']);
  assert.ok(createAppt.responses['409']);
  assert.ok(createAppt.responses['422']);

  const createBooking = findOperationByMethodPath(operations, 'POST', '/v1/bookings');
  assert.ok(createBooking);
  assert.deepEqual(createBooking.supportedEmrs, ['meditab', 'nextech']);

  const createReferral = findOperationByMethodPath(operations, 'POST', '/v1/referrals');
  assert.ok(createReferral);
  assert.deepEqual(createReferral.supportedEmrs, []);
  assert.ok(createReferral.responses['400']);
  assert.equal(createReferral.responses['200'], undefined);
});

test('Parameter serialization supports path, array query parameters, and validation', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  const getPatient = findOperationByMethodPath(operations, 'GET', '/v1/patients/{pid}')!;
  const serialized = serializeOperationRequest('https://console.zayahealth.ai', getPatient, {
    pid: '51366',
    refresh: 'true',
  });
  assert.equal(
    serialized.fullUrl,
    'https://console.zayahealth.ai/v1/patients/51366?refresh=true'
  );
  assert.equal(serialized.missingRequired.length, 0);
  assert.equal(serialized.validationErrors.length, 0);

  const getPatients = findOperationByMethodPath(operations, 'GET', '/v1/patients')!;
  const serializedPatients = serializeOperationRequest('https://console.zayahealth.ai', getPatients, {
    mrn: '51366',
    include: 'medications,pharmacies',
  });
  assert.equal(
    serializedPatients.fullUrl,
    'https://console.zayahealth.ai/v1/patients?mrn=51366&include=medications&include=pharmacies'
  );
  assert.equal(serializedPatients.missingRequired.length, 0);
  assert.equal(serializedPatients.validationErrors.length, 0);

  const getAvail = findOperationByMethodPath(operations, 'GET', '/v1/availability')!;
  const badAvail = serializeOperationRequest('https://console.zayahealth.ai', getAvail, {
    start_date: '2026-12-10',
    end_date: '',
    buffer: 'abc',
    calculation_method: 'unknown_mode',
  });
  assert.ok(badAvail.missingRequired.includes('end_date'));
  assert.ok(badAvail.validationErrors.some((e) => e.includes('must be an integer')));
  assert.ok(badAvail.validationErrors.some((e) => e.includes('must be one of:')));
});

test('Per-operation auth headers handle account-scoped, org-scoped, and public endpoints without leaking secrets', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);

  // Account-scoped endpoint: client_id + client_secret + access_token
  const createAppt = findOperationByMethodPath(operations, 'POST', '/v1/appointments')!;
  const body = JSON.stringify(getOperationRequestExample(ZAYA_OPENAPI_SPEC, createAppt)?.value, null, 2);
  const params = getInitialParamValues(createAppt);
  const curl = generateCurlSnippet('https://console.zayahealth.ai', createAppt, params, body);
  const py = generatePythonSnippet('https://console.zayahealth.ai', createAppt, params, body);

  assert.ok(curl.includes('client_id: $ZAYA_CLIENT_ID'));
  assert.ok(curl.includes('client_secret: $ZAYA_CLIENT_SECRET'));
  assert.ok(curl.includes('access_token: $ZAYA_ACCESS_TOKEN'));
  assert.ok(py.includes('"client_id": os.environ[\'ZAYA_CLIENT_ID\']'));
  assert.ok(py.includes('"client_secret": os.environ[\'ZAYA_CLIENT_SECRET\']'));
  assert.ok(py.includes('"access_token": os.environ[\'ZAYA_ACCESS_TOKEN\']'));

  // Org-scoped endpoint: client_id + client_secret only (no access_token)
  const listWebhooks = findOperationByMethodPath(operations, 'GET', '/v1/webhooks')!;
  assert.deepEqual(listWebhooks.securitySchemes, ['clientId', 'clientSecret']);
  const whCurl = generateCurlSnippet('https://console.zayahealth.ai', listWebhooks, {});
  assert.ok(whCurl.includes('client_id: $ZAYA_CLIENT_ID'));
  assert.ok(whCurl.includes('client_secret: $ZAYA_CLIENT_SECRET'));
  assert.ok(!whCurl.includes('access_token: $ZAYA_ACCESS_TOKEN'));

  // Public unauthenticated endpoint: zero auth headers
  const publicSlots = findOperationByMethodPath(
    operations,
    'GET',
    '/public/web-booking/{site_key}/appointment-slots'
  )!;
  assert.deepEqual(publicSlots.securitySchemes, []);
  const pubCurl = generateCurlSnippet(
    'https://console.zayahealth.ai',
    publicSlots,
    getInitialParamValues(publicSlots)
  );
  const pubPy = generatePythonSnippet(
    'https://console.zayahealth.ai',
    publicSlots,
    getInitialParamValues(publicSlots)
  );
  assert.ok(!pubCurl.includes('client_id'));
  assert.ok(!pubCurl.includes('client_secret'));
  assert.ok(!pubCurl.includes('access_token'));
  assert.ok(!pubPy.includes('import os'));

  const masked = buildMaskedAuthHeaders(
    {
      clientId: 'zaya_client_0199',
      clientSecret: 'zaya_secret_998877',
      accessToken: 'at_zaya_554433',
    },
    createAppt.securitySchemes
  );
  assert.ok(masked['client_id'].includes('••••••'));
  assert.ok(masked['client_secret'].includes('••••••'));
  assert.ok(masked['access_token'].includes('••••••'));
  assert.ok(!masked['client_secret'].includes('998877'));
  assert.ok(!masked['access_token'].includes('554433'));

  const publicMasked = buildMaskedAuthHeaders(
    { clientId: 'abc', clientSecret: 'def', accessToken: 'ghi' },
    publicSlots.securitySchemes
  );
  assert.deepEqual(publicMasked, {});
});

test('Slug routing, search filtering, and examples work across all 147 endpoints', () => {
  const { operations, tagGroups } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  const slug = getOperationSlug('GET', '/v1/availability');
  assert.equal(slug, 'get-v1-availability');
  const found = findOperationBySlug(operations, slug);
  assert.equal(found?.path, '/v1/availability');

  const availSearch = filterTagGroups(tagGroups, 'availability');
  assert.ok(availSearch.some((g) => g.operations.some((op) => op.path === '/v1/availability')));

  const createAppt = findOperationByMethodPath(operations, 'POST', '/v1/appointments')!;
  const respEx = getOperationResponseExamples(ZAYA_OPENAPI_SPEC, createAppt);
  assert.ok(respEx.some((r) => r.status === '202' && r.example?.source === 'documented'));
  const synth = generateSyntheticExample(ZAYA_OPENAPI_SPEC, ZAYA_OPENAPI_SPEC.components.schemas.Patient);
  assert.equal(typeof synth, 'object');
});

test('All parameters across 147 endpoints and all schema properties have non-empty descriptions', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);

  for (const op of operations) {
    for (const param of op.parameters) {
      assert.ok(
        typeof param.description === 'string' && param.description.trim().length > 0,
        `Missing description on parameter "${param.name}" in ${op.method} ${op.path}`
      );
    }
  }

  function checkSchema(schema: any, pathLabel: string) {
    if (!schema || typeof schema !== 'object') return;
    if (schema.properties) {
      for (const [propName, propSchema] of Object.entries<any>(schema.properties)) {
        assert.ok(
          typeof propSchema.description === 'string' && propSchema.description.trim().length > 0,
          `Missing description on schema property "${pathLabel}.${propName}"`
        );
        checkSchema(propSchema, `${pathLabel}.${propName}`);
      }
    }
    if (schema.items) checkSchema(schema.items, `${pathLabel}[]`);
    if (Array.isArray(schema.allOf)) {
      schema.allOf.forEach((sub: any, idx: number) => checkSchema(sub, `${pathLabel}.allOf[${idx}]`));
    }
    if (Array.isArray(schema.oneOf)) {
      schema.oneOf.forEach((sub: any, idx: number) => checkSchema(sub, `${pathLabel}.oneOf[${idx}]`));
    }
    if (Array.isArray(schema.anyOf)) {
      schema.anyOf.forEach((sub: any, idx: number) => checkSchema(sub, `${pathLabel}.anyOf[${idx}]`));
    }
  }

  for (const [schemaName, schema] of Object.entries(ZAYA_OPENAPI_SPEC.components.schemas)) {
    checkSchema(schema, schemaName);
  }
});

test('EMR compatibility filtering matches exact spec counts: all=147, ecw=102, meditab=43, nextech=44, empty=40', () => {
  const { operations, tagGroups } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);

  assert.equal(isEmrFilterValue('all'), true);
  assert.equal(isEmrFilterValue('ecw'), true);
  assert.equal(isEmrFilterValue('meditab'), true);
  assert.equal(isEmrFilterValue('nextech'), true);
  assert.equal(isEmrFilterValue('unknown'), false);

  const allOps = filterOperationsByEmr(operations, 'all');
  const ecwOps = filterOperationsByEmr(operations, 'ecw');
  const meditabOps = filterOperationsByEmr(operations, 'meditab');
  const nextechOps = filterOperationsByEmr(operations, 'nextech');
  const emptyEmrOps = operations.filter((op) => op.supportedEmrs.length === 0);

  assert.equal(allOps.length, 147);
  assert.equal(ecwOps.length, 102);
  assert.equal(meditabOps.length, 43);
  assert.equal(nextechOps.length, 44);
  assert.equal(emptyEmrOps.length, 40);

  const ecwGroups = filterTagGroupsByEmr(tagGroups, 'ecw');
  const meditabGroups = filterTagGroupsByEmr(tagGroups, 'meditab');
  const nextechGroups = filterTagGroupsByEmr(tagGroups, 'nextech');

  assert.ok(ecwGroups.some((g) => g.name === 'Telephone Config'));
  assert.equal(meditabGroups.some((g) => g.name === 'Telephone Config'), false);
  assert.equal(nextechGroups.some((g) => g.name === 'Telephone Config'), false);
  assert.equal(nextechGroups.some((g) => g.name === 'Web Booking'), true);
  assert.equal(ecwGroups.some((g) => g.name === 'Web Booking'), false);

  const meditabBlocksOp = findOperationByMethodPath(
    operations,
    'POST',
    '/v1/account/meditab-schedule-blocks/fetch'
  )!;
  assert.equal(operationSupportsEmr(meditabBlocksOp, 'meditab'), true);
  assert.equal(operationSupportsEmr(meditabBlocksOp, 'ecw'), false);
  assert.equal(operationSupportsEmr(meditabBlocksOp, 'nextech'), false);

  const referralOp = findOperationByMethodPath(operations, 'POST', '/v1/referrals')!;
  assert.equal(operationSupportsEmr(referralOp, 'all'), true);
  assert.equal(operationSupportsEmr(referralOp, 'ecw'), false);
  assert.equal(operationSupportsEmr(referralOp, 'meditab'), false);
  assert.equal(operationSupportsEmr(referralOp, 'nextech'), false);
});

test('AppointmentCreateCobalt is removed and EMR-specific appointment schemas and examples are configured', () => {
  assert.equal(ZAYA_OPENAPI_SPEC.components.schemas.AppointmentCreateCobalt, undefined);
  const rawSpecText = JSON.stringify(ZAYA_OPENAPI_SPEC);
  assert.equal(rawSpecText.includes('AppointmentCreateCobalt'), false);

  const apptReq = ZAYA_OPENAPI_SPEC.components.schemas.AppointmentCreateRequest;
  assert.ok(Array.isArray(apptReq.anyOf));
  assert.equal(apptReq.anyOf.length, 3);

  const variantRefs = apptReq.anyOf.map((v) => v.$ref);
  assert.deepEqual(variantRefs, [
    '#/components/schemas/AppointmentCreateNative',
    '#/components/schemas/AppointmentCreateMeditab',
    '#/components/schemas/AppointmentCreatePracticePlus',
  ]);

  assert.deepEqual(ZAYA_OPENAPI_SPEC.components.schemas.AppointmentCreateNative['x-emrs'], ['ecw']);
  assert.deepEqual(ZAYA_OPENAPI_SPEC.components.schemas.AppointmentCreateMeditab['x-emrs'], ['meditab']);
  assert.deepEqual(ZAYA_OPENAPI_SPEC.components.schemas.AppointmentCreatePracticePlus['x-emrs'], ['nextech']);

  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  const createAppt = findOperationByMethodPath(operations, 'POST', '/v1/appointments')!;
  const ecwEx = getOperationRequestExample(ZAYA_OPENAPI_SPEC, createAppt, 'ecw')?.value as Record<string, unknown>;
  const meditabEx = getOperationRequestExample(ZAYA_OPENAPI_SPEC, createAppt, 'meditab')?.value as Record<string, unknown>;
  const nextechEx = getOperationRequestExample(ZAYA_OPENAPI_SPEC, createAppt, 'nextech')?.value as Record<string, unknown>;

  assert.equal(ecwEx?.visit_type, 'ESTPT');
  assert.equal(meditabEx?.visit_type, 'FU');
  assert.equal(nextechEx?.appointment_type_id, '45');
});

test('All 7 legacy routes are marked (Legacy) and deprecated with zero Cobalt references', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  const expectedLegacyKeys = [
    'GET /v1/webhook',
    'POST /v1/webhook',
    'DELETE /v1/webhook/{wid}',
    'POST /v1/webhook/rotate-secret',
    'POST /v1/webhook/test',
    'GET /v1/link/token/exchange',
    'POST /v1/access-token/rotate',
  ];

  for (const key of expectedLegacyKeys) {
    const [method, path] = key.split(' ') as ['GET' | 'POST' | 'DELETE', string];
    const op = findOperationByMethodPath(operations, method, path);
    assert.ok(op, `Missing legacy operation ${key}`);
    assert.equal(op.deprecated, true, `${key} should be marked deprecated`);
    assert.ok(op.summary.includes('(Legacy)'), `${key} summary should include (Legacy)`);
  }

  for (const op of operations) {
    assert.equal(/\bcobalt\b/i.test(op.summary), false, `Found Cobalt in summary of ${op.id}`);
    assert.equal(/\bcobalt\b/i.test(op.description), false, `Found Cobalt in description of ${op.id}`);
  }
});

test('Endpoint descriptions are 2-5 plain-language sentences and parameter/property descriptions are 8-10 word sentences', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);

  const countSentences = (text: string) =>
    text
      .trim()
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.trim().length > 0).length;

  const countWords = (text: string) =>
    text
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

  for (const op of operations) {
    const sentences = countSentences(op.description);
    assert.ok(
      sentences >= 2 && sentences <= 5,
      `${op.method} ${op.path} description has ${sentences} sentences (expected 2-5)`
    );
    assert.equal(
      /\b[a-z]+_[a-z0-9_]+\b/.test(op.description),
      false,
      `${op.method} ${op.path} description contains snake_case variable name: ${op.description}`
    );
    assert.equal(
      /\/v1\/|\/public\//.test(op.description),
      false,
      `${op.method} ${op.path} description contains raw URL path: ${op.description}`
    );

    for (const param of op.parameters) {
      const desc = param.description?.trim() ?? '';
      const words = countWords(desc);
      assert.ok(
        words >= 8 && words <= 10,
        `Param ${param.name} on ${op.method} ${op.path} has ${words} words (expected 8-10): "${desc}"`
      );
      assert.ok(
        /^[A-Z]/.test(desc) && desc.endsWith('.'),
        `Param ${param.name} on ${op.method} ${op.path} is not a proper sentence: "${desc}"`
      );
      const allowed = param.schema.enum ?? param.schema.items?.enum;
      if (allowed && allowed.length > 0) {
        assert.equal(
          desc.includes('`'),
          false,
          `Param ${param.name} on ${op.method} ${op.path} should not repeat allowed values in description: "${desc}"`
        );
      }
    }
  }

  function checkSchemaDescriptions(schema: any, label: string) {
    if (!schema || typeof schema !== 'object') return;
    if (schema.properties) {
      for (const [propName, propSchema] of Object.entries<any>(schema.properties)) {
        const desc = (propSchema.description ?? '').trim();
        const words = countWords(desc);
        assert.ok(
          words >= 8 && words <= 10,
          `Schema prop ${label}.${propName} has ${words} words (expected 8-10): "${desc}"`
        );
        assert.ok(
          /^[A-Z]/.test(desc) && desc.endsWith('.'),
          `Schema prop ${label}.${propName} is not a proper sentence: "${desc}"`
        );
        const allowed = propSchema.enum ?? propSchema.items?.enum;
        if (allowed && allowed.length > 0) {
          assert.equal(
            desc.includes('`'),
            false,
            `Schema prop ${label}.${propName} should not repeat allowed values in description: "${desc}"`
          );
        }
        checkSchemaDescriptions(propSchema, `${label}.${propName}`);
      }
    }
    if (schema.items) checkSchemaDescriptions(schema.items, `${label}[]`);
    if (Array.isArray(schema.allOf)) schema.allOf.forEach((s: any, i: number) => checkSchemaDescriptions(s, `${label}.allOf[${i}]`));
    if (Array.isArray(schema.oneOf)) schema.oneOf.forEach((s: any, i: number) => checkSchemaDescriptions(s, `${label}.oneOf[${i}]`));
    if (Array.isArray(schema.anyOf)) schema.anyOf.forEach((s: any, i: number) => checkSchemaDescriptions(s, `${label}.anyOf[${i}]`));
  }

  for (const [name, schema] of Object.entries(ZAYA_OPENAPI_SPEC.components.schemas)) {
    checkSchemaDescriptions(schema, name);
  }
});

test('All API titles are unique 2-5 word labels and all response descriptions are 2-3 words', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  const countWords = (text: string) =>
    text
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

  const seenTitles = new Set<string>();
  for (const op of operations) {
    const titleWords = countWords(op.summary);
    assert.ok(
      titleWords >= 2 && titleWords <= 5,
      `API title for ${op.method} ${op.path} has ${titleWords} words (expected 2-5): "${op.summary}"`
    );
    assert.equal(
      seenTitles.has(op.summary),
      false,
      `Duplicate API title "${op.summary}" on ${op.method} ${op.path}`
    );
    seenTitles.add(op.summary);

    for (const [status, resp] of Object.entries(op.responses)) {
      const respWords = countWords(resp.description ?? '');
      assert.ok(
        respWords >= 2 && respWords <= 3,
        `Response ${status} on ${op.method} ${op.path} has ${respWords} words (expected 2-3): "${resp.description}"`
      );
    }
  }

  assert.equal(findOperationByMethodPath(operations, 'GET', '/v1/providers')?.summary, 'List providers');
  assert.equal(findOperationByMethodPath(operations, 'GET', '/v1/locations')?.summary, 'List locations');
  assert.equal(findOperationByMethodPath(operations, 'GET', '/v1/visit-types')?.summary, 'List visit types');
  assert.equal(findOperationByMethodPath(operations, 'GET', '/v1/visit-statuses')?.summary, 'List visit statuses');
});

test('Authentication security scheme descriptions are each a single sentence', () => {
  const countSentences = (text: string) =>
    text
      .trim()
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.trim().length > 0).length;

  for (const key of ['clientId', 'clientSecret', 'accessToken'] as const) {
    const desc = ZAYA_OPENAPI_SPEC.components.securitySchemes[key].description ?? '';
    assert.equal(countSentences(desc), 1, `Security scheme ${key} must be a single sentence: "${desc}"`);
  }
});

test('Create a patient request schema defines proper allowed values', () => {
  const props = ZAYA_OPENAPI_SPEC.components.schemas.PatientCreateRequest.properties!;
  assert.deepEqual(props.sex.enum, ['m', 'f', 'u', 'male', 'female', 'unknown']);
  assert.deepEqual(props.gender.enum, ['m', 'f', 'u', 'male', 'female', 'unknown']);
  assert.deepEqual(props.language.enum, ['English', 'Spanish', 'decline']);
  assert.ok(Array.isArray(props.race.enum) && props.race.enum.includes('decline'));
  assert.ok(Array.isArray(props.ethnicity.enum) && props.ethnicity.enum.includes('decline'));
  assert.deepEqual(props.responsible_party.enum, ['self', 'spouse', 'parent', 'guardian', 'other']);
});

test('Python snippets serialize valid Python literals (True/False/None) across all 147 operations', () => {
  assert.equal(
    toPythonLiteral({ active: true, archived: false, notes: null, count: 2 }),
    '{\n    "active": True,\n    "archived": False,\n    "notes": None,\n    "count": 2\n}'
  );

  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  for (const op of operations) {
    const reqEx = getOperationRequestExample(ZAYA_OPENAPI_SPEC, op);
    const bodyText = reqEx ? JSON.stringify(reqEx.value, null, 2) : undefined;
    const py = generatePythonSnippet(
      'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
      op,
      getInitialParamValues(op),
      bodyText
    );
    assert.equal(
      /:\s*(true|false|null)\b/.test(py),
      false,
      `Found un-converted JSON literal in Python snippet for ${op.method} ${op.path}:\n${py}`
    );
  }
});

test('Sensitive header parameters are never pre-filled with dummy examples or emitted as literal secrets', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);
  assert.equal(isSensitiveHeaderName('access_token'), true);
  assert.equal(isSensitiveHeaderName('Authorization'), true);
  assert.equal(isSensitiveHeaderName('x-request-id'), false);

  const listWebhookEvents = findOperationByMethodPath(operations, 'GET', '/v1/webhook-events')!;
  const initialParams = getInitialParamValues(listWebhookEvents);
  assert.equal(initialParams.access_token, '');

  const curl = generateCurlSnippet(
    'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
    listWebhookEvents,
    { access_token: 'at_should_never_leak' }
  );
  const py = generatePythonSnippet(
    'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
    listWebhookEvents,
    { access_token: 'at_should_never_leak' }
  );
  assert.equal(curl.includes('at_should_never_leak'), false);
  assert.equal(py.includes('at_should_never_leak'), false);
  assert.ok(curl.includes('access_token: $ZAYA_ACCESS_TOKEN'));
  assert.ok(py.includes('"access_token": os.environ[\'ZAYA_ACCESS_TOKEN\']'));
});

test('Parameter serialization validates booleans, array item enums, numeric bounds, and patterns', () => {
  const { operations } = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);

  const getPatient = findOperationByMethodPath(operations, 'GET', '/v1/patients/{pid}')!;
  const badBool = serializeOperationRequest(
    'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
    getPatient,
    { pid: '51366', refresh: 'yes' }
  );
  assert.ok(badBool.validationErrors.some((e) => e.includes('must be "true" or "false"')));

  const getPatients = findOperationByMethodPath(operations, 'GET', '/v1/patients')!;
  const badArrayEnum = serializeOperationRequest(
    'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
    getPatients,
    { include: 'medications,invalid_field' }
  );
  assert.ok(badArrayEnum.validationErrors.some((e) => e.includes('invalid value "invalid_field"')));

  const belowMin = serializeOperationRequest(
    'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
    getPatients,
    { page: '0' }
  );
  assert.ok(belowMin.validationErrors.some((e) => e.includes('at least 1')));

  const patternOp = {
    ...getPatient,
    parameters: [
      {
        name: 'code',
        in: 'query' as const,
        schema: { type: 'string', pattern: '^[A-Z]{3}$' },
      },
    ],
  };
  const badPattern = serializeOperationRequest(
    'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
    patternOp,
    { code: '123' }
  );
  assert.ok(badPattern.validationErrors.some((e) => e.includes('does not match expected format')));
});



