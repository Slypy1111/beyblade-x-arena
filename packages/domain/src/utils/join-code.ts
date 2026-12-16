/**
 * Crockford Base32 join code generator & typo-tolerant normalizer.
 * Zero Node/DOM dependencies — safe across Node, Browser, Capacitor, and WeChat Mini Program.
 * Spec: https://www.crockford.com/base32.html (excludes I, L, O, U; decodes O->0, I/L->1).
 */

export const CROCKFORD_BASE32_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const CROCKFORD_CHAR_REGEX = /^[0-9A-HJKMNP-TV-Z]+$/;

export interface GenerateJoinCodeOptions {
  /** Length of the random Crockford Base32 suffix (default 4, clamped to 4..12). */
  suffixLength?: number;
  /** Optional random-byte provider for deterministic tests. */
  randomBytes?: (length: number) => Uint8Array;
}

function getDefaultRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const webCrypto = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } })
    .crypto;
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

/**
 * Normalizes a human-entered join code:
 * - Uppercases
 * - Strips all whitespace
 * - Maps ambiguous Crockford characters: O -> 0, I -> 1, L -> 1
 * - Collapses repeated hyphens and trims leading/trailing hyphens
 */
export function normalizeJoinCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sanitizePrefix(prefix: string): string {
  const normalized = normalizeJoinCode(prefix)
    .replace(/[^0-9A-HJKMNP-TV-Z]/g, '')
    .slice(0, 6);
  return normalized.length > 0 ? normalized : 'BXA';
}

/**
 * Generates a Crockford Base32 join code (e.g. "MK35-X9A2"), strictly excluding I/L/O/U.
 * Guarantees idempotency: normalizeJoinCode(code) === code.
 */
export function generateJoinCode(
  prefix = 'BXA',
  options?: GenerateJoinCodeOptions,
): string {
  const cleanPrefix = sanitizePrefix(prefix);
  const rawLength = options?.suffixLength ?? 4;
  const suffixLength = Math.max(4, Math.min(12, Math.floor(rawLength)));
  const bytes = (options?.randomBytes ?? getDefaultRandomBytes)(suffixLength);

  let suffix = '';
  for (let i = 0; i < suffixLength; i++) {
    // 256 is an exact multiple of 32 -> zero modulo bias
    suffix += CROCKFORD_BASE32_ALPHABET[bytes[i]! & 31]!;
  }

  return `${cleanPrefix}-${suffix}`;
}

/**
 * Compares two join codes after Crockford Base32 normalization (ignoring hyphen placement).
 */
export function joinCodesMatch(a: string, b: string): boolean {
  const normA = normalizeJoinCode(a).replace(/-/g, '');
  const normB = normalizeJoinCode(b).replace(/-/g, '');
  return normA.length > 0 && normA === normB;
}

/**
 * Returns true if the normalized code contains only valid Crockford Base32 characters
 * (excluding U and punctuation other than hyphens) and meets length bounds.
 */
export function isValidJoinCode(input: string): boolean {
  const stripped = normalizeJoinCode(input).replace(/-/g, '');
  return stripped.length >= 4 && stripped.length <= 18 && CROCKFORD_CHAR_REGEX.test(stripped);
}
