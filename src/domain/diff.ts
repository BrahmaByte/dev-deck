import { assertMaxBytes, MAX_DIFF_BYTES } from './types';
import { parseSafeYaml, stringifySafeYaml } from './yaml';

export type PayloadFormat = 'json' | 'yaml';

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function formatPayload(
  input: string,
  format: PayloadFormat,
  mode: 'pretty' | 'minify' | 'sortKeys'
): string {
  assertMaxBytes(input, MAX_DIFF_BYTES, 'Formatter input');
  const trimmed = input.trim();
  if (!trimmed) return '';

  const parsed = format === 'json' ? JSON.parse(trimmed) : parseSafeYaml(trimmed, MAX_DIFF_BYTES);
  const target = mode === 'sortKeys' ? sortKeysDeep(parsed) : parsed;

  if (format === 'json') {
    return mode === 'minify' ? JSON.stringify(target) : JSON.stringify(target, null, 2);
  }
  return stringifySafeYaml(target, mode === 'minify').trimEnd();
}

export interface DiffLine {
  type: 'equal' | 'add' | 'remove';
  leftLine?: number;
  rightLine?: number;
  text: string;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
  unchanged: number;
}

export function diffLines(leftInput: string, rightInput: string): DiffResult {
  assertMaxBytes(leftInput, MAX_DIFF_BYTES, 'Left diff input');
  assertMaxBytes(rightInput, MAX_DIFF_BYTES, 'Right diff input');

  const a = leftInput === '' ? [] : leftInput.split(/\r?\n/);
  const b = rightInput === '' ? [] : rightInput.split(/\r?\n/);

  // Guard LCS memory for very large line counts
  const maxLines = 2500;
  if (a.length > maxLines || b.length > maxLines) {
    throw new Error(`Diff supports up to ${maxLines} lines per side.`);
  }

  // Trim common prefix & suffix for speed
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const lines: DiffLine[] = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  for (let i = 0; i < start; i++) {
    lines.push({ type: 'equal', leftLine: i + 1, rightLine: i + 1, text: a[i]! });
    unchanged++;
  }

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);
  const m = midA.length;
  const n = midB.length;

  if (m > 0 || n > 0) {
    // Standard DP LCS on the changed middle slice
    const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midA[i] === midB[j]) {
          dp[i]![j] = dp[i + 1]![j + 1]! + 1;
        } else {
          dp[i]![j] = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        lines.push({
          type: 'equal',
          leftLine: start + i + 1,
          rightLine: start + j + 1,
          text: midA[i]!,
        });
        unchanged++;
        i++;
        j++;
      } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
        lines.push({ type: 'remove', leftLine: start + i + 1, text: midA[i]! });
        removed++;
        i++;
      } else {
        lines.push({ type: 'add', rightLine: start + j + 1, text: midB[j]! });
        added++;
        j++;
      }
    }
    while (i < m) {
      lines.push({ type: 'remove', leftLine: start + i + 1, text: midA[i]! });
      removed++;
      i++;
    }
    while (j < n) {
      lines.push({ type: 'add', rightLine: start + j + 1, text: midB[j]! });
      added++;
      j++;
    }
  }

  for (let i = endA + 1, j = endB + 1; i < a.length; i++, j++) {
    lines.push({ type: 'equal', leftLine: i + 1, rightLine: j + 1, text: a[i]! });
    unchanged++;
  }

  return { lines, added, removed, unchanged };
}
