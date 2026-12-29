import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCurl,
  buildQueryFromJson,
  convertCases,
  convertData,
  decodeBase64Utf8,
  decodeJwt,
  decodeUrl,
  diffLines,
  encodeBase64Utf8,
  encodeUrl,
  explainCron,
  formatPayload,
  generateUuids,
  getTextStats,
  hashAll,
  parseQueryInput,
  parseTimestamp,
  syncParamsToUrl,
  syncUrlToParams,
  testRegex,
  transformLines,
} from '../../dist/domain.mjs';

describe('Data Converter', () => {
  it('converts JSON <-> YAML round-trip', () => {
    const json = JSON.stringify({ name: 'work-deck', count: 3, active: true });
    const yaml = convertData(json, { inputFormat: 'json', outputFormat: 'yaml' });
    const back = convertData(yaml, { inputFormat: 'yaml', outputFormat: 'json', pretty: false });
    assert.equal(back, json);
  });

  it('converts JSON array to Markdown table', () => {
    const md = convertData('[{"a":"x|y","b":1}]', {
      inputFormat: 'json',
      outputFormat: 'markdown',
    });
    assert.ok(md.includes('| a | b |'));
    assert.ok(md.includes('| x\\|y | 1 |'));
  });
});

describe('Visual cURL Builder', () => {
  it('syncs URL and query params two-way', () => {
    const { baseUrl, params } = syncUrlToParams('https://api.example.com/v1?a=1&b=two');
    assert.equal(baseUrl, 'https://api.example.com/v1');
    assert.equal(params.length, 2);
    const rebuilt = syncParamsToUrl(baseUrl, [...params, { key: 'c', value: '3', enabled: true }]);
    assert.equal(rebuilt, 'https://api.example.com/v1?a=1&b=two&c=3');
  });

  it('builds POST JSON cURL with auth and flags', () => {
    const out = buildCurl({
      method: 'POST',
      url: 'https://api.example.com/items',
      params: [],
      headers: [{ key: 'X-Trace', value: '123', enabled: true }],
      auth: { type: 'bearer', token: 'tok_abc' },
      body: { type: 'json', content: '{"ok":true}' },
      flags: { followRedirects: true, includeHeaders: true },
    });
    assert.ok(out.bash.includes('curl -L -i -X POST'));
    assert.ok(out.bash.includes("'Authorization: Bearer tok_abc'"));
    assert.ok(out.bash.includes("'Content-Type: application/json'"));
    assert.ok(out.powershell.startsWith('curl.exe -L -i -X POST'));
  });
});

describe('String & Text Tools', () => {
  it('converts all 7 cases accurately', () => {
    const c = convertCases('hello_world-exampleName');
    assert.equal(c.camelCase, 'helloWorldExampleName');
    assert.equal(c.PascalCase, 'HelloWorldExampleName');
    assert.equal(c.snake_case, 'hello_world_example_name');
    assert.equal(c.SCREAMING_SNAKE_CASE, 'HELLO_WORLD_EXAMPLE_NAME');
    assert.equal(c['kebab-case'], 'hello-world-example-name');
    assert.equal(c['Title Case'], 'Hello World Example Name');
    assert.equal(c['Sentence case'], 'Hello world example name');
  });

  it('handles line transforms and text stats', () => {
    assert.equal(transformLines('b\na\na', 'dedupe'), 'b\na');
    assert.equal(transformLines('b\na', 'sortAsc'), 'a\nb');
    assert.equal(transformLines('a\nb', 'reverse'), 'b\na');
    assert.equal(transformLines('a"b\nc', 'jsonEscape'), 'a\\"b\\nc');
    assert.equal(transformLines('a\\"b\\nc', 'jsonUnescape'), 'a"b\nc');
    const stats = getTextStats('hello world\nsecond');
    assert.equal(stats.words, 3);
    assert.equal(stats.lines, 2);
  });
});

