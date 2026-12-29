export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
export type AuthType = 'none' | 'bearer' | 'basic' | 'apikey';
export type BodyType = 'none' | 'json' | 'form' | 'raw';

export interface KeyValue {
  key: string;
  value: string;
  enabled?: boolean;
}

export interface CurlConfig {
  method: HttpMethod;
  url: string;
  params: KeyValue[];
  headers: KeyValue[];
  auth: {
    type: AuthType;
    token?: string;
    username?: string;
    password?: string;
    apiKeyHeader?: string;
    apiKeyValue?: string;
  };
  body: {
    type: BodyType;
    content?: string;
    formFields?: KeyValue[];
  };
  flags: {
    followRedirects: boolean;
    includeHeaders: boolean;
  };
}

const CRLF_RE = /[\r\n]/;

function assertNoCrlf(value: string, field: string): void {
  if (CRLF_RE.test(value)) {
    throw new Error(`${field} must not contain newline (CR/LF) characters.`);
  }
}

export function posixSingleQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

export function powershellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function syncUrlToParams(rawUrl: string): { baseUrl: string; params: KeyValue[] } {
  const qIndex = rawUrl.indexOf('?');
  if (qIndex === -1) {
    return { baseUrl: rawUrl, params: [] };
  }
  const baseUrl = rawUrl.slice(0, qIndex);
  const queryPart = rawUrl.slice(qIndex + 1).split('#')[0] ?? '';
  const sp = new URLSearchParams(queryPart);
  const params: KeyValue[] = [];
  for (const [key, value] of sp.entries()) {
    params.push({ key, value, enabled: true });
  }
  return { baseUrl, params };
}

export function syncParamsToUrl(baseUrl: string, params: KeyValue[]): string {
  const cleanBase = baseUrl.split('?')[0] ?? '';
  const active = params.filter((p) => p.enabled !== false && p.key.trim() !== '');
  if (active.length === 0) {
    return cleanBase;
  }
  const sp = new URLSearchParams();
  for (const p of active) {
    sp.append(p.key, p.value);
  }
  return `${cleanBase}?${sp.toString()}`;
}

export function buildCurl(config: CurlConfig): { bash: string; powershell: string } {
  const rawUrl = config.url.trim();
  if (!rawUrl) {
    throw new Error('URL is required to build a cURL command.');
  }
  assertNoCrlf(rawUrl, 'URL');

  const finalUrl = syncParamsToUrl(rawUrl, config.params);
  assertNoCrlf(finalUrl, 'URL');

  const bashParts: string[] = ['curl'];
  const psParts: string[] = ['curl.exe'];

  if (config.flags.followRedirects) {
    bashParts.push('-L');
    psParts.push('-L');
  }
  if (config.flags.includeHeaders) {
    bashParts.push('-i');
    psParts.push('-i');
  }

  if (config.method !== 'GET') {
    bashParts.push('-X', config.method);
    psParts.push('-X', config.method);
  }

  const effectiveHeaders: Array<{ key: string; value: string }> = [];
  for (const h of config.headers) {
    if (h.enabled === false || !h.key.trim()) continue;
    assertNoCrlf(h.key, 'Header name');
    assertNoCrlf(h.value, `Header "${h.key}" value`);
    effectiveHeaders.push({ key: h.key.trim(), value: h.value });
  }

  // Auth
  if (config.auth.type === 'bearer' && config.auth.token) {
    assertNoCrlf(config.auth.token, 'Bearer token');
    effectiveHeaders.push({ key: 'Authorization', value: `Bearer ${config.auth.token}` });
  } else if (config.auth.type === 'basic') {
    const user = config.auth.username ?? '';
    const pass = config.auth.password ?? '';
    assertNoCrlf(user, 'Basic auth username');
    assertNoCrlf(pass, 'Basic auth password');
    const creds = `${user}:${pass}`;
    bashParts.push('-u', posixSingleQuote(creds));
    psParts.push('-u', powershellSingleQuote(creds));
  } else if (config.auth.type === 'apikey' && config.auth.apiKeyValue) {
    const headerName = (config.auth.apiKeyHeader ?? 'X-API-Key').trim() || 'X-API-Key';
    assertNoCrlf(headerName, 'API Key header');
    assertNoCrlf(config.auth.apiKeyValue, 'API Key value');
    effectiveHeaders.push({ key: headerName, value: config.auth.apiKeyValue });
  }

  // Auto Content-Type for JSON/form if not already provided
  const hasContentType = effectiveHeaders.some((h) => h.key.toLowerCase() === 'content-type');
  if (config.body.type === 'json' && !hasContentType) {
    effectiveHeaders.push({ key: 'Content-Type', value: 'application/json' });
  } else if (config.body.type === 'form' && !hasContentType) {
    effectiveHeaders.push({ key: 'Content-Type', value: 'application/x-www-form-urlencoded' });
  }

  for (const h of effectiveHeaders) {
    const pair = `${h.key}: ${h.value}`;
    bashParts.push('-H', posixSingleQuote(pair));
    psParts.push('-H', powershellSingleQuote(pair));
  }

  // Body
  if (config.body.type === 'json' || config.body.type === 'raw') {
    const payload = config.body.content ?? '';
    if (payload.length > 0) {
      bashParts.push('--data-raw', posixSingleQuote(payload));
      psParts.push('--data-raw', powershellSingleQuote(payload));
    }
  } else if (config.body.type === 'form') {
    const fields = (config.body.formFields ?? []).filter(
      (f) => f.enabled !== false && f.key.trim() !== ''
    );
    for (const f of fields) {
      const pair = `${f.key}=${f.value}`;
      bashParts.push('--data-urlencode', posixSingleQuote(pair));
      psParts.push('--data-urlencode', powershellSingleQuote(pair));
    }
  }

  bashParts.push(posixSingleQuote(finalUrl));
  psParts.push(powershellSingleQuote(finalUrl));

  return {
    bash: bashParts.join(' '),
    powershell: psParts.join(' '),
  };
}
