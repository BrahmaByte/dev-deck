export function encodeBase64Utf8(input: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const b64 = btoa(binary);
  if (!urlSafe) return b64;
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64Utf8(input: string, urlSafe = false): string {
  const cleaned = input.trim().replace(/\s+/g, '');
  if (!cleaned) return '';
  let standard = cleaned;
  if (urlSafe || /[-_]/.test(cleaned)) {
    standard = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  }
  const pad = standard.length % 4;
  if (pad === 1) {
    throw new Error('Invalid Base64 input length.');
  }
  if (pad > 0) {
    standard += '='.repeat(4 - pad);
  }
  let binary: string;
  try {
    binary = atob(standard);
  } catch {
    throw new Error('Invalid Base64 string.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Decoded Base64 bytes are not valid UTF-8.');
  }
}

export function encodeUrl(input: string): string {
  return encodeURIComponent(input);
}

export function decodeUrl(input: string): string {
  try {
    return decodeURIComponent(input);
  } catch {
    throw new Error('Invalid percent-encoded URL string.');
  }
}