describe('JWT Decoder', () => {
  const b64u = (obj) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

  it('decodes active and expired JWTs with local-only notice', () => {
    const now = 1_700_000_000_000;
    const activeToken = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: '123', iat: 1699999000, exp: 1700003600 })}.sig`;
    const active = decodeJwt(activeToken, now);
    assert.equal(active.status, 'active');
    assert.equal(active.notice, 'Decoded locally — signature not verified');
    assert.equal(active.timestamps.length, 2);

    const expiredToken = `${b64u({ alg: 'HS256' })}.${b64u({ exp: 1699990000 })}.sig`;
    assert.equal(decodeJwt(expiredToken, now).status, 'expired');
  });

  it('rejects malformed JWTs', () => {
    assert.throws(() => decodeJwt('not-a-jwt'), /expected 3 dot-separated/);
  });
});

describe('Base64 & URL Codec', () => {
  it('handles UTF-8 emojis and URL-safe Base64', () => {
    const text = 'Hello 🚀 世界 +/?=';
    const std = encodeBase64Utf8(text, false);
    assert.equal(decodeBase64Utf8(std, false), text);
    const urlSafe = encodeBase64Utf8(text, true);
    assert.ok(!/[+/=]/.test(urlSafe));
    assert.equal(decodeBase64Utf8(urlSafe, true), text);
    assert.equal(decodeUrl(encodeUrl(text)), text);
  });
});

describe('Formatter & Diff', () => {
  it('sorts keys and computes line diff', () => {
    const sorted = formatPayload('{"b":1,"a":2}', 'json', 'sortKeys');
    assert.ok(sorted.indexOf('"a"') < sorted.indexOf('"b"'));
    const d = diffLines('a\nb\nc', 'a\nx\nc\nd');
    assert.equal(d.added, 2);
    assert.equal(d.removed, 1);
    assert.equal(d.unchanged, 2);
  });
});

describe('Epoch, Regex, Cron, Query, Hash', () => {
  it('parses Unix seconds and ISO-8601', () => {
    const res = parseTimestamp('1700000000', 1700000000000);
    assert.equal(res.isoUtc, '2023-11-14T22:13:20.000Z');
    assert.ok(res.zones.some((z) => z.zone === 'UTC'));
  });

  it('tests regex with capture groups', () => {
    const res = testRegex('(\\w+)=(\\d+)', 'g', 'a=1 b=22');
    assert.equal(res.matches.length, 2);
    assert.deepEqual(res.matches[1].groups, ['b', '22']);
  });

  it('explains cron and computes next 5 runs', () => {
    const from = new Date('2026-01-01T00:00:00.000Z');
    const res = explainCron('*/15 * * * *', from, 5);
    assert.equal(res.description, 'Every 15 minutes');
    assert.equal(res.nextRuns.length, 5);
    assert.equal(res.nextRuns[0].utc, '2026-01-01T00:15:00.000Z');
    assert.equal(res.nextRuns[4].utc, '2026-01-01T01:15:00.000Z');
  });

  it('parses and rebuilds query params', () => {
    const parsed = parseQueryInput('https://example.com/p?x=1&tag=a&tag=b');
    assert.deepEqual(parsed.json, { x: '1', tag: ['a', 'b'] });
    const rebuilt = buildQueryFromJson(parsed.baseUrl, JSON.stringify(parsed.json));
    assert.equal(rebuilt, 'https://example.com/p?x=1&tag=a&tag=b');
  });

  it('generates UUIDs and computes SHA hashes', async () => {
    const uuids = generateUuids(3);
    assert.equal(uuids.length, 3);
    assert.match(uuids[0], /^[0-9a-f-]{36}$/);
    const hashes = await hashAll('abc');
    assert.equal(
      hashes['SHA-256'],
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    assert.equal(hashes['SHA-384'].length, 96);
    assert.equal(hashes['SHA-512'].length, 128);
  });
});
