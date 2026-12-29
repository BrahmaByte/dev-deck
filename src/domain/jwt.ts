export interface JwtTimestampClaim {
  claim: 'iat' | 'nbf' | 'exp';
  epochSeconds: number;
  iso: string;
  local: string;
}

export type JwtStatus = 'active' | 'expired' | 'not-yet-valid' | 'no-expiry';

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  status: JwtStatus;
  timestamps: JwtTimestampClaim[];
  notice: string;
}

function decodeBase64UrlToUtf8(segment: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new Error('Invalid Base64URL characters in JWT segment.');
  }
  const padded =
    segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function decodeJwt(token: string, nowMs = Date.now()): DecodedJwt {
  const trimmed = token.trim().replace(/^Bearer\s+/i, '');
  if (!trimmed) {
    throw new Error('Enter a JWT token to decode.');
  }
  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    throw new Error(`Invalid JWT format: expected 3 dot-separated segments, got ${parts.length}.`);
  }

  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(decodeBase64UrlToUtf8(parts[0]!));
  } catch {
    throw new Error('Failed to decode JWT header as UTF-8 JSON.');
  }
  try {
    payload = JSON.parse(decodeBase64UrlToUtf8(parts[1]!));
  } catch {
    throw new Error('Failed to decode JWT payload as UTF-8 JSON.');
  }

  if (typeof header !== 'object' || header === null || Array.isArray(header)) {
    throw new Error('JWT header must be a JSON object.');
  }
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('JWT payload must be a JSON object.');
  }

  const payloadObj = payload as Record<string, unknown>;
  const timestamps: JwtTimestampClaim[] = [];
  for (const claim of ['iat', 'nbf', 'exp'] as const) {
    const val = payloadObj[claim];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const date = new Date(val * 1000);
      if (!Number.isNaN(date.getTime())) {
        timestamps.push({
          claim,
          epochSeconds: val,
          iso: date.toISOString(),
          local: date.toLocaleString(),
        });
      }
    }
  }

  const nowSec = nowMs / 1000;
  let status: JwtStatus = 'no-expiry';
  if (typeof payloadObj.nbf === 'number' && nowSec < payloadObj.nbf) {
    status = 'not-yet-valid';
  } else if (typeof payloadObj.exp === 'number') {
    status = nowSec >= payloadObj.exp ? 'expired' : 'active';
  }

  return {
    header: header as Record<string, unknown>,
    payload: payloadObj,
    signature: parts[2]!,
    status,
    timestamps,
    notice: 'Decoded locally — signature not verified',
  };
}
