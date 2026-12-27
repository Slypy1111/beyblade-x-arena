import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';
import { SESSION_TTL_MS, hashPassword, verifyPassword } from '../auth.js';

const ORIGINAL_ENV = { ...process.env };

function restoreEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

function extractCookieHeader(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  const firstPart = raw.split(';')[0]?.trim() ?? '';
  return firstPart;
}

describe('v12 Password Auth, 90-Day Sliding Sessions, Clean-Slate Cutover & Client Releases', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
    restoreEnv();
  });

  async function spawnSqliteApp(
    envOverrides: Record<string, string | undefined>,
    existingDbPath?: string,
  ): Promise<{
    built: BuiltArenaApp;
    baseUrl: string;
    dbPath: string;
    tmpDir: string;
  }> {
    for (const [k, v] of Object.entries(envOverrides)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    const tmpDir = existingDbPath
      ? path.dirname(existingDbPath)
      : fs.mkdtempSync(path.join(os.tmpdir(), 'bxarena-v12-'));
    const dbPath = existingDbPath ?? path.join(tmpDir, 'arena.sqlite');
    const built = await buildApp({
      storageEngine: 'sqlite',
      sqlitePath: dbPath,
      logger: false,
      otpOptions: {
        perEmailCooldownMs: 0,
        perEmailHourlyMax: 500,
        externalMailerConfigured: false,
      },
    });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });
    cleanups.push(async () => {
      await built.app.close();
      if (!existingDbPath) {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
    return { built, baseUrl, dbPath, tmpDir };
  }

  it('hashes passwords with per-user salted scrypt and verifies in constant time', async () => {
    const hashA = await hashPassword('BladerX#2026');
    const hashB = await hashPassword('BladerX#2026');
    expect(hashA).toMatch(/^scrypt\$16384\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
    expect(hashA).not.toBe(hashB);
    expect(await verifyPassword('BladerX#2026', hashA)).toBe(true);
    expect(await verifyPassword('WrongPass#999', hashA)).toBe(false);
    expect(await verifyPassword('Anything123', null)).toBe(false);
  });

  it('supports OTP-first registration -> set password -> Email+Password login on Web & Android Bearer', async () => {
    const { baseUrl } = await spawnSqliteApp({
      NODE_ENV: 'test',
      SEED_MODE: 'production',
      CF_EMAIL_API_TOKEN: undefined,
      RESEND_API_KEY: undefined,
    });

    // 1. Request OTP for new blader
    const otpReq = await fetch(`${baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'wizard.rod@bxarena.test' }),
    });
    expect(otpReq.status).toBe(200);
    const otpBody = (await otpReq.json()) as { devOtpPreview: string };
    expect(otpBody.devOtpPreview).toMatch(/^\d{6}$/);

    // 2. Verify OTP on Web surface -> user hasPassword === false
    const verifyRes = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'wizard.rod@bxarena.test',
        code: otpBody.devOtpPreview,
        displayName: 'Wizard Rod HK',
      }),
    });
    expect(verifyRes.status).toBe(200);
    const webCookie = extractCookieHeader(verifyRes);
    expect(webCookie).toContain('bxa_sid=');
    const verifyJson = (await verifyRes.json()) as {
      user: { hasPassword: boolean; email: string };
      isNewAccount: boolean;
      sessionToken?: string;
    };
    expect(verifyJson.isNewAccount).toBe(true);
    expect(verifyJson.user.hasPassword).toBe(false);
    expect(verifyJson.sessionToken).toBeUndefined();

    // 3. Set initial password without needing currentPassword
    const setPassRes = await fetch(`${baseUrl}/api/auth/password/set`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: webCookie,
      },
      body: JSON.stringify({ newPassword: 'MySecretBey2026' }),
    });
    expect(setPassRes.status).toBe(200);
    const setPassJson = (await setPassRes.json()) as {
      ok: true;
      user: { hasPassword: boolean; passwordUpdatedAt: string | null };
    };
    expect(setPassJson.user.hasPassword).toBe(true);
    expect(setPassJson.user.passwordUpdatedAt).toBeTruthy();

    // 4. Login with Email + Password on Android native surface -> receives Bearer sessionToken
    const androidLogin = await fetch(`${baseUrl}/api/auth/password/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Surface': 'CAPACITOR_ANDROID',
      },
      body: JSON.stringify({
        email: 'wizard.rod@bxarena.test',
        password: 'MySecretBey2026',
        returnTo: '/events',
      }),
    });
    expect(androidLogin.status).toBe(200);
    const androidJson = (await androidLogin.json()) as {
      user: { email: string; hasPassword: boolean };
      sessionToken?: string;
      safeReturnTo: string;
    };
    expect(androidJson.sessionToken).toBeTruthy();
    expect(androidJson.safeReturnTo).toBe('/events');
    expect(androidJson.user.hasPassword).toBe(true);

    // 5. Same-device Android reopen authenticates cleanly via Bearer token
    const meAndroid = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        'X-Client-Surface': 'CAPACITOR_ANDROID',
        Authorization: `Bearer ${androidJson.sessionToken}`,
      },
    });
    expect(meAndroid.status).toBe(200);
    const meJson = (await meAndroid.json()) as {
      authenticated: boolean;
      user: { email: string } | null;
      sessionExpiresAt?: string;
    };
    expect(meJson.authenticated).toBe(true);
    expect(meJson.user?.email).toBe('wizard.rod@bxarena.test');
    expect(meJson.sessionExpiresAt).toBeTruthy();

    // 6. Changing password on Android revokes the earlier Web session while keeping Android alive
    const changePass = await fetch(`${baseUrl}/api/auth/password/set`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Surface': 'CAPACITOR_ANDROID',
        Authorization: `Bearer ${androidJson.sessionToken}`,
      },
      body: JSON.stringify({
        currentPassword: 'MySecretBey2026',
        newPassword: 'UpdatedBeyPass#99',
      }),
    });
    expect(changePass.status).toBe(200);
    const changeJson = (await changePass.json()) as { revokedOtherSessions: number };
    expect(changeJson.revokedOtherSessions).toBe(1);

    const oldWebMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: webCookie },
    });
    expect(((await oldWebMe.json()) as { authenticated: boolean }).authenticated).toBe(false);

    const stillAliveAndroidMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        'X-Client-Surface': 'CAPACITOR_ANDROID',
        Authorization: `Bearer ${androidJson.sessionToken}`,
      },
    });
    expect(((await stillAliveAndroidMe.json()) as { authenticated: boolean }).authenticated).toBe(
      true,
    );
  });

  it('enforces brute-force lockout after 5 wrong passwords and unlocks via OTP password reset', async () => {
    const { baseUrl } = await spawnSqliteApp({
      NODE_ENV: 'test',
      SEED_MODE: 'production',
      CF_EMAIL_API_TOKEN: undefined,
      RESEND_API_KEY: undefined,
    });

    // Register via OTP + set password
    const otp1 = (await (
      await fetch(`${baseUrl}/api/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'lockout@bxarena.test' }),
      })
    ).json()) as { devOtpPreview: string };

    const verify = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'lockout@bxarena.test', code: otp1.devOtpPreview }),
    });
    const cookie = extractCookieHeader(verify);

    await fetch(`${baseUrl}/api/auth/password/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ newPassword: 'InitialPassword1' }),
    });

    // 4 wrong attempts -> 401; 5th wrong attempt -> 429 lockout
    for (let i = 1; i <= 4; i++) {
      const bad = await fetch(`${baseUrl}/api/auth/password/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'lockout@bxarena.test', password: `WrongPass${i}` }),
      });
      expect(bad.status).toBe(401);
    }

    const fifth = await fetch(`${baseUrl}/api/auth/password/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'lockout@bxarena.test', password: 'WrongPass5' }),
    });
    expect(fifth.status).toBe(429);

    // Even right password is blocked while locked out
    const blocked = await fetch(`${baseUrl}/api/auth/password/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'lockout@bxarena.test', password: 'InitialPassword1' }),
    });
    expect(blocked.status).toBe(429);

    // Reset password via Email OTP -> unlocks account, revokes prior session, allows new login
    const otp2 = (await (
      await fetch(`${baseUrl}/api/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'lockout@bxarena.test' }),
      })
    ).json()) as { devOtpPreview: string };

    const resetRes = await fetch(`${baseUrl}/api/auth/password/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'lockout@bxarena.test',
        code: otp2.devOtpPreview,
        newPassword: 'RecoveredPass2026',
      }),
    });
    expect(resetRes.status).toBe(200);
    const resetJson = (await resetRes.json()) as { revokedSessions: number; user: { hasPassword: boolean } };
    expect(resetJson.revokedSessions).toBeGreaterThanOrEqual(1);
    expect(resetJson.user.hasPassword).toBe(true);

    // Prior cookie is revoked
    const oldMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    expect(((await oldMe.json()) as { authenticated: boolean }).authenticated).toBe(false);

    // Login with new password works cleanly
    const freshLogin = await fetch(`${baseUrl}/api/auth/password/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'lockout@bxarena.test', password: 'RecoveredPass2026' }),
    });
    expect(freshLogin.status).toBe(200);
  });

  it('slides 90-day session expiry forward when user returns after >24h', async () => {
    const { built, baseUrl } = await spawnSqliteApp({
      NODE_ENV: 'test',
      SEED_MODE: 'production',
      CF_EMAIL_API_TOKEN: undefined,
      RESEND_API_KEY: undefined,
    });

    const otp = (await (
      await fetch(`${baseUrl}/api/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'sliding@bxarena.test' }),
      })
    ).json()) as { devOtpPreview: string };

    const verify = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Surface': 'CAPACITOR_IOS',
      },
      body: JSON.stringify({ email: 'sliding@bxarena.test', code: otp.devOtpPreview }),
    });
    const { sessionToken } = (await verify.json()) as { sessionToken: string };
    expect(sessionToken).toBeTruthy();

    const t0 = Date.now();
    const initial = built.service.getSessionAuthResult(sessionToken, t0);
    expect(initial).not.toBeNull();
    expect(initial!.refreshed).toBe(false);
    expect(initial!.expiresAtMs).toBeGreaterThanOrEqual(t0 + SESSION_TTL_MS - 10_000);

    // Simulate returning 5 days later -> session window slides forward by 5 days
    const fiveDaysLater = t0 + 5 * 24 * 60 * 60 * 1000;
    const slid = built.service.getSessionAuthResult(sessionToken, fiveDaysLater);
    expect(slid).not.toBeNull();
    expect(slid!.refreshed).toBe(true);
    expect(slid!.expiresAtMs).toBe(fiveDaysLater + SESSION_TTL_MS);
  });

  it('runs idempotent CLEAN_SLATE_CUTOVER_ID once (keeping 630 shops) and preserves subsequent real users', async () => {
    // 1. Seed a DB in demo mode (polluted with test users, tournaments, clubs)
    const first = await spawnSqliteApp({
      NODE_ENV: 'test',
      SEED_MODE: 'demo',
      CLEAN_SLATE_CUTOVER_ID: undefined,
    });
    const healthBefore = (await (await fetch(`${first.baseUrl}/api/health`)).json()) as {
      tableCounts: Record<string, number>;
    };
    expect(healthBefore.tableCounts.tournaments).toBeGreaterThan(0);
    expect(healthBefore.tableCounts.clubs).toBeGreaterThan(0);
    await first.built.app.close();

    // 2. Boot same SQLite file in production with CLEAN_SLATE_CUTOVER_ID -> wipes test data, keeps 630 shops
    const second = await spawnSqliteApp(
      {
        NODE_ENV: 'test',
        SEED_MODE: 'production',
        CLEAN_SLATE_CUTOVER_ID: 'launch-2026-12-27-v1',
        MIN_ANDROID_BUILD: '16',
        MIN_IOS_BUILD: '17',
      },
      first.dbPath,
    );
    const healthAfter = (await (await fetch(`${second.baseUrl}/api/health`)).json()) as {
      cleanSlateCutoverId: string | null;
      tableCounts: Record<string, number>;
      clientReleases: {
        android: { minBuild: number; downloadUrl: string };
        ios: { minBuild: number };
      };
    };
    expect(healthAfter.cleanSlateCutoverId).toBe('launch-2026-12-27-v1');
    expect(healthAfter.tableCounts.stores).toBe(630);
    expect(healthAfter.tableCounts.tournaments).toBe(0);
    expect(healthAfter.tableCounts.users).toBe(0);
    expect(healthAfter.tableCounts.clubs).toBe(0);
    expect(healthAfter.clientReleases.android.minBuild).toBeGreaterThanOrEqual(16);
    expect(healthAfter.clientReleases.android.downloadUrl).toContain('BeybladeXArena-release.apk');

    // 3. Register a REAL user after cutover
    const otp = (await (
      await fetch(`${second.baseUrl}/api/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'realplayer@bxarena.test' }),
      })
    ).json()) as { devOtpPreview: string };
    await fetch(`${second.baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'realplayer@bxarena.test', code: otp.devOtpPreview }),
    });
    await second.built.app.close();

    // 4. Restart container with SAME CLEAN_SLATE_CUTOVER_ID -> real user is NOT wiped!
    const third = await spawnSqliteApp(
      {
        NODE_ENV: 'test',
        SEED_MODE: 'production',
        CLEAN_SLATE_CUTOVER_ID: 'launch-2026-12-27-v1',
      },
      first.dbPath,
    );
    const healthRestart = (await (await fetch(`${third.baseUrl}/api/health`)).json()) as {
      tableCounts: Record<string, number>;
    };
    expect(healthRestart.tableCounts.users).toBe(1);
    expect(healthRestart.tableCounts.stores).toBe(630);
  });

  it('protects POST /api/admin/clean-slate with HMAC-SHA256 signature', async () => {
    const secret = 'test-super-secret-key-2026';
    const { baseUrl } = await spawnSqliteApp({
      NODE_ENV: 'test',
      SEED_MODE: 'demo',
      AUTH_OTP_SECRET: secret,
    });

    const unsigned = await fetch(`${baseUrl}/api/admin/clean-slate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'CLEAN_SLATE_KEEP_STORES' }),
    });
    expect(unsigned.status).toBe(403);

    const payload = JSON.stringify({ confirm: 'CLEAN_SLATE_KEEP_STORES' });
    const ts = String(Date.now());
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');

    const signed = await fetch(`${baseUrl}/api/admin/clean-slate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Timestamp': ts,
        'X-Admin-Signature': sig,
      },
      body: payload,
    });
    expect(signed.status).toBe(200);
    const result = (await signed.json()) as {
      ok: true;
      stores: number;
      tournaments: number;
      users: number;
      clubs: number;
    };
    expect(result.stores).toBe(630);
    expect(result.tournaments).toBe(0);
    expect(result.users).toBe(0);
    expect(result.clubs).toBe(0);
  });
});
