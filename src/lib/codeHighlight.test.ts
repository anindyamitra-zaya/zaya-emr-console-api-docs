import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeCode } from './codeHighlight';

test('tokenizeCode preserves exact characters per line and highlights JSON tokens', () => {
  const sample = JSON.stringify(
    {
      id: 'pol_01J9ZAYAINS99',
      active: true,
      copay_amount: 25.5,
      notes: null,
      address: {
        city: 'New York',
        geo: {
          lat: 40.7128,
        },
      },
      tags: ['vip'],
    },
    null,
    2
  );

  const lines = tokenizeCode(sample, 'json');
  assert.equal(
    lines.map((line) => line.map((tok) => tok.text).join('')).join('\n'),
    sample
  );

  const flat = lines.flat();
  assert.ok(flat.some((t) => t.type === 'key' && t.text === '"id"'));
  assert.ok(flat.some((t) => t.type === 'key' && t.text === '"address"'));
  assert.ok(flat.some((t) => t.type === 'key' && t.text === '"tags"'));
  assert.ok(flat.some((t) => t.type === 'keyLevel2' && t.text === '"city"'));
  assert.ok(flat.some((t) => t.type === 'keyLevel2' && t.text === '"geo"'));
  assert.ok(flat.some((t) => t.type === 'keyLevel3' && t.text === '"lat"'));
  assert.ok(flat.some((t) => t.type === 'bracket' && t.text === '{'));
  assert.ok(flat.some((t) => t.type === 'string' && t.text === '"pol_01J9ZAYAINS99"'));
  assert.ok(flat.some((t) => t.type === 'boolean' && t.text === 'true'));
  assert.ok(flat.some((t) => t.type === 'number' && t.text === '25.5'));
  assert.ok(flat.some((t) => t.type === 'boolean' && t.text === 'null'));
});

test('tokenizeCode preserves exact characters and highlights Python and cURL snippets', () => {
  const py = [
    'import os',
    'import requests',
    'response = requests.request("GET", url, timeout=15)',
    'print(response.json() if response.content else None)',
  ].join('\n');

  const pyLines = tokenizeCode(py, 'python');
  assert.equal(
    pyLines.map((line) => line.map((tok) => tok.text).join('')).join('\n'),
    py
  );
  const pyFlat = pyLines.flat();
  assert.ok(pyFlat.some((t) => t.type === 'keyword' && t.text === 'import'));
  assert.ok(pyFlat.some((t) => t.type === 'function' && t.text === 'request'));
  assert.ok(pyFlat.some((t) => t.type === 'number' && t.text === '15'));
  assert.ok(pyFlat.some((t) => t.type === 'boolean' && t.text === 'None'));

  const curl = [
    'curl -X GET "https://sandbox.api.zayahealth.ai/v1/patients/pat_1/insurance" \\',
    '  -H "x-zaya-client-id: $ZAYA_CLIENT_ID"',
  ].join('\n');

  const curlLines = tokenizeCode(curl, 'curl');
  assert.equal(
    curlLines.map((line) => line.map((tok) => tok.text).join('')).join('\n'),
    curl
  );
  const curlFlat = curlLines.flat();
  assert.ok(curlFlat.some((t) => t.type === 'keyword' && t.text === 'curl'));
  assert.ok(curlFlat.some((t) => t.type === 'flag' && t.text === '-X'));
  assert.ok(curlFlat.some((t) => t.type === 'function' && t.text === 'GET'));
  assert.ok(curlFlat.some((t) => t.type === 'variable' && t.text === '$ZAYA_CLIENT_ID'));
});
