export interface CronNextRun {
  utc: string;
  local: string;
}

export interface CronExplanation {
  expression: string;
  description: string;
  nextRuns: CronNextRun[];
}

const MONTH_NAMES = [
  '',
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const DOW_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseField(field: string, min: number, max: number, label: string): Set<number> {
  const result = new Set<number>();
  const parts = field.split(',');
  for (const part of parts) {
    if (!part) throw new Error(`Empty segment in ${label} field.`);
    const [rangePart, stepPart] = part.split('/');
    if (part.split('/').length > 2) {
      throw new Error(`Invalid step syntax "${part}" in ${label} field.`);
    }
    const step = stepPart !== undefined ? Number(stepPart) : 1;
    if (!Number.isInteger(step) || step <= 0) {
      throw new Error(`Invalid step "${stepPart}" in ${label} field.`);
    }

    let start = min;
    let end = max;
    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart!.includes('-')) {
      const [sStr, eStr] = rangePart!.split('-');
      start = Number(sStr);
      end = Number(eStr);
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < min ||
        end > max ||
        start > end
      ) {
        throw new Error(`Invalid range "${rangePart}" in ${label} field (${min}-${max}).`);
      }
    } else {
      const val = Number(rangePart);
      if (!Number.isInteger(val) || val < min || val > max) {
        throw new Error(`Value "${rangePart}" out of range in ${label} field (${min}-${max}).`);
      }
      start = val;
      end = stepPart !== undefined ? max : val;
    }

    for (let v = start; v <= end; v += step) {
      result.add(v);
    }
  }
  return result;
}

function describeField(raw: string, unit: string, names?: string[]): string {
  if (raw === '*') return `every ${unit}`;
  if (raw.startsWith('*/')) return `every ${raw.slice(2)} ${unit}s`;
  if (names) {
    const mapped = raw.replace(/\d+/g, (m) => names[Number(m)] ?? m);
    return `on ${mapped}`;
  }
  return `at ${unit} ${raw}`;
}

export function explainCron(expression: string, fromDate = new Date(), count = 5): CronExplanation {
  const trimmed = expression.trim();
  const fields = trimmed.split(/\s+/);
  if (fields.length !== 5) {
    throw new Error(
      `Cron expression must have exactly 5 fields (min hour dom month dow), got ${fields.length}.`
    );
  }

  const [minRaw, hourRaw, domRaw, monRaw, dowRaw] = fields as [
    string,
    string,
    string,
    string,
    string,
  ];
  const minutes = parseField(minRaw, 0, 59, 'minute');
  const hours = parseField(hourRaw, 0, 23, 'hour');
  const doms = parseField(domRaw, 1, 31, 'day-of-month');
  const months = parseField(monRaw, 1, 12, 'month');
  const rawDows = parseField(dowRaw, 0, 7, 'day-of-week');
  // Normalize 7 -> 0 (Sunday)
  const dows = new Set<number>();
  for (const d of rawDows) {
    dows.add(d === 7 ? 0 : d);
  }

  const domWild = domRaw === '*';
  const dowWild = dowRaw === '*';

  // Human-readable description
  const parts: string[] = [];
  if (minRaw === '0' && hourRaw === '*') {
    parts.push('At the start of every hour');
  } else if (minRaw.startsWith('*/') && hourRaw === '*') {
    parts.push(`Every ${minRaw.slice(2)} minutes`);
  } else if (/^\d+$/.test(minRaw) && /^\d+$/.test(hourRaw)) {
    const hh = hourRaw.padStart(2, '0');
    const mm = minRaw.padStart(2, '0');
    parts.push(`At ${hh}:${mm}`);
  } else {
    parts.push(`${describeField(minRaw, 'minute')}, ${describeField(hourRaw, 'hour')}`);
  }
  if (!domWild) parts.push(`on day ${domRaw} of the month`);
  if (monRaw !== '*') parts.push(`in ${describeField(monRaw, 'month', MONTH_NAMES)}`);
  if (!dowWild) parts.push(`on ${describeField(dowRaw, 'day', DOW_NAMES)}`);

  const description = parts.join(' ').replace(/\s+/g, ' ').trim();

  // Compute next `count` run times (UTC-aligned minute stepping, max 4 years lookahead)
  const nextRuns: CronNextRun[] = [];
  const cursor = new Date(fromDate.getTime());
  cursor.setUTCSeconds(0, 0);
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

  const maxIterations = 60 * 24 * 366 * 4;
  for (let i = 0; i < maxIterations && nextRuns.length < count; i++) {
    const mon = cursor.getUTCMonth() + 1;
    if (!months.has(mon)) {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
      cursor.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const dom = cursor.getUTCDate();
    const dow = cursor.getUTCDay();
    const dayMatch =
      domWild && dowWild
        ? true
        : domWild
          ? dows.has(dow)
          : dowWild
            ? doms.has(dom)
            : doms.has(dom) || dows.has(dow);

    if (!dayMatch) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      cursor.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const hr = cursor.getUTCHours();
    if (!hours.has(hr)) {
      cursor.setUTCHours(hr + 1, 0, 0, 0);
      continue;
    }

    const mn = cursor.getUTCMinutes();
    if (minutes.has(mn)) {
      nextRuns.push({
        utc: cursor.toISOString(),
        local: cursor.toLocaleString(),
      });
    }
    cursor.setUTCMinutes(mn + 1);
  }

  return { expression: trimmed, description, nextRuns };
}
