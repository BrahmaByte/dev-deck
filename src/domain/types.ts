export type ToolId =
  | 'hub'
  | 'converter'
  | 'curl'
  | 'string'
  | 'jwt'
  | 'codec'
  | 'diff'
  | 'epoch'
  | 'regex'
  | 'cron'
  | 'query'
  | 'hash';

export interface ToolMeta {
  id: Exclude<ToolId, 'hub'>;
  name: string;
  shortName: string;
  description: string;
  icon: string;
  category: 'Data' | 'Web & API' | 'Text & Code' | 'Time & Crypto';
}

export const TOOLS: readonly ToolMeta[] = [
  {
    id: 'converter',
    name: 'Data Converter',
    shortName: 'Converter',
    description: 'JSON ↔ YAML → Markdown Table / CSV with RFC 4180 & formula-injection guard',
    icon: 'icon-converter',
    category: 'Data',
  },
  {
    id: 'curl',
    name: 'Visual cURL Builder',
    shortName: 'cURL Builder',
    description: 'Build safe Bash/Zsh and PowerShell cURL commands offline (never executes)',
    icon: 'icon-curl',
    category: 'Web & API',
  },
  {
    id: 'string',
    name: 'String & Text Tools',
    shortName: 'String Tools',
    description: 'Case conversions, line sorting, dedupe, reverse, JSON escape & stats',
    icon: 'icon-string',
    category: 'Text & Code',
  },
  {
    id: 'jwt',
    name: 'JWT Decoder',
    shortName: 'JWT Decoder',
    description: 'Inspect JWT header, payload, and timestamps locally without verification',
    icon: 'icon-jwt',
    category: 'Time & Crypto',
  },
  {
    id: 'codec',
    name: 'Base64 & URL Codec',
    shortName: 'Base64 / URL',
    description: 'UTF-8 safe Base64 (standard & URL-safe) and URL encode/decode',
    icon: 'icon-codec',
    category: 'Text & Code',
  },
  {
    id: 'diff',
    name: 'JSON / YAML Formatter & Diff',
    shortName: 'Format & Diff',
    description: 'Pretty-print, minify, sort keys, and side-by-side or unified diff',
    icon: 'icon-diff',
    category: 'Data',
  },
  {
    id: 'epoch',
    name: 'Epoch & Timezone Converter',
    shortName: 'Epoch / Time',
    description: 'Unix seconds/ms ↔ ISO-8601 ↔ UTC, Local, and common IANA timezones',
    icon: 'icon-epoch',
    category: 'Time & Crypto',
  },
  {
    id: 'regex',
    name: 'Regex Tester',
    shortName: 'Regex Tester',
    description: 'Test patterns with flags, match highlights, and capture group tables',
    icon: 'icon-regex',
    category: 'Text & Code',
  },
  {
    id: 'cron',
    name: 'Cron Expression Explainer',
    shortName: 'Cron Explainer',
    description: '5-field cron plain-English explanation and next 5 Local & UTC runs',
    icon: 'icon-cron',
    category: 'Time & Crypto',
  },
  {
    id: 'query',
    name: 'URL Query Params ↔ JSON',
    shortName: 'Query Params',
    description: 'Parse URLs or query strings into editable key-value / JSON and rebuild',
    icon: 'icon-query',
    category: 'Web & API',
  },
  {
    id: 'hash',
    name: 'UUID v4 & Hasher',
    shortName: 'UUID & Hash',
    description: 'Bulk UUID v4 generator and SHA-256 / SHA-384 / SHA-512 via Web Crypto',
    icon: 'icon-hash',
    category: 'Time & Crypto',
  },
] as const;

export const VALID_TOOL_IDS: ReadonlySet<string> = new Set<ToolId>([
  'hub',
  ...TOOLS.map((t) => t.id),
]);

export const MAX_CONVERTER_BYTES = 256 * 1024;
export const MAX_DIFF_BYTES = 100 * 1024;
export const MAX_REGEX_BYTES = 50 * 1024;
export const MANUAL_RUN_THRESHOLD_BYTES = 50 * 1024;

const encoder = new TextEncoder();

export function byteLength(input: string): number {
  return encoder.encode(input).length;
}

export function assertMaxBytes(input: string, maxBytes: number, label: string): void {
  const size = byteLength(input);
  if (size > maxBytes) {
    const kb = Math.round(maxBytes / 1024);
    throw new Error(`${label} exceeds the ${kb} KB size limit (${Math.ceil(size / 1024)} KB).`);
  }
}
