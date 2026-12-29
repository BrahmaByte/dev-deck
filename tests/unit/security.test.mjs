import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  buildCurl,
  convertData,
  diffLines,
  escapeCsvCell,
  MAX_CONVERTER_BYTES,
  MAX_DIFF_BYTES,
  MAX_REGEX_BYTES,
  parseSafeYaml,
  posixSingleQuote,
  powershellSingleQuote,
  testRegex,
} from '../../dist/domain.mjs';
import { normalizeToolArg, validateWebviewMessage } from '../../dist/ext-test/messages.mjs';
import { buildWebviewHtml } from '../../dist/ext-test/webviewHtml.mjs';

describe('Security: cURL Escaping & CRLF Guards', () => {
  it('safely quotes shell metacharacters in POSIX and PowerShell', () => {
    const payload = '$(whoami) `id` $ENV \'single\' "double"';
    assert.equal(posixSingleQuote(payload), "'$(whoami) `id` $ENV '\\''single'\\'' \"double\"'");
    assert.equal(powershellSingleQuote(payload), "'$(whoami) `id` $ENV ''single'' \"double\"'");
  });

  it('rejects CRLF injection in URL and headers', () => {
    assert.throws(
      () =>
        buildCurl({
          method: 'GET',
          url: 'https://example.com/\r\nX-Injected: 1',
          params: [],
          headers: [],
          auth: { type: 'none' },
          body: { type: 'none' },
          flags: { followRedirects: false, includeHeaders: false },
        }),
      /CR\/LF/
    );

    assert.throws(
      () =>
        buildCurl({
          method: 'GET',
          url: 'https://example.com',
          params: [],
          headers: [{ key: 'X-Test', value: 'ok\nEvil: 1', enabled: true }],
          auth: { type: 'none' },
          body: { type: 'none' },
          flags: { followRedirects: false, includeHeaders: false },
        }),
      /CR\/LF/
    );
  });
});

describe('Security: YAML Safe Schema & DoS Guards', () => {
  it('rejects unsafe custom tags like !!js/function', () => {
    assert.throws(
      () => parseSafeYaml('fn: !!js/function "function() { return 1; }"'),
      /Unsafe or custom YAML tags/
    );
  });

  it('blocks Billion Laughs nested alias bombs', () => {
    const bomb = [
      'a: &a ["lol", "lol", "lol", "lol"]',
      'b: &b [*a, *a, *a, *a]',
      'c: &c [*b, *b, *b, *b]',
    ].join('\n');
    assert.throws(() => parseSafeYaml(bomb), /alias expansion/i);
  });

  it('rejects excessive nesting depth', () => {
    const deep = '['.repeat(40) + '1' + ']'.repeat(40);
    assert.throws(() => parseSafeYaml(deep), /maximum nesting depth/i);
  });
});

describe('Security: CSV RFC 4180 & Excel Formula Neutralization', () => {
  it('neutralizes leading =, +, -, @, tab, CR when enabled', () => {
    assert.equal(escapeCsvCell('=CMD()', true), "'=CMD()");
    assert.equal(escapeCsvCell('+1+1', true), "'+1+1");
    assert.equal(escapeCsvCell('-2', true), "'-2");
    assert.equal(escapeCsvCell('@SUM(A1)', true), "'@SUM(A1)");
    assert.equal(escapeCsvCell('\tfoo', true), "'\tfoo");
    assert.equal(escapeCsvCell('a,"b"', true), '"a,""b"""');
    assert.equal(escapeCsvCell('=CMD()', false), '=CMD()');
  });
});

describe('Security: Size Caps', () => {
  it('enforces 256 KB converter cap, 100 KB diff cap, 50 KB regex cap', () => {
    assert.throws(
      () =>
        convertData('a'.repeat(MAX_CONVERTER_BYTES + 10), {
          inputFormat: 'json',
          outputFormat: 'yaml',
        }),
      /256 KB/
    );
    assert.throws(() => diffLines('a'.repeat(MAX_DIFF_BYTES + 10), ''), /100 KB/);
    assert.throws(() => testRegex('a', 'g', 'a'.repeat(MAX_REGEX_BYTES + 10)), /50 KB/);
  });
});

describe('Security: Webview Message Validation & CSP', () => {
  it('accepts allowlisted messages and rejects unknown actions or extra fields', () => {
    assert.deepEqual(validateWebviewMessage({ action: 'ready' }), { action: 'ready' });
    assert.deepEqual(validateWebviewMessage({ action: 'copy', text: 'hi' }), {
      action: 'copy',
      text: 'hi',
    });
    assert.deepEqual(validateWebviewMessage({ action: 'selectTool', tool: 'jwt' }), {
      action: 'selectTool',
      tool: 'jwt',
    });
    assert.equal(validateWebviewMessage({ action: 'exec', cmd: 'ls' }), null);
    assert.equal(validateWebviewMessage({ action: 'ready', extra: 1 }), null);
    assert.equal(validateWebviewMessage({ action: 'selectTool', tool: '../etc' }), null);
    assert.equal(normalizeToolArg({ tool: 'curl' }), 'curl');
    assert.equal(normalizeToolArg({ tool: 'evil' }), 'hub');
  });

  it('generates strict nonce-based CSP HTML', () => {
    const html = buildWebviewHtml({
      cspSource: 'vscode-webview://test',
      scriptUri: 'vscode-webview://test/webview.js',
      stylesCss: 'body{}',
      iconsSvg: '<svg></svg>',
      initialTool: 'hub',
      nonce: 'abc123nonce',
    });
    assert.ok(
      html.includes(
        "default-src 'none'; style-src 'nonce-abc123nonce'; script-src 'nonce-abc123nonce'; img-src vscode-webview://test data:;"
      )
    );
    assert.ok(html.includes('<style nonce="abc123nonce">'));
    assert.ok(html.includes('<script nonce="abc123nonce"'));
  });

  it('contains zero innerHTML, outerHTML, eval, or new Function in src/', () => {
    const walk = (dir) => {
      const files = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walk(full));
        else if (entry.name.endsWith('.ts')) files.push(full);
      }
      return files;
    };
    const forbidden = /\b(innerHTML|outerHTML|eval\s*\(|new\s+Function\s*\()/;
    for (const file of walk('src')) {
      const content = fs.readFileSync(file, 'utf8');
      assert.equal(forbidden.test(content), false, `Forbidden unsafe DOM/eval API in ${file}`);
    }
  });
});
