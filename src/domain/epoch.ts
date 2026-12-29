export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export interface EpochResult {
  epochSeconds: number;
  epochMs: number;
  isoUtc: string;
  local: string;
  relative: string;
  zones: Array<{ zone: string; formatted: string }>;
}

function formatRelative(ms: number, nowMs: number): string {
  const diffSec = Math.round((ms - nowMs) / 1000);
  const abs = Math.abs(diffSec);
  const suffix = diffSec >= 0 ? 'from now' : 'ago';
  if (abs < 60) return `${abs}s ${suffix}`;
  if (abs < 3600) return `${Math.round(abs / 60)}m ${suffix}`;
  if (abs < 86400) return `${Math.round(abs / 3600)}h ${suffix}`;
  return `${Math.round(abs / 86400)}d ${suffix}`;
}

export function parseTimestamp(input: string, nowMs = Date.now()): EpochResult {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Enter a Unix timestamp (seconds or ms) or ISO-8601 date.');
  }

  let ms: number;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      throw new Error('Invalid numeric timestamp.');
    }
    // Heuristic: >= 1e11 treated as milliseconds, otherwise seconds
    ms = Math.abs(num) >= 1e11 ? Math.trunc(num) : Math.trunc(num * 1000);
  } else {
    const parsed = Date.parse(trimmed);
    if (Number.isNaN(parsed)) {
      throw new Error(
        'Could not parse date. Use Unix epoch or ISO-8601 (e.g. 2026-01-15T12:00:00Z).'
      );
    }
    ms = parsed;
  }

  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Timestamp is out of valid Date range.');
  }

  const zones = COMMON_TIMEZONES.map((zone) => {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZoneName: 'short',
    }).format(date);
    return { zone, formatted };
  });

  return {
    epochSeconds: Math.trunc(ms / 1000),
    epochMs: ms,
    isoUtc: date.toISOString(),
    local: date.toLocaleString(),
    relative: formatRelative(ms, nowMs),
    zones,
  };
}
