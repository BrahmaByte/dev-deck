import { assertMaxBytes, MAX_REGEX_BYTES } from './types';

export interface RegexMatch {
  index: number;
  length: number;
  match: string;
  groups: string[];
  namedGroups: Record<string, string | undefined>;
}

export interface RegexResult {
  matches: RegexMatch[];
  truncated: boolean;
}

const ALLOWED_FLAGS = new Set(['g', 'i', 'm', 's', 'u']);
const MAX_MATCHES = 1000;

export function testRegex(pattern: string, flags: string, input: string): RegexResult {
  assertMaxBytes(input, MAX_REGEX_BYTES, 'Regex test input');
  if (!pattern) {
    return { matches: [], truncated: false };
  }

  const cleanFlags = Array.from(new Set(flags.split('')))
    .filter((f) => ALLOWED_FLAGS.has(f))
    .join('');

  let re: RegExp;
  try {
    re = new RegExp(pattern, cleanFlags);
  } catch (err) {
    throw new Error(`Invalid regex: ${(err as Error).message}`);
  }

  const matches: RegexMatch[] = [];
  let truncated = false;

  if (cleanFlags.includes('g')) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(input)) !== null) {
      if (matches.length >= MAX_MATCHES) {
        truncated = true;
        break;
      }
      matches.push({
        index: m.index,
        length: m[0].length,
        match: m[0],
        groups: m.slice(1).map((g) => (g === undefined ? '' : g)),
        namedGroups: m.groups ? { ...m.groups } : {},
      });
      if (m[0].length === 0) {
        re.lastIndex += 1;
      }
    }
  } else {
    const m = re.exec(input);
    if (m) {
      matches.push({
        index: m.index,
        length: m[0].length,
        match: m[0],
        groups: m.slice(1).map((g) => (g === undefined ? '' : g)),
        namedGroups: m.groups ? { ...m.groups } : {},
      });
    }
  }

  return { matches, truncated };
}
