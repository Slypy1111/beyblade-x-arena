import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUserDto, SessionRecord, UserAccount } from './types.js';

export const SESSION_COOKIE_HTTPS = '__Host-bxa_sid';
export const SESSION_COOKIE_HTTP = 'bxa_sid';
export const OTP_TTL_SECONDS = 600;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const SESSION_SLIDE_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const ACCOUNT_LINK_CODE_TTL_MS = 10 * 60 * 1000;
export const WECHAT_SYNTHETIC_EMAIL_SUFFIX = '@wechat.miniprogram.local';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_LOCKOUT_THRESHOLD = 5;
export const PASSWORD_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const DUMMY_PASSWORD_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_PASSWORD_KEY = '00'.repeat(SCRYPT_KEYLEN);

export function validatePasswordStrength(
  raw: string,
): { valid: true } | { valid: false; reason: string } {
  if (typeof raw !== 'string') {
    return { valid: false, reason: 'Password must be a string.' };
  }
  if (raw.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      reason: `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`,
    };
  }
  if (raw.length > PASSWORD_MAX_LENGTH) {
    return {
      valid: false,
      reason: `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`,
    };
  }
  if (raw.trim().length === 0) {
    return {
      valid: false,
      reason: 'Password cannot consist solely of whitespace.',
    };
  }
  return { valid: true };
}

function deriveScryptHex(
  password: string,
  saltHex: string,
  N: number,
  r: number,
  p: number,
  keylen: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      Buffer.from(saltHex, 'hex'),
      keylen,
      { N, r, p, maxmem: SCRYPT_MAXMEM },
      (err, derived) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(derived.toString('hex'));
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const keyHex = await deriveScryptHex(
    password,
    saltHex,
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    SCRYPT_KEYLEN,
  );
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${saltHex}$${keyHex}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') {
    // Constant-work dummy derivation prevents timing-based account enumeration.
    const dummy = await deriveScryptHex(
      password,
      DUMMY_PASSWORD_SALT,
      SCRYPT_N,
      SCRYPT_R,
      SCRYPT_P,
      SCRYPT_KEYLEN,
    );
    timingSafeHexEquals(dummy, DUMMY_PASSWORD_KEY);
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }
  const N = Number.parseInt(parts[1] ?? '', 10);
  const r = Number.parseInt(parts[2] ?? '', 10);
  const p = Number.parseInt(parts[3] ?? '', 10);
  const saltHex = parts[4] ?? '';
  const expectedKeyHex = parts[5] ?? '';
  if (
    !Number.isFinite(N) ||
    !Number.isFinite(r) ||
    !Number.isFinite(p) ||
    N < 1024 ||
    r < 1 ||
    p < 1 ||
    saltHex.length < 16 ||
    expectedKeyHex.length < 32
  ) {
    return false;
  }

  const keylen = Math.floor(expectedKeyHex.length / 2);
  const derivedHex = await deriveScryptHex(password, saltHex, N, r, p, keylen);
  return timingSafeHexEquals(derivedHex, expectedKeyHex);
}

export function verifyAdminMaintenanceSignature(
  secret: string | undefined,
  timestampHeader: string | undefined,
  signatureHeader: string | undefined,
  rawBody: string,
  nowMs: number = Date.now(),
): boolean {
  const trimmedSecret = secret?.trim();
  if (!trimmedSecret || !timestampHeader || !signatureHeader) return false;
  const ts = Number.parseInt(timestampHeader.trim(), 10);
  if (!Number.isFinite(ts) || Math.abs(nowMs - ts) > 5 * 60 * 1000) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', trimmedSecret)
    .update(`${ts}.${rawBody}`)
    .digest('hex');
  return timingSafeHexEquals(signatureHeader.trim().toLowerCase(), expected);
}

export function isWechatSyntheticEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(WECHAT_SYNTHETIC_EMAIL_SUFFIX);
}

/**
 * Strict CWE-601 relative-path allowlist for post-auth `returnTo` continuity.
 * Rejects protocol-relative (`//evil.com`), absolute URLs, backslashes, `..`,
 * fragments, and unknown route prefixes while permitting safe whitelisted query params.
 */
