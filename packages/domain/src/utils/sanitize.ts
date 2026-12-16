/**
 * Pure ES2022 Unicode sanitization, duplicate-name disambiguation, and strict HTTPS URL validator.
 * Zero Node/DOM dependencies — safe across Node, Browser, Capacitor, and WeChat Mini Program.
 */

const INVISIBLE_FORMAT_AND_NON_NEWLINE_CTRL_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\p{Cf}]/gu;

const ALL_INVISIBLE_FORMAT_AND_CTRL_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\p{Cf}\p{Cc}]/gu;

const HAS_INVISIBLE_FORMAT_OR_CTRL_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\p{Cf}\p{Cc}]/u;

const NON_NEWLINE_TAB_CC_RE = /(?![\n\t])\p{Cc}/gu;

const URL_SCHEME_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;

const VALID_DNS_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export interface StripInvisibleCharsOptions {
  allowNewlines?: boolean;
}

export interface SanitizeDisplayTextOptions {
  maxLength?: number;
  allowNewlines?: boolean;
}

export interface SanitizeDisplayNameOptions {
  minLength?: number;
  maxLength?: number;
}

export type SanitizeDisplayNameErrorCode =
  | 'EMPTY_AFTER_SANITIZE'
  | 'TOO_SHORT'
  | 'TOO_LONG';

export type SanitizeDisplayNameResult =
  | { ok: true; value: string }
  | { ok: false; code: SanitizeDisplayNameErrorCode; message: string };

export interface ValidateSafeHttpsUrlOptions {
  allowLocalhost?: boolean;
}

export type SafeHttpsUrlErrorCode = 'INVALID_URL' | 'INVALID_PROTOCOL';

export type ValidateSafeHttpsUrlResult =
  | { ok: true; normalizedUrl: string }
  | { ok: false; code: SafeHttpsUrlErrorCode; message: string };

function truncateSafe(value: string, maxLength: number): string {
  const limit = Math.max(0, Math.floor(maxLength));
  if (value.length <= limit) {
    return value;
  }
  let sliced = value.slice(0, limit);
  // Avoid splitting a UTF-16 surrogate pair at the truncation boundary.
  if (sliced.length > 0) {
    const lastCode = sliced.charCodeAt(sliced.length - 1);
    if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
      sliced = sliced.slice(0, -1);
    }
  }
  return sliced;
}

/**
 * Applies Unicode NFC normalization and strips invisible format (`\p{Cf}`) and control (`\p{Cc}`)
 * characters. When `allowNewlines` is true, `\n` (normalized from `\r\n`/`\r`) and `\t` are kept.
 */
export function stripInvisibleChars(
  raw: string,
  opts?: StripInvisibleCharsOptions,
): string {
  const normalized = raw.normalize('NFC');
  if (opts?.allowNewlines) {
    return normalized
      .replace(/\r\n?/g, '\n')
      .replace(INVISIBLE_FORMAT_AND_NON_NEWLINE_CTRL_RE, '')
      .replace(NON_NEWLINE_TAB_CC_RE, '');
  }
  return normalized.replace(ALL_INVISIBLE_FORMAT_AND_CTRL_RE, '');
}

/**
 * Sanitizes general display text (titles, notes, descriptions):
 * strips invisible/control characters, normalizes horizontal whitespace (`[ \t]+` -> `' '`),
 * trims, and optionally enforces `maxLength`.
 */
export function sanitizeDisplayText(
  raw: string,
  opts?: SanitizeDisplayTextOptions,
): string {
  const allowNewlines = opts?.allowNewlines ?? false;
  let cleaned = stripInvisibleChars(raw, { allowNewlines: true });

  if (allowNewlines) {
    cleaned = cleaned.replace(/[ \t]+/g, ' ').trim();
  } else {
    cleaned = cleaned.replace(/[\n\t ]+/g, ' ').trim();
  }

  if (opts?.maxLength !== undefined && Number.isFinite(opts.maxLength)) {
    cleaned = truncateSafe(cleaned, opts.maxLength).trim();
  }

  return cleaned;
}

/**
 * Sanitizes and validates a player/club/judge display name.
 * Rejects strings that become empty after stripping invisible characters and collapsing whitespace.
 */
export function sanitizeDisplayName(
  raw: string,
  opts?: SanitizeDisplayNameOptions,
): SanitizeDisplayNameResult {
  const minLength =
    opts?.minLength !== undefined && Number.isFinite(opts.minLength)
      ? Math.max(1, Math.floor(opts.minLength))
      : 1;
  const maxLength =
    opts?.maxLength !== undefined && Number.isFinite(opts.maxLength)
      ? Math.max(minLength, Math.floor(opts.maxLength))
      : 60;

  const cleaned = stripInvisibleChars(raw, { allowNewlines: true })
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_AFTER_SANITIZE',
      message: 'Display name cannot be empty or invisible characters only.',
    };
  }

  if (cleaned.length < minLength) {
    return {
      ok: false,
      code: 'TOO_SHORT',
      message: `Display name must be at least ${minLength} character${minLength === 1 ? '' : 's'}.`,
    };
  }

  if (cleaned.length > maxLength) {
    return {
      ok: false,
      code: 'TOO_LONG',
      message: `Display name must be at most ${maxLength} characters.`,
    };
  }

  return { ok: true, value: cleaned };
}

