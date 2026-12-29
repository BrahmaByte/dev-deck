export interface QueryEntry {
  key: string;
  value: string;
}

export interface ParsedQuery {
  baseUrl: string;
  entries: QueryEntry[];
  json: Record<string, string | string[]>;
}

export function parseQueryInput(input: string): ParsedQuery {
  const trimmed = input.trim();
  if (!trimmed) {
    return { baseUrl: '', entries: [], json: {} };
  }

  let baseUrl = '';
  let queryString = trimmed;
  const qIndex = trimmed.indexOf('?');
  if (qIndex !== -1) {
    baseUrl = trimmed.slice(0, qIndex);
    queryString = trimmed.slice(qIndex + 1).split('#')[0] ?? '';
  } else if (/^https?:\/\//i.test(trimmed)) {
    baseUrl = trimmed.split('#')[0] ?? trimmed;
    queryString = '';
  } else if (trimmed.startsWith('?')) {
    queryString = trimmed.slice(1);
  }

  const sp = new URLSearchParams(queryString);
  const entries: QueryEntry[] = [];
  const json: Record<string, string | string[]> = {};

  for (const [key, value] of sp.entries()) {
    entries.push({ key, value });
    const existing = json[key];
    if (existing === undefined) {
      json[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      json[key] = [existing, value];
    }
  }

  return { baseUrl, entries, json };
}

export function buildQueryFromJson(baseUrl: string, jsonText: string): string {
  const trimmed = jsonText.trim();
  if (!trimmed) return baseUrl.trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Invalid JSON object for query parameters.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Query JSON must be a key-value object.');
  }

  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
    if (Array.isArray(val)) {
      for (const item of val) {
        sp.append(key, item === null || item === undefined ? '' : String(item));
      }
    } else if (val !== null && val !== undefined) {
      sp.append(key, String(val));
    }
  }

  const qs = sp.toString();
  const cleanBase = baseUrl.trim().split('?')[0] ?? '';
  if (!cleanBase) return qs ? `?${qs}` : '';
  return qs ? `${cleanBase}?${qs}` : cleanBase;
}