export const SAFE_RETURN_TO_ALLOWLIST =
  /^\/(join|tournaments|u|me|create|host|stores|meta|leaderboard|tools|events|clubs|referees)(\/[A-Za-z0-9_-]+)*$/;

export const SAFE_RETURN_TO_QUERY_KEYS = new Set<string>([
  'ref',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'lang',
  'tab',
  'mode',
  'tournament',
  'player',
]);

const SAFE_RETURN_TO_QUERY_VALUE = /^[A-Za-z0-9._-]{1,80}$/;

export const HANDLE_PATTERN = /^[a-z0-9_]{3,24}$/;

export interface ReturnToValidationResult {
  valid: boolean;
  safeReturnTo: string;
  reason?: string;
}

export function validateReturnTo(raw?: string | null): ReturnToValidationResult {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, safeReturnTo: '/' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, safeReturnTo: '/', reason: 'returnTo must be a string.' };
  }
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '/') {
    return { valid: true, safeReturnTo: '/' };
  }
  if (
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.includes('://') ||
    trimmed.includes('@') ||
    trimmed.includes('#')
  ) {
    return {
      valid: false,
      safeReturnTo: '/',
      reason: 'Unsafe redirect target rejected by CWE-601 allowlist.',
    };
  }

  const qIdx = trimmed.indexOf('?');
  const pathname = qIdx === -1 ? trimmed : trimmed.slice(0, qIdx);
  const rawQuery = qIdx === -1 ? '' : trimmed.slice(qIdx + 1);

  if (rawQuery.includes('?')) {
    return {
      valid: false,
      safeReturnTo: '/',
      reason: 'Malformed returnTo query string rejected.',
    };
  }

  if (pathname !== '/' && !SAFE_RETURN_TO_ALLOWLIST.test(pathname)) {
    return {
      valid: false,
      safeReturnTo: '/',
      reason: `Path "${pathname}" is outside the permitted returnTo allowlist.`,
    };
  }

  if (!rawQuery) {
    return { valid: true, safeReturnTo: pathname };
  }

  const parsedParams = new URLSearchParams(rawQuery);
  const safeParams = new URLSearchParams();
  for (const [key, value] of parsedParams.entries()) {
    if (!SAFE_RETURN_TO_QUERY_KEYS.has(key)) {
      return {
        valid: false,
        safeReturnTo: '/',
        reason: `Query parameter "${key}" is not permitted in returnTo.`,
      };
    }
    if (!SAFE_RETURN_TO_QUERY_VALUE.test(value)) {
      return {
        valid: false,
        safeReturnTo: '/',
        reason: `Query parameter "${key}" contains disallowed characters.`,
      };
    }
    safeParams.append(key, value);
  }

  const serialized = safeParams.toString();
  return {
    valid: true,
    safeReturnTo: serialized ? `${pathname}?${serialized}` : pathname,
  };
}

/**
 * Sanitizes a post-auth `returnTo` target, preserving safe whitelisted query parameters
 * while rejecting external URLs, protocol-relative paths (`//`), backslashes, and
 * non-allowlisted paths by returning `'/'`.
 */
