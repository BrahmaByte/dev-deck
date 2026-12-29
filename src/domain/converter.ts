import { assertMaxBytes, MAX_CONVERTER_BYTES } from './types';
import { parseSafeYaml, stringifySafeYaml } from './yaml';

export type InputFormat = 'json' | 'yaml';
export type OutputFormat = 'json' | 'yaml' | 'markdown' | 'csv';

export interface ConvertOptions {
  inputFormat: InputFormat;
  outputFormat: OutputFormat;
  pretty?: boolean;
  neutralizeFormulas?: boolean;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function cellToString(val: unknown): string {
  if (val === null || val === undefined) {
    return '';
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val);
}

function toTabular(data: unknown): { headers: string[]; rows: string[][] } {
  if (Array.isArray(data)) {
    if (data.length === 0) {
      return { headers: [], rows: [] };
    }
    const allObjects = data.every(
      (item) => item !== null && typeof item === 'object' && !Array.isArray(item)
    );
    if (allObjects) {
      const headerSet = new Set<string>();
      for (const item of data as Record<string, unknown>[]) {
        for (const key of Object.keys(item)) {
          headerSet.add(key);
        }
      }
      const headers = Array.from(headerSet);
      const rows = (data as Record<string, unknown>[]).map((item) =>
        headers.map((h) => cellToString(item[h]))
      );
      return { headers, rows };
    }
    return {
      headers: ['value'],
      rows: data.map((item) => [cellToString(item)]),
    };
  }

  if (data !== null && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const headers = Object.keys(obj);
    return {
      headers,
      rows: [headers.map((h) => cellToString(obj[h]))],
    };
  }

  return {
    headers: ['value'],
    rows: [[cellToString(data)]],
  };
}

export function escapeCsvCell(raw: string, neutralizeFormulas: boolean): string {
  const safe = neutralizeFormulas && FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function toCsv(data: unknown, neutralizeFormulas = true): string {
  const { headers, rows } = toTabular(data);
  if (headers.length === 0) {
    return '';
  }
  const lines = [
    headers.map((h) => escapeCsvCell(h, neutralizeFormulas)).join(','),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell, neutralizeFormulas)).join(',')),
  ];
  return lines.join('\r\n');
}

function escapeMdCell(raw: string): string {
  return raw.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function toMarkdownTable(data: unknown): string {
  const { headers, rows } = toTabular(data);
  if (headers.length === 0) {
    return '';
  }
  const head = `| ${headers.map(escapeMdCell).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => `| ${row.map(escapeMdCell).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

export function convertData(input: string, options: ConvertOptions): string {
  assertMaxBytes(input, MAX_CONVERTER_BYTES, 'Converter input');
  const trimmed = input.trim();
  if (!trimmed) {
    return '';
  }

  let parsed: unknown;
  if (options.inputFormat === 'json') {
    parsed = JSON.parse(trimmed);
  } else {
    parsed = parseSafeYaml(trimmed, MAX_CONVERTER_BYTES);
  }

  const pretty = options.pretty !== false;
  switch (options.outputFormat) {
    case 'json':
      return pretty ? JSON.stringify(parsed, null, 2) : JSON.stringify(parsed);
    case 'yaml':
      return stringifySafeYaml(parsed, !pretty).trimEnd();
    case 'csv':
      return toCsv(parsed, options.neutralizeFormulas ?? true);
    case 'markdown':
      return toMarkdownTable(parsed);
  }
}
