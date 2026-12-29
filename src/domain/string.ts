export interface CaseOutputs {
  camelCase: string;
  PascalCase: string;
  snake_case: string;
  SCREAMING_SNAKE_CASE: string;
  'kebab-case': string;
  'Title Case': string;
  'Sentence case': string;
}

export interface TextStats {
  chars: number;
  words: number;
  lines: number;
  bytes: number;
}

function splitWords(input: string): string[] {
  const cleaned = input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_\-./\\]+/g, ' ')
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned.split(/\s+/).filter(Boolean);
}

function capitalize(word: string): string {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

export function convertCases(input: string): CaseOutputs {
  const words = splitWords(input);
  if (words.length === 0) {
    return {
      camelCase: '',
      PascalCase: '',
      snake_case: '',
      SCREAMING_SNAKE_CASE: '',
      'kebab-case': '',
      'Title Case': '',
      'Sentence case': '',
    };
  }
  const lower = words.map((w) => w.toLowerCase());
  const pascal = lower.map(capitalize).join('');
  return {
    camelCase: lower[0] + lower.slice(1).map(capitalize).join(''),
    PascalCase: pascal,
    snake_case: lower.join('_'),
    SCREAMING_SNAKE_CASE: lower.map((w) => w.toUpperCase()).join('_'),
    'kebab-case': lower.join('-'),
    'Title Case': lower.map(capitalize).join(' '),
    'Sentence case':
      capitalize(lower[0] ?? '') + (lower.length > 1 ? ' ' + lower.slice(1).join(' ') : ''),
  };
}

export type LineOp =
  'trim' | 'dedupe' | 'sortAsc' | 'sortDesc' | 'reverse' | 'jsonEscape' | 'jsonUnescape';

export function transformLines(input: string, op: LineOp): string {
  if (op === 'jsonEscape') {
    const escaped = JSON.stringify(input);
    return escaped.slice(1, -1);
  }
  if (op === 'jsonUnescape') {
    try {
      const wrapped = input.startsWith('"') && input.endsWith('"') ? input : `"${input}"`;
      const parsed: unknown = JSON.parse(wrapped);
      return typeof parsed === 'string' ? parsed : String(parsed);
    } catch {
      throw new Error('Invalid JSON-escaped string.');
    }
  }

  const lines = input.split(/\r?\n/);
  switch (op) {
    case 'trim':
      return lines.map((l) => l.trim()).join('\n');
    case 'dedupe':
      return Array.from(new Set(lines)).join('\n');
    case 'sortAsc':
      return [...lines].sort((a, b) => a.localeCompare(b)).join('\n');
    case 'sortDesc':
      return [...lines].sort((a, b) => b.localeCompare(a)).join('\n');
    case 'reverse':
      return [...lines].reverse().join('\n');
  }
}

export function getTextStats(input: string): TextStats {
  const bytes = new TextEncoder().encode(input).length;
  const chars = input.length;
  const trimmed = input.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const lines = input.length === 0 ? 0 : input.split(/\r?\n/).length;
  return { chars, words, lines, bytes };
}