export function sanitizeReturnTo(raw?: string | null): string {
  return validateReturnTo(raw).safeReturnTo;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeHandleInput(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function deriveHandleFromEmail(
  email: string,
  existingHandles: ReadonlySet<string>,
): string {
  const local = email.split('@')[0] ?? 'blader';
  const cleaned = local
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  const base = cleaned.length >= 3 ? cleaned : `blader_${cleaned || 'x'}`;
  if (!existingHandles.has(base)) return base;
  for (let i = 2; i < 9999; i++) {
    const candidate = `${base.slice(0, 19)}_${i}`;
    if (!existingHandles.has(candidate)) return candidate;
  }
  return `bld_${crypto.randomBytes(4).toString('hex')}`;
}

export function hashOtpCode(secret: string, normalizedEmail: string, code: string): string {
  return crypto.createHmac('sha256', secret).update(`${normalizedEmail}:${code}`).digest('hex');
}

export function timingSafeHexEquals(hexA: string, hexB: string): boolean {
  if (hexA.length !== hexB.length) return false;
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateSixDigitOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function generateOpaqueSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateBladerId(): string {
  return `bld_${crypto.randomBytes(8).toString('hex')}`;
}

export function isHttpsRequest(req: FastifyRequest): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (req.protocol === 'https') return true;
  const xfProto = req.headers['x-forwarded-proto'];
  if (typeof xfProto === 'string' && xfProto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return false;
}

export const NATIVE_OR_MINIPROGRAM_SURFACES: ReadonlySet<string> = new Set([
  'CAPACITOR_IOS',
  'CAPACITOR_ANDROID',
  'WECHAT_MINIPROGRAM',
]);

export function isNativeOrMiniProgramSurface(req: FastifyRequest): boolean {
  const raw = req.headers['x-client-surface'];
  const headerVal = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase();
  return Boolean(headerVal && NATIVE_OR_MINIPROGRAM_SURFACES.has(headerVal));
}

export function readSessionToken(req: FastifyRequest): string | null {
  const cookies = req.cookies ?? {};
  const fromCookie = cookies[SESSION_COOKIE_HTTPS] ?? cookies[SESSION_COOKIE_HTTP];
  if (typeof fromCookie === 'string' && fromCookie.length >= 16) {
    return fromCookie;
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  if (typeof authHeader === 'string') {
    const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
    if (match?.[1] && match[1].length >= 16) {
      return match[1];
    }
  }

  return null;
}

export function readSessionCookie(req: FastifyRequest): string | null {
  return readSessionToken(req);
}

export function setSessionCookie(req: FastifyRequest, reply: FastifyReply, token: string): void {
  const secure = isHttpsRequest(req);
  const name = secure ? SESSION_COOKIE_HTTPS : SESSION_COOKIE_HTTP;
  reply.setCookie(name, token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookies(req: FastifyRequest, reply: FastifyReply): void {
  const secure = isHttpsRequest(req);
  reply.clearCookie(SESSION_COOKIE_HTTP, { path: '/', httpOnly: true, sameSite: 'lax' });
  reply.clearCookie(SESSION_COOKIE_HTTPS, {
    path: '/',
    httpOnly: true,
    secure,
    sameSite: 'lax',
  });
}

export function resolveContributorBadge(count: number): string | null {
  if (count >= 25) return 'Master Archivist';
  if (count >= 10) return 'Studio Contributor';
  if (count >= 1) return 'Catalog Contributor';
  return null;
}

export function toAuthUserDto(user: UserAccount): AuthUserDto {
  const catalogContributorCount = user.catalogContributorCount ?? 0;
  return {
    bladerId: user.bladerId,
    email: user.email,
    emailVerified: true,
    emailVerifiedAt: user.emailVerifiedAt,
    handle: user.handle,
    displayName: user.displayName,
    homeDistrict: user.homeDistrict,
    bio: user.bio,
    trustTier: user.trustTier,
    hasPassword: Boolean(user.passwordHash),
    passwordUpdatedAt: user.passwordUpdatedAt ?? null,
    hasPasskey: user.passkeyCredentials.length > 0,
    garageCount: user.garage.length,
    catalogContributorCount,
    contributorBadge: resolveContributorBadge(catalogContributorCount),
    primaryClubId: user.primaryClubId ?? null,
    hasWechatBound: Boolean(user.wechatOpenId),
    isWechatSyntheticEmail: isWechatSyntheticEmail(user.email),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function hasCloudflareEmailConfig(): boolean {
  const accountId = process.env.CF_ACCOUNT_ID?.trim();
  const apiToken = process.env.CF_EMAIL_API_TOKEN?.trim();
  const fromEmail = (process.env.OTP_FROM_EMAIL ?? process.env.CF_EMAIL_FROM)?.trim();
  return Boolean(accountId && apiToken && fromEmail);
}

export function hasResendEmailConfig(): boolean {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL ?? process.env.OTP_FROM_EMAIL)?.trim();
  return Boolean(apiKey && fromEmail);
}

export function isAppleReviewAccount(email: string): boolean {
  const reviewEmail = process.env.APPLE_REVIEW_EMAIL?.trim().toLowerCase();
  const reviewOtp = process.env.APPLE_REVIEW_OTP?.trim();
  if (!reviewEmail || !reviewOtp || reviewOtp.length < 6) return false;
  return email.trim().toLowerCase() === reviewEmail;
}

export function verifyAppleReviewOtp(email: string, code: string): boolean {
  if (!isAppleReviewAccount(email)) return false;
  const expected = process.env.APPLE_REVIEW_OTP?.trim() ?? '';
  const candidate = code.trim();
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(expected));
}

function buildOtpEmailContent(code: string): {
  subject: string;
  text: string;
  html: string;
} {
  const ttlMinutes = Math.max(1, Math.floor(OTP_TTL_SECONDS / 60));
  return {
    subject: `BX Arena Verification Code: ${code}`,
    text: `Your BX Arena 6-digit login code is ${code}. It expires in ${ttlMinutes} minutes.\n\n您的 BX Arena 6 位登入驗證碼為 ${code}，有效時間 ${ttlMinutes} 分鐘。`,
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;padding:24px;background:#090d16;color:#f8fafc;border-radius:14px;max-width:480px;">
      <p style="margin:0 0 8px;color:#38bdf8;font-size:12px;letter-spacing:2px;font-weight:700;">BX ARENA · TOURNAMENT PLATFORM</p>
      <p style="margin:0 0 14px;font-size:15px;">Your 6-digit verification code / 您的 6 位登入驗證碼：</p>
      <p style="margin:0 0 16px;font-size:34px;font-weight:800;letter-spacing:8px;color:#ffffff;">${code}</p>
      <p style="margin:0;font-size:13px;color:#94a3b8;">Expires in ${ttlMinutes} minutes. If you did not request this code, ignore this email.</p>
    </div>`,
  };
}

function parseFromAddress(raw: string): { address: string; name?: string } {
  const trimmed = raw.trim();
  const angleMatch = /^(.*?)\s*<([^<>@\s]+@[^<>@\s]+)>$/.exec(trimmed);
  if (angleMatch?.[2]) {
    const name = angleMatch[1]?.trim().replace(/^"|"$/g, '');
    return name ? { address: angleMatch[2].trim(), name } : { address: angleMatch[2].trim() };
  }
  return { address: trimmed };
}

export async function dispatchOtpEmailViaCloudflare(email: string, code: string): Promise<boolean> {
  const accountId = process.env.CF_ACCOUNT_ID?.trim();
  const apiToken = process.env.CF_EMAIL_API_TOKEN?.trim();
  const fromEmail = (process.env.OTP_FROM_EMAIL ?? process.env.CF_EMAIL_FROM)?.trim();
  if (!accountId || !apiToken || !fromEmail) {
    return false;
  }

  const content = buildOtpEmailContent(code);
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/email/sending/send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: parseFromAddress(fromEmail),
        to: email,
        subject: content.subject,
        text: content.text,
        html: content.html,
      }),
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cloudflare Email Sending error (${res.status}): ${errText.slice(0, 240)}`);
  }

  return true;
}

export async function dispatchOtpEmailViaResend(email: string, code: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL ?? process.env.OTP_FROM_EMAIL)?.trim();
  if (!apiKey || !fromEmail) {
    return false;
  }

  const content = buildOtpEmailContent(code);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [email],
      subject: content.subject,
      text: content.text,
      html: content.html,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Resend API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  return true;
}

export interface OtpChallengeRecord {
  challengeId: string;
  email: string;
  codeHash: string;
  expiresAtMs: number;
  attempts: number;
  maxAttempts: number;
  consumed: boolean;
  returnTo: string | null;
  createdAtMs: number;
}

export interface PasskeyChallengeRecord {
  challenge: string;
  bladerId: string | null;
  mode: 'register' | 'authenticate';
  expiresAtMs: number;
}

export interface OtpRuntimeOptions {
  otpSecret?: string;
  perEmailCooldownMs?: number;
  perEmailHourlyMax?: number;
  externalMailerConfigured?: boolean;
  passwordLockoutThreshold?: number;
  passwordLockoutWindowMs?: number;
}

interface PasswordFailureBucket {
  count: number;
  firstFailureAtMs: number;
  lockedUntilMs: number;
}

export class AuthRuntimeStore {
  private readonly otpSecret: string;
  private readonly perEmailCooldownMs: number;
  private readonly perEmailHourlyMax: number;
  private readonly externalMailerConfigured?: boolean;
  private readonly passwordLockoutThreshold: number;
  private readonly passwordLockoutWindowMs: number;
  private readonly challenges = new Map<string, OtpChallengeRecord>();
  private readonly emailRequestLog = new Map<string, number[]>();
  private readonly passkeyChallenges = new Map<string, PasskeyChallengeRecord>();
  private readonly passwordFailures = new Map<string, PasswordFailureBucket>();

  constructor(options: OtpRuntimeOptions = {}) {
    this.otpSecret =
      options.otpSecret ??
      process.env.AUTH_OTP_SECRET ??
      crypto.randomBytes(32).toString('hex');
    const isProd = process.env.NODE_ENV === 'production';
    this.perEmailCooldownMs =
      options.perEmailCooldownMs ?? (isProd ? 30_000 : 0);
    this.perEmailHourlyMax =
      options.perEmailHourlyMax ?? (isProd ? 10 : 500);
    this.externalMailerConfigured = options.externalMailerConfigured;
    this.passwordLockoutThreshold =
      options.passwordLockoutThreshold ?? PASSWORD_LOCKOUT_THRESHOLD;
    this.passwordLockoutWindowMs =
      options.passwordLockoutWindowMs ?? PASSWORD_LOCKOUT_WINDOW_MS;
  }

  hasExternalMailer(): boolean {
    if (this.externalMailerConfigured !== undefined) {
      return this.externalMailerConfigured;
    }
    return hasCloudflareEmailConfig() || hasResendEmailConfig();
  }

  /**
   * Removes expired OTP challenges, passkey challenges, and stale hourly rate-limit buckets
   * so long-running processes do not leak memory.
   */
  pruneExpired(nowMs: number = Date.now()): {
    removedChallenges: number;
    removedRateLogs: number;
    removedPasskeyChallenges: number;
  } {
    let removedChallenges = 0;
    for (const [email, rec] of this.challenges.entries()) {
      if (rec.consumed || nowMs > rec.expiresAtMs) {
        this.challenges.delete(email);
        removedChallenges += 1;
      }
    }

    const windowMs = 60 * 60 * 1000;
    let removedRateLogs = 0;
    for (const [email, timestamps] of this.emailRequestLog.entries()) {
      const fresh = timestamps.filter((ts) => nowMs - ts < windowMs);
      if (fresh.length === 0) {
        this.emailRequestLog.delete(email);
        removedRateLogs += 1;
      } else if (fresh.length !== timestamps.length) {
        this.emailRequestLog.set(email, fresh);
      }
    }

    let removedPasskeyChallenges = 0;
    for (const [challenge, rec] of this.passkeyChallenges.entries()) {
      if (nowMs > rec.expiresAtMs) {
        this.passkeyChallenges.delete(challenge);
        removedPasskeyChallenges += 1;
      }
    }

    for (const [key, bucket] of this.passwordFailures.entries()) {
      const windowExpired = nowMs - bucket.firstFailureAtMs >= this.passwordLockoutWindowMs;
      const lockExpired = bucket.lockedUntilMs === 0 || nowMs >= bucket.lockedUntilMs;
      if (windowExpired && lockExpired) {
        this.passwordFailures.delete(key);
      }
    }

    return { removedChallenges, removedRateLogs, removedPasskeyChallenges };
  }

  private passwordFailureKeys(email: string, ip?: string): string[] {
    const keys = [`email:${email}`];
    const cleanIp = ip?.trim();
    if (cleanIp) {
      keys.push(`ip_email:${cleanIp}:${email}`);
    }
    return keys;
  }

  checkPasswordLoginAllowed(
    email: string,
    ip?: string,
    nowMs: number = Date.now(),
  ): { allowed: true } | { allowed: false; retryAfterSeconds: number; reason: string } {
    this.pruneExpired(nowMs);
    for (const key of this.passwordFailureKeys(email, ip)) {
      const bucket = this.passwordFailures.get(key);
      if (bucket && bucket.lockedUntilMs > nowMs) {
        const retryAfterSeconds = Math.max(1, Math.ceil((bucket.lockedUntilMs - nowMs) / 1000));
        return {
          allowed: false,
          retryAfterSeconds,
          reason: `Too many failed password attempts. Please wait ${retryAfterSeconds}s or sign in with an email verification code.`,
        };
      }
    }
    return { allowed: true };
  }

  recordPasswordLoginFailure(
    email: string,
    ip?: string,
    nowMs: number = Date.now(),
  ): { locked: boolean; remainingAttempts: number; retryAfterSeconds: number } {
    let locked = false;
    let minRemaining = this.passwordLockoutThreshold;
    let maxRetryAfterSeconds = 0;

    for (const key of this.passwordFailureKeys(email, ip)) {
      const prev = this.passwordFailures.get(key);
      const bucket: PasswordFailureBucket =
        !prev || nowMs - prev.firstFailureAtMs >= this.passwordLockoutWindowMs
          ? { count: 0, firstFailureAtMs: nowMs, lockedUntilMs: 0 }
          : prev;

      bucket.count += 1;
      if (bucket.count >= this.passwordLockoutThreshold) {
        bucket.lockedUntilMs = nowMs + this.passwordLockoutWindowMs;
        locked = true;
        maxRetryAfterSeconds = Math.max(
          maxRetryAfterSeconds,
          Math.ceil(this.passwordLockoutWindowMs / 1000),
        );
      }
      this.passwordFailures.set(key, bucket);
      minRemaining = Math.min(minRemaining, Math.max(0, this.passwordLockoutThreshold - bucket.count));
    }

    return {
      locked,
      remainingAttempts: minRemaining,
      retryAfterSeconds: maxRetryAfterSeconds,
    };
  }

  clearPasswordLoginFailures(email: string, ip?: string): void {
    for (const key of this.passwordFailureKeys(email, ip)) {
      this.passwordFailures.delete(key);
    }
  }

  getRuntimeStats(): {
    activeChallenges: number;
    trackedEmailLogs: number;
    activePasskeyChallenges: number;
  } {
    return {
      activeChallenges: this.challenges.size,
      trackedEmailLogs: this.emailRequestLog.size,
      activePasskeyChallenges: this.passkeyChallenges.size,
    };
  }

  checkAndRecordEmailRateLimit(
    email: string,
    nowMs: number = Date.now(),
  ): { allowed: true } | { allowed: false; retryAfterSeconds: number; reason: string } {
    this.pruneExpired(nowMs);
    const windowMs = 60 * 60 * 1000;
    const prev = (this.emailRequestLog.get(email) ?? []).filter((ts) => nowMs - ts < windowMs);

    if (this.perEmailCooldownMs > 0 && prev.length > 0) {
      const last = prev[prev.length - 1]!;
      const elapsed = nowMs - last;
      if (elapsed < this.perEmailCooldownMs) {
        const retryAfterSeconds = Math.max(1, Math.ceil((this.perEmailCooldownMs - elapsed) / 1000));
        return {
          allowed: false,
          retryAfterSeconds,
          reason: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
        };
      }
    }

    if (prev.length >= this.perEmailHourlyMax) {
      const oldest = prev[0]!;
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (nowMs - oldest)) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        reason: 'Too many OTP requests for this email in the past hour.',
      };
    }

    prev.push(nowMs);
    this.emailRequestLog.set(email, prev);
    return { allowed: true };
  }

  issueOtpChallenge(
    email: string,
    returnTo: string | null,
    nowMs: number = Date.now(),
  ): { record: OtpChallengeRecord; code: string } {
    this.pruneExpired(nowMs);
    const code = generateSixDigitOtp();
    const record: OtpChallengeRecord = {
      challengeId: `otp_${crypto.randomBytes(8).toString('hex')}`,
      email,
      codeHash: hashOtpCode(this.otpSecret, email, code),
      expiresAtMs: nowMs + OTP_TTL_SECONDS * 1000,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      consumed: false,
      returnTo,
      createdAtMs: nowMs,
    };
    // Single active challenge per normalized email (supersedes older codes)
    this.challenges.set(email, record);
    return { record, code };
  }

  verifyOtpChallenge(
    email: string,
    code: string,
    nowMs: number = Date.now(),
  ):
    | { ok: true; storedReturnTo: string | null }
    | { ok: false; errorCode: string; message: string; remainingAttempts: number } {
    const record = this.challenges.get(email);
    if (!record || record.consumed) {
      this.pruneExpired(nowMs);
      return {
        ok: false,
        errorCode: 'OTP_INVALID_OR_EXPIRED',
        message: 'Verification code is invalid or expired. Please request a new code.',
        remainingAttempts: 0,
      };
    }

    if (nowMs > record.expiresAtMs) {
      record.consumed = true;
      this.challenges.delete(email);
      return {
        ok: false,
        errorCode: 'OTP_EXPIRED',
        message: 'Verification code has expired. Please request a new 6-digit code.',
        remainingAttempts: 0,
      };
    }

    if (record.attempts >= record.maxAttempts) {
      record.consumed = true;
      this.challenges.delete(email);
      return {
        ok: false,
        errorCode: 'OTP_MAX_ATTEMPTS',
        message: 'Maximum verification attempts reached. Request a fresh code.',
        remainingAttempts: 0,
      };
    }

    const candidateHash = hashOtpCode(this.otpSecret, email, code.trim());
    const matched = timingSafeHexEquals(candidateHash, record.codeHash);

    if (!matched) {
      record.attempts += 1;
      const remainingAttempts = Math.max(0, record.maxAttempts - record.attempts);
      if (remainingAttempts === 0) {
        record.consumed = true;
        this.challenges.delete(email);
      }
      return {
        ok: false,
        errorCode: remainingAttempts === 0 ? 'OTP_MAX_ATTEMPTS' : 'OTP_INVALID',
        message:
          remainingAttempts === 0
            ? 'Code burned after 5 failed attempts. Please request a new verification code.'
            : `Incorrect 6-digit code (${remainingAttempts} attempts remaining).`,
        remainingAttempts,
      };
    }

    record.consumed = true;
    this.challenges.delete(email);
    return { ok: true, storedReturnTo: record.returnTo };
  }

  createPasskeyChallenge(
    bladerId: string | null,
    mode: 'register' | 'authenticate',
    nowMs: number = Date.now(),
  ): PasskeyChallengeRecord {
    this.pruneExpired(nowMs);
    const challenge = crypto.randomBytes(32).toString('base64url');
    const record: PasskeyChallengeRecord = {
      challenge,
      bladerId,
      mode,
      expiresAtMs: nowMs + 5 * 60_000,
    };
    this.passkeyChallenges.set(challenge, record);
    return record;
  }

  clear(): void {
    this.challenges.clear();
    this.emailRequestLog.clear();
    this.passkeyChallenges.clear();
    this.passwordFailures.clear();
  }
}

export function createSessionRecord(bladerId: string, nowMs: number = Date.now()): {
  token: string;
  session: SessionRecord;
} {
  const token = generateOpaqueSessionToken();
  const tokenHash = hashSessionToken(token);
  const session: SessionRecord = {
    sessionId: `ses_${crypto.randomBytes(8).toString('hex')}`,
    tokenHash,
    bladerId,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + SESSION_TTL_MS,
    lastSeenAtMs: nowMs,
  };
  return { token, session };
}
