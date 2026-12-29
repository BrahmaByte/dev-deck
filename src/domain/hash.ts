export type HashAlgorithm = 'SHA-256' | 'SHA-384' | 'SHA-512';

export function generateUuids(count: number): string[] {
  const safeCount = Math.max(1, Math.min(100, Math.trunc(count)));
  const out: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    out.push(globalThis.crypto.randomUUID());
  }
  return out;
}

export async function hashText(input: string, algorithm: HashAlgorithm): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest(algorithm, bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashAll(input: string): Promise<Record<HashAlgorithm, string>> {
  const [sha256, sha384, sha512] = await Promise.all([
    hashText(input, 'SHA-256'),
    hashText(input, 'SHA-384'),
    hashText(input, 'SHA-512'),
  ]);
  return {
    'SHA-256': sha256,
    'SHA-384': sha384,
    'SHA-512': sha512,
  };
}
