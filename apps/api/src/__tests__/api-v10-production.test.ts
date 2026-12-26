import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';
import type { AuthUserDto } from '../types.js';

const ORIGINAL_ENV = { ...process.env };

function restoreEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

describe('v10 Production Cutover, Cloudflare Email OTP & App Store Compliance', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
    restoreEnv();
  });

  async function spawnSqliteApp(envOverrides: Record<string, string | undefined>): Promise<{
    built: BuiltArenaApp;
    baseUrl: string;
    dbPath: string;
  }> {
    for (const [k, v] of Object.entries(envOverrides)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bxarena-v10-'));
    const dbPath = path.join(tmpDir, 'arena.sqlite');
    const built = await buildApp({
      storageEngine: 'sqlite',
      sqlitePath: dbPath,
      logger: false,
      otpOptions: { perEmailCooldownMs: 0, perEmailHourlyMax: 500 },
    });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });
    cleanups.push(async () => {
      await built.app.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });
    return { built, baseUrl, dbPath };
  }

  it('initializes SEED_MODE=production with 630 real shops and zero fake tournaments/users/clubs', async () => {
    const { baseUrl } = await spawnSqliteApp({
      NODE_ENV: 'production',
      SEED_MODE: 'production',
      ALLOW_DEMO_LOGIN: 'false',
      CF_EMAIL_API_TOKEN: undefined,
      RESEND_API_KEY: undefined,
    });

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      ok: boolean;
      seedMode: string;
      demoLoginEnabled: boolean;
      tableCounts: Record<string, number>;
      minClientVersions: { ios: string; android: string; miniprogram: string };
    };
    expect(health.ok).toBe(true);
    expect(health.seedMode).toBe('production');
    expect(health.demoLoginEnabled).toBe(false);
    expect(health.minClientVersions.ios).toBe('1.0.0');
    expect(health.tableCounts.stores).toBeGreaterThanOrEqual(600);
    expect(health.tableCounts.tournaments).toBe(0);
    expect(health.tableCounts.users).toBe(0);
    expect(health.tableCounts.clubs).toBe(0);
    expect(health.tableCounts.referee_profiles).toBe(0);

    // Demo login is hard-blocked in production
    const demoRes = await fetch(`${baseUrl}/api/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'benj_hk' }),
    });
    expect(demoRes.status).toBe(403);

    // /api/auth/me exposes demoLoginEnabled=false so frontend hides demo buttons
    const meRes = await fetch(`${baseUrl}/api/auth/me`);
    const me = (await meRes.json()) as { authenticated: boolean; demoLoginEnabled: boolean };
    expect(me.authenticated).toBe(false);
    expect(me.demoLoginEnabled).toBe(false);

    // Unconfigured mailer fails closed with 503 and never leaks devOtpPreview
    const otpRes = await fetch(`${baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'player@bxarena.com' }),
    });
    expect(otpRes.status).toBe(503);
    const otpErr = (await otpRes.json()) as { error?: string; devOtpPreview?: string };
    expect(otpErr.error).toBe('OTP_MAILER_UNCONFIGURED');
    expect(otpErr.devOtpPreview).toBeUndefined();
  });

  it('supports Apple Review account login, Cloudflare Email Sending OTP, UGC club report, and DELETE /api/auth/account', async () => {
    const sentEmails: Array<{ url: string; body: Record<string, unknown> }> = [];
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('api.cloudflare.com/client/v4/accounts/') && url.endsWith('/email/sending/send')) {
        sentEmails.push({
          url,
          body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
        });
        return new Response(JSON.stringify({ success: true, result: { id: 'cf-msg-1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return realFetch(input, init);
    });

    const { baseUrl } = await spawnSqliteApp({
      NODE_ENV: 'production',
      SEED_MODE: 'production',
      ALLOW_DEMO_LOGIN: 'false',
      CF_ACCOUNT_ID: '36d36629793c68fc3250418e584b8296',
      CF_EMAIL_API_TOKEN: 'cf-test-token-not-real',
      OTP_FROM_EMAIL: 'BX Arena <noreply@bxarena.com>',
      APPLE_REVIEW_EMAIL: 'apple-reviewer@bxarena.com',
      APPLE_REVIEW_OTP: '246810',
    });

    // 1. Real user OTP dispatched via Cloudflare Email Sending (zero devOtpPreview)
    const reqReal = await fetch(`${baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'founder@bxarena.com' }),
    });
    expect(reqReal.status).toBe(200);
    const reqRealJson = (await reqReal.json()) as { ok: boolean; devOtpPreview?: string };
    expect(reqRealJson.devOtpPreview).toBeUndefined();
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.body.from).toEqual({ address: 'noreply@bxarena.com', name: 'BX Arena' });
    expect(sentEmails[0]?.body.to).toBe('founder@bxarena.com');
    const codeMatch = /\b(\d{6})\b/.exec(String(sentEmails[0]?.body.text ?? ''));
    expect(codeMatch?.[1]).toMatch(/^\d{6}$/);

    const verFounder = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Surface': 'CAPACITOR_IOS',
      },
      body: JSON.stringify({ email: 'founder@bxarena.com', code: codeMatch![1] }),
    });
    expect(verFounder.status).toBe(200);
    const founderAuth = (await verFounder.json()) as { sessionToken: string; user: AuthUserDto };
    expect(founderAuth.sessionToken.length).toBeGreaterThanOrEqual(16);

    // 2. Apple Reviewer logs in with static OTP without hitting Cloudflare Email API
    const reqRev = await fetch(`${baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'apple-reviewer@bxarena.com' }),
    });
    expect(reqRev.status).toBe(200);
    expect(sentEmails).toHaveLength(1); // No external email sent for static reviewer account

    const verRev = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Surface': 'CAPACITOR_IOS',
      },
      body: JSON.stringify({ email: 'apple-reviewer@bxarena.com', code: '246810' }),
    });
    expect(verRev.status).toBe(200);
    const revAuth = (await verRev.json()) as { sessionToken: string; user: AuthUserDto };

    // 3. Founder creates a club + announcement; Reviewer reports & blocks author (Guideline 1.2)
    const createClub = await fetch(`${baseUrl}/api/clubs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${founderAuth.sessionToken}`,
      },
      body: JSON.stringify({
        name: 'Kowloon Spin Club',
        tag: 'KSC',
        region: 'HK',
        city: 'Hong Kong',
        district: 'Mong Kok',
        bio: 'Weekly 3on3 competitive ladder',
      }),
    });
    expect(createClub.status).toBe(201);
    const clubData = (await createClub.json()) as { club: { clubId: string } };

    const postAnn = await fetch(`${baseUrl}/api/clubs/${clubData.club.clubId}/announcements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${founderAuth.sessionToken}`,
      },
      body: JSON.stringify({
        title: 'Sunday Practice',
        body: 'Bring 3on3 decks at 2pm.',
      }),
    });
    expect(postAnn.status).toBe(201);
    const annData = (await postAnn.json()) as { announcement: { announcementId: string } };

    const reportAnn = await fetch(
      `${baseUrl}/api/clubs/${clubData.club.clubId}/announcements/${annData.announcement.announcementId}/report`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${revAuth.sessionToken}`,
        },
        body: JSON.stringify({ reason: 'SPAM_OR_FAKE_EVENT', blockAuthor: true }),
      },
    );
    expect(reportAnn.status).toBe(200);
    const reportJson = (await reportAnn.json()) as { ok: boolean; blocked: boolean };
    expect(reportJson.blocked).toBe(true);

    // Blocked author's announcement is immediately hidden from reporter
    const detailAfterBlock = await fetch(`${baseUrl}/api/clubs/${clubData.club.clubId}`, {
      headers: { Authorization: `Bearer ${revAuth.sessionToken}` },
    });
    const detailJson = (await detailAfterBlock.json()) as { announcements: unknown[] };
    expect(detailJson.announcements).toHaveLength(0);

    // 4. Guideline 5.1.1(v) Account Deletion requires exact confirmPhrase='DELETE'
    const badDel = await fetch(`${baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${founderAuth.sessionToken}`,
      },
      body: JSON.stringify({ confirmPhrase: 'WRONG' }),
    });
    expect(badDel.status).toBe(400);

    const goodDel = await fetch(`${baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${founderAuth.sessionToken}`,
      },
      body: JSON.stringify({ confirmPhrase: 'DELETE' }),
    });
    expect(goodDel.status).toBe(200);

    // Session is revoked immediately after deletion
    const afterDelMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${founderAuth.sessionToken}` },
    });
    const afterDelJson = (await afterDelMe.json()) as { authenticated: boolean };
    expect(afterDelJson.authenticated).toBe(false);
  });
});