/**
 * Case-insensitively (`toLocaleLowerCase('en-US')`) disambiguates a desired name against
 * `existingNames`. Returns `desiredName` when unused, otherwise the lowest `n >= 2`
 * such that `${desiredName} #${n}` is unique.
 */
export function disambiguateDuplicateName(
  desiredName: string,
  existingNames: readonly string[],
): string {
  const existingKeys = new Set<string>();
  for (const name of existingNames) {
    existingKeys.add(name.normalize('NFC').toLocaleLowerCase('en-US'));
  }

  const normalizedDesired = desiredName.normalize('NFC');
  if (!existingKeys.has(normalizedDesired.toLocaleLowerCase('en-US'))) {
    return desiredName;
  }

  let suffix = 2;
  while (true) {
    const candidate = `${desiredName} #${suffix}`;
    if (!existingKeys.has(candidate.normalize('NFC').toLocaleLowerCase('en-US'))) {
      return candidate;
    }
    suffix += 1;
  }
}

/**
 * Pure ES2022 strict HTTPS URL validator (zero Node/DOM globals).
 * Trims surrounding whitespace, requires `https://` protocol, rejects embedded credentials,
 * control/invisible characters, and requires a valid DNS hostname containing `.`
 * (or `localhost` when `opts?.allowLocalhost` is true).
 */
export function validateSafeHttpsUrl(
  raw: string,
  opts?: ValidateSafeHttpsUrlOptions,
): ValidateSafeHttpsUrlResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'URL cannot be empty.',
    };
  }

  const schemeMatch = URL_SCHEME_RE.exec(trimmed);
  if (!schemeMatch) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Malformed URL; must start with https://.',
    };
  }

  const scheme = schemeMatch[1]!.toLowerCase();
  if (scheme !== 'https') {
    return {
      ok: false,
      code: 'INVALID_PROTOCOL',
      message: `Only https:// URLs are allowed (received "${scheme}:").`,
    };
  }

  if (/\s/.test(trimmed) || HAS_INVISIBLE_FORMAT_OR_CTRL_RE.test(trimmed)) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'URL must not contain whitespace, control, or invisible format characters.',
    };
  }

  if (!trimmed.slice(scheme.length + 1).startsWith('//')) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Malformed https:// URL.',
    };
  }

  const afterSlashes = trimmed.slice(scheme.length + 3);
  const delimIndex = afterSlashes.search(/[/?#]/);
  const authority = delimIndex === -1 ? afterSlashes : afterSlashes.slice(0, delimIndex);
  const rest = delimIndex === -1 ? '' : afterSlashes.slice(delimIndex);

  if (authority.length === 0) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'URL is missing a valid hostname.',
    };
  }

  if (authority.includes('@')) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'URLs with embedded credentials are not allowed.',
    };
  }

  if (authority.includes('\\') || authority.includes('[') || authority.includes(']')) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'URL authority contains disallowed characters.',
    };
  }

  let rawHost = authority;
  let normalizedPort = '';
  const colonIdx = authority.indexOf(':');
  if (colonIdx !== -1) {
    if (authority.indexOf(':', colonIdx + 1) !== -1) {
      return {
        ok: false,
        code: 'INVALID_URL',
        message: 'Malformed host:port authority.',
      };
    }
    rawHost = authority.slice(0, colonIdx);
    const portStr = authority.slice(colonIdx + 1);
    if (!/^\d{1,5}$/.test(portStr)) {
      return {
        ok: false,
        code: 'INVALID_URL',
        message: 'Invalid URL port.',
      };
    }
    const portNum = Number(portStr);
    if (portNum < 1 || portNum > 65535) {
      return {
        ok: false,
        code: 'INVALID_URL',
        message: 'URL port out of range.',
      };
    }
    if (portNum !== 443) {
      normalizedPort = `:${portNum}`;
    }
  }

  const hostname = rawHost.toLowerCase().replace(/\.$/, '');
  const isAllowedLocalhost = Boolean(opts?.allowLocalhost) && hostname === 'localhost';

  if (
    !isAllowedLocalhost &&
    (hostname.length > 253 || !VALID_DNS_HOSTNAME_RE.test(hostname))
  ) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: `Invalid hostname "${rawHost}".`,
    };
  }

  return {
    ok: true,
    normalizedUrl: `https://${hostname}${normalizedPort}${rest}`,
  };
}
