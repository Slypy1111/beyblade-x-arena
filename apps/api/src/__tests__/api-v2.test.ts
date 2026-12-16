import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';

const VALID_DECK_SLOTS = [
  { partIds: ['ux20-glory-valkyrie', 'bit-e'], label: 'UX-20 榮耀戰神 E' },
  { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'], label: '烈鯊鱗甲 7-60LR' },
  {
    partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
    label: '帝皇轟烈 W 9-70H',
  },
];

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] ?? '';
}

describe('Beyblade X Arena v2 Backend Capabilities', () => {
  let built: BuiltArenaApp;
  let baseUrl: string;
  let tempDir: string;
  let tempStorePath: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-v2-test-'));
    tempStorePath = path.join(tempDir, 'store.json');
    built = await buildApp({ storePath: tempStorePath, logger: false });
    const address = await built.app.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = address;
  });

  afterAll(async () => {
    await built.app.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function apiReq<T>(
    method: string,
    urlPath: string,
    options: {
      body?: unknown;
      cookie?: string;
      headers?: Record<string, string>;
    } = {},
  ): Promise<{ status: number; data: T; headers: Headers }> {
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.cookie) {
      headers['Cookie'] = options.cookie;
    }
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = (await res.json()) as T;
    return { status: res.status, data, headers: res.headers };
  }

  async function loginViaEmailOtp(
    email: string,
    extra: { displayName?: string; handle?: string; returnTo?: string } = {},
  ): Promise<{
    cookie: string;
    setCookieRaw: string;
    user: { bladerId: string; email: string; handle: string; displayName: string };
    safeReturnTo: string;
  }> {
    const reqRes = await apiReq<{
      ok: boolean;
      expiresInSeconds: number;
      devOtpPreview?: string;
    }>('POST', '/api/auth/otp/request', {
      body: { email, returnTo: extra.returnTo },
    });
    expect(reqRes.status).toBe(200);
    expect(reqRes.data.ok).toBe(true);
    expect(reqRes.data.expiresInSeconds).toBe(600);
    expect(reqRes.data.devOtpPreview).toMatch(/^\d{6}$/);

    const verifyRes = await apiReq<{
      ok: boolean;
      user: { bladerId: string; email: string; handle: string; displayName: string };
      safeReturnTo: string;
    }>('POST', '/api/auth/otp/verify', {
      body: {
        email,
        code: reqRes.data.devOtpPreview!,
        displayName: extra.displayName,
        handle: extra.handle,
        returnTo: extra.returnTo,
      },
    });
    expect(verifyRes.status).toBe(200);
    const setCookieRaw = verifyRes.headers.get('set-cookie') ?? '';
    return {
      cookie: extractCookiePair(setCookieRaw),
      setCookieRaw,
      user: verifyRes.data.user,
      safeReturnTo: verifyRes.data.safeReturnTo,
    };
  }

  it('9. runs 6-digit Email OTP auth, CWE-601 returnTo allowlist rejection, cookie hygiene, profile edits, and passkey challenge', async () => {
    // CWE-601 open redirect attacks & removed Option B routes rejected strictly
    for (const badReturnTo of [
      '//evil.com/join/MK35',
      'https://evil.com/phish',
      '/\\evil.com',
      '/join/../admin',
      '/join/MK35?next=//evil.com',
      '/evil-route/123',
      '/parts',
      '/parts/ux20',
      '/combos',
      '/deck-builder',
    ]) {
      const badReq = await apiReq<{ error: string }>('POST', '/api/auth/otp/request', {
        body: { email: 'cwe601@example.com', returnTo: badReturnTo },
      });
      expect(badReq.status).toBe(400);
      expect(badReq.data.error).toBe('INVALID_RETURN_TO');
    }

    // Option B allowlisted routes (/leaderboard and /tools) accepted cleanly
    for (const goodReturnTo of ['/leaderboard', '/tools']) {
      const okReq = await apiReq<{ ok: boolean }>('POST', '/api/auth/otp/request', {
        body: { email: `allow_${goodReturnTo.slice(1)}@example.com`, returnTo: goodReturnTo },
      });
      expect(okReq.status).toBe(200);
      expect(okReq.data.ok).toBe(true);
    }

    // Request OTP with valid allowlisted returnTo (/host and /join/:code)
    const hostOtpReq = await apiReq<{ ok: boolean; expiresInSeconds: number; devOtpPreview: string }>(
      'POST',
      '/api/auth/otp/request',
      { body: { email: 'host.wizard@example.com', returnTo: '/host' } },
    );
    expect(hostOtpReq.status).toBe(200);
    expect(hostOtpReq.data.ok).toBe(true);
    const hostVerify = await apiReq<{ ok: boolean; safeReturnTo: string }>(
      'POST',
      '/api/auth/otp/verify',
      {
        body: {
          email: 'host.wizard@example.com',
          code: hostOtpReq.data.devOtpPreview,
          returnTo: '/host',
        },
      },
    );
    expect(hostVerify.status).toBe(200);
    expect(hostVerify.data.safeReturnTo).toBe('/host');

    const otpReq = await apiReq<{ ok: boolean; expiresInSeconds: number; devOtpPreview: string }>(
      'POST',
      '/api/auth/otp/request',
      { body: { email: '  Kowloon.Blader@Example.com ', returnTo: '/join/MK35-X9A2' } },
    );
    expect(otpReq.status).toBe(200);
    expect(otpReq.data.expiresInSeconds).toBe(600);
    expect(otpReq.data.devOtpPreview).toMatch(/^\d{6}$/);

    // Malicious returnTo on /verify is ALSO rejected without burning OTP
    const badVerify = await apiReq<{ error: string }>('POST', '/api/auth/otp/verify', {
      body: {
        email: 'kowloon.blader@example.com',
        code: otpReq.data.devOtpPreview,
        returnTo: '//evil.com',
      },
    });
    expect(badVerify.status).toBe(400);
    expect(badVerify.data.error).toBe('INVALID_RETURN_TO');

    // Wrong OTP attempt returns 401 with remainingAttempts
    const wrongCode = otpReq.data.devOtpPreview === '000000' ? '999999' : '000000';
    const fail1 = await apiReq<{ error: string; remainingAttempts: number }>(
      'POST',
      '/api/auth/otp/verify',
      { body: { email: 'kowloon.blader@example.com', code: wrongCode } },
    );
    expect(fail1.status).toBe(401);
    expect(fail1.data.error).toBe('OTP_INVALID');
    expect(fail1.data.remainingAttempts).toBe(4);

    // 5 failed attempts burn a separate OTP challenge cleanly
    const burnOtp = await apiReq<{ devOtpPreview: string }>('POST', '/api/auth/otp/request', {
      body: { email: 'burn.test@example.com' },
    });
    const wrongBurn = burnOtp.data.devOtpPreview === '111111' ? '222222' : '111111';
    for (let attempt = 1; attempt <= 5; attempt++) {
      const res = await apiReq<{ error: string; remainingAttempts: number }>(
        'POST',
        '/api/auth/otp/verify',
        { body: { email: 'burn.test@example.com', code: wrongBurn } },
      );
      expect(res.status).toBe(401);
      expect(res.data.remainingAttempts).toBe(5 - attempt);
      if (attempt === 5) expect(res.data.error).toBe('OTP_MAX_ATTEMPTS');
    }
    // Even the real code now fails because challenge was burned
    const afterBurn = await apiReq<{ error: string }>('POST', '/api/auth/otp/verify', {
      body: { email: 'burn.test@example.com', code: burnOtp.data.devOtpPreview },
    });
    expect(afterBurn.status).toBe(401);

    // Valid OTP succeeds, sets HttpOnly SameSite=Lax Path=/ cookie, returns safeReturnTo
    const verifyOk = await apiReq<{
      ok: boolean;
      user: { bladerId: string; handle: string; email: string; emailVerified: boolean };
      safeReturnTo: string;
    }>('POST', '/api/auth/otp/verify', {
      body: {
        email: 'kowloon.blader@example.com',
        code: otpReq.data.devOtpPreview,
        displayName: '旺角阿謙',
        handle: 'mk_him_v2',
      },
    });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.data.user.bladerId).toMatch(/^bld_/);
    expect(verifyOk.data.user.handle).toBe('mk_him_v2');
    expect(verifyOk.data.user.email).toBe('kowloon.blader@example.com');
    expect(verifyOk.data.user.emailVerified).toBe(true);
    expect(verifyOk.data.safeReturnTo).toBe('/join/MK35-X9A2');

    const setCookie = verifyOk.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    const cookie = extractCookiePair(setCookie);

    // HTTPS forwarded requests issue __Host-bxa_sid with Secure flag and no Domain
    const otpHttps = await apiReq<{ devOtpPreview: string }>('POST', '/api/auth/otp/request', {
      body: { email: 'https.blader@example.com' },
    });
    const verifyHttps = await apiReq<{ ok: boolean }>('POST', '/api/auth/otp/verify', {
      body: { email: 'https.blader@example.com', code: otpHttps.data.devOtpPreview },
      headers: { 'x-forwarded-proto': 'https' },
    });
    const httpsCookie = verifyHttps.headers.get('set-cookie') ?? '';
    expect(httpsCookie).toContain('__Host-bxa_sid=');
    expect(httpsCookie).toContain('Secure');
    expect(httpsCookie).toContain('HttpOnly');
    expect(httpsCookie).toContain('SameSite=Lax');
    expect(httpsCookie).not.toContain('Domain=');

    // /api/auth/me works with cookie & returns unauthenticated without cookie
    const meAuth = await apiReq<{ authenticated: boolean; user: { handle: string } | null }>(
      'GET',
      '/api/auth/me',
      { cookie },
    );
    expect(meAuth.status).toBe(200);
    expect(meAuth.data.authenticated).toBe(true);
    expect(meAuth.data.user?.handle).toBe('mk_him_v2');

    const meAnon = await apiReq<{ authenticated: boolean; user: null }>('GET', '/api/auth/me');
    expect(meAnon.status).toBe(200);
    expect(meAnon.data.authenticated).toBe(false);
    expect(meAnon.data.user).toBeNull();

    // PATCH /api/auth/profile updates handle, displayName, homeDistrict, bio
    const patched = await apiReq<{
      ok: boolean;
      user: { handle: string; displayName: string; homeDistrict: string; bio: string };
    }>('PATCH', '/api/auth/profile', {
      cookie,
      body: {
        displayName: '旺角極限阿謙',
        handle: '@mk_him_pro',
        homeDistrict: '香港 · 旺角',
        bio: 'CX-13 六格進攻手',
      },
    });
    expect(patched.status).toBe(200);
    expect(patched.data.user.handle).toBe('mk_him_pro');
    expect(patched.data.user.homeDistrict).toBe('香港 · 旺角');

    // Passkey challenge endpoint works for progressive upgrade UI
    const pkChallenge = await apiReq<{
      ok: boolean;
      mode: string;
      challenge: string;
      user: { id: string; name: string };
    }>('POST', '/api/auth/passkey/challenge', { cookie });
    expect(pkChallenge.status).toBe(200);
    expect(pkChallenge.data.mode).toBe('register');
    expect(pkChallenge.data.challenge.length).toBeGreaterThan(20);
    expect(pkChallenge.data.user.name).toBe('mk_him_pro');

    // Session rotation: re-authenticating while carrying an existing cookie invalidates old token
    const otpRotate = await apiReq<{ devOtpPreview: string }>('POST', '/api/auth/otp/request', {
      body: { email: 'kowloon.blader@example.com' },
    });
    const rotated = await apiReq<{ ok: boolean }>('POST', '/api/auth/otp/verify', {
      cookie,
      body: { email: 'kowloon.blader@example.com', code: otpRotate.data.devOtpPreview },
    });
    expect(rotated.status).toBe(200);
    const rotatedCookie = extractCookiePair(rotated.headers.get('set-cookie'));
    expect(rotatedCookie).not.toBe(cookie);
    const oldSessionCheck = await apiReq<{ authenticated: boolean }>('GET', '/api/auth/me', {
      cookie,
    });
    expect(oldSessionCheck.data.authenticated).toBe(false);
    const newSessionCheck = await apiReq<{ authenticated: boolean }>('GET', '/api/auth/me', {
      cookie: rotatedCookie,
    });
    expect(newSessionCheck.data.authenticated).toBe(true);

    // Logout revokes active rotated session
    const logoutRes = await apiReq<{ ok: boolean }>('POST', '/api/auth/logout', {
      cookie: rotatedCookie,
    });
    expect(logoutRes.status).toBe(200);
    const meAfterLogout = await apiReq<{ authenticated: boolean }>('GET', '/api/auth/me', {
      cookie: rotatedCookie,
    });
    expect(meAfterLogout.data.authenticated).toBe(false);

    // Separate app instance checks prod per-email rate limit & external mailer hiding devOtpPreview
    const prodBuilt = await buildApp({
      inMemory: true,
      otpOptions: {
        perEmailCooldownMs: 30_000,
        externalMailerConfigured: true,
      },
    });
    try {
      const r1 = await prodBuilt.app.inject({
        method: 'POST',
        url: '/api/auth/otp/request',
        payload: { email: 'prod-user@example.com' },
      });
      expect(r1.statusCode).toBe(200);
      const body1 = r1.json() as { ok: boolean; devOtpPreview?: string };
      expect(body1.ok).toBe(true);
      expect(body1.devOtpPreview).toBeUndefined();

      const r2 = await prodBuilt.app.inject({
        method: 'POST',
        url: '/api/auth/otp/request',
        payload: { email: 'prod-user@example.com' },
      });
      expect(r2.statusCode).toBe(429);
      expect((r2.json() as { error: string }).error).toBe('OTP_RATE_LIMITED');
    } finally {
      await prodBuilt.app.close();
    }
  });

  it('10. serves pre-seeded HK/JP Blader profiles without leaking email and validates Saved 3on3 Loadout Garage', async () => {
    for (const handle of ['nam_mk', 'lamh_hk', 'tokyomo_jp']) {
      const res = await apiReq<Record<string, unknown>>('GET', `/api/users/${handle}`);
      expect(res.status).toBe(200);
      // STRICT PRIVACY: email must NEVER appear in public Blader profile
      expect('email' in res.data).toBe(false);
      expect(JSON.stringify(res.data)).not.toContain('@beybladex-hk.example');
      expect(JSON.stringify(res.data)).not.toContain('@akiba-beylab.example');

      expect(res.data.handle).toBe(handle);
      expect(res.data.emailVerified).toBe(true);
      expect(Array.isArray(res.data.glickoRatingHistory)).toBe(true);
      expect((res.data.glickoRatingHistory as unknown[]).length).toBeGreaterThanOrEqual(4);
      expect(Array.isArray(res.data.publicLoadouts)).toBe(true);
      expect((res.data.publicLoadouts as unknown[]).length).toBeGreaterThanOrEqual(2);

      const joined = res.data.tournamentsJoined as Array<{ tournamentId: string }>;
      expect(joined.some((t) => t.tournamentId === 'hk-mk-gp-35')).toBe(true);

      const radar = res.data.finishRadar as {
        spin: number;
        over: number;
        burst: number;
        xtreme: number;
      };
      expect(radar.spin + radar.over + radar.burst + radar.xtreme).toBeGreaterThan(0);
    }

    // Glicko leaderboard exposes canonical handles (nam_mk, lamh_hk, tokyomo_jp) matching /u/:handle
    const metaLb = await apiReq<{
      glickoLeaderboard: Array<{ playerId: string; handle: string }>;
    }>('GET', '/api/meta?tournamentId=hk-mk-gp-35');
    expect(metaLb.status).toBe(200);
    expect(metaLb.data.glickoLeaderboard.find((r) => r.playerId === 'hk-mk-gp-35-p10')?.handle).toBe(
      'nam_mk',
    );
    expect(metaLb.data.glickoLeaderboard.find((r) => r.playerId === 'hk-mk-gp-35-p23')?.handle).toBe(
      'lamh_hk',
    );
    expect(metaLb.data.glickoLeaderboard.find((r) => r.playerId === 'hk-mk-gp-35-p03')?.handle).toBe(
      'tokyomo_jp',
    );

    // Garage requires verified email session
    const unauthGarage = await apiReq<{ error: string }>('GET', '/api/me/garage');
    expect(unauthGarage.status).toBe(401);
    expect(unauthGarage.data.error).toBe('AUTH_REQUIRED');

    const { cookie } = await loginViaEmailOtp('garage.blader@example.com', {
      handle: 'garage_tester',
      displayName: '車庫測試員',
    });

    // Reject duplicate canonical mold in 3on3 Garage save
    const badSave = await apiReq<{ error: string }>('POST', '/api/me/garage', {
      cookie,
      body: {
        name: 'Illegal Duplicate UX-20',
        slots: [
          { partIds: ['ux20-glory-valkyrie', 'bit-e'] },
          { partIds: ['ux00-glory-valkyrie-blue', 'bit-w'] },
          { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'] },
        ],
      },
    });
    expect(badSave.status).toBe(400);
    expect(badSave.data.error).toBe('INVALID_DECK');

    // Valid 3on3 Garage save + list + delete
    const saved = await apiReq<{
      ok: boolean;
      loadout: { loadoutId: string; name: string; canonicalSignatures: string[] };
    }>('POST', '/api/me/garage', {
      cookie,
      body: {
        name: '信和主力 3on3',
        notes: '3on3 Tournament Preset',
        isPublic: true,
        slots: VALID_DECK_SLOTS,
      },
    });
    expect(saved.status).toBe(201);
    expect(saved.data.loadout.loadoutId).toMatch(/^ld_/);
    expect(saved.data.loadout.canonicalSignatures).toHaveLength(3);

    const listRes = await apiReq<{ loadouts: Array<{ loadoutId: string }>; total: number }>(
      'GET',
      '/api/me/garage',
      { cookie },
    );
    expect(listRes.status).toBe(200);
    expect(listRes.data.total).toBe(1);

    const delRes = await apiReq<{ ok: boolean; deletedLoadoutId: string }>(
      'DELETE',
      `/api/me/garage/${saved.data.loadout.loadoutId}`,
      { cookie },
    );
    expect(delRes.status).toBe(200);
    expect(delRes.data.deletedLoadoutId).toBe(saved.data.loadout.loadoutId);
  });

  it('11. runs full REGISTRATION_OPEN -> /join/:code signup & waitlist -> CHECK_IN -> SWISS + OG HTML/SVG', async () => {
    const organizer = await loginViaEmailOtp('to.mongkok@example.com', {
      handle: 'to_mongkok_v2',
      displayName: '旺角裁判長',
    });

    // Create real REGISTRATION_OPEN tournament with seatCap = 4
    const created = await apiReq<{
      id: string;
      joinCode: string;
      joinUrl: string;
      tournament: { status: string; seatCap: number; playerCount: number; onSiteFeeNote: string };
      players: unknown[];
    }>('POST', '/api/tournaments', {
      cookie: organizer.cookie,
      body: {
        name: '旺角週末 4人快閃測試賽',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        venueAddress: '旺角信和中心 14/F',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 2,
        seatCap: 4,
        swissRounds: 2,
        topCutFormat: 'SPLIT_START_DE',
        topCutUpperCount: 2,
        topCutLowerCount: 2,
        grandFinalsPolicy: 'BRACKET_RESET',
        deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
        startMode: 'REGISTRATION_OPEN',
        visibility: 'PUBLIC_GLOBE',
        onSiteFeeNote: 'HK$80 現場 FPS / PayMe',
      },
    });
    expect(created.status).toBe(201);
    expect(created.data.tournament.status).toBe('REGISTRATION_OPEN');
    expect(created.data.tournament.seatCap).toBe(4);
    expect(created.data.players).toHaveLength(0);
    expect(created.data.joinCode).toMatch(/^[0-9A-Z]{3,4}-[0-9A-HJ-NP-TV-Z]{4}$/);
    expect(created.data.joinUrl).toBe(`/join/${created.data.joinCode}`);

    const joinCode = created.data.joinCode;
    const tid = created.data.id;

    // Public /api/join/:code preview requires ZERO auth and normalizes Crockford Base32 typos
    const typoCode = joinCode.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l').replace('-', '');
    const preview = await apiReq<{
      tournamentId: string;
      joinCode: string;
      seatsRemaining: number;
      canRegister: boolean;
      requiresAuthToRegister: boolean;
    }>('GET', `/api/join/${typoCode}`);
    expect(preview.status).toBe(200);
    expect(preview.data.tournamentId).toBe(tid);
    expect(preview.data.joinCode).toBe(joinCode);
    expect(preview.data.seatsRemaining).toBe(4);
    expect(preview.data.canRegister).toBe(true);
    expect(preview.data.requiresAuthToRegister).toBe(true);

    // Server-side OG HTML, PNG and SVG card responders work cleanly
    const ogHtmlRes = await fetch(`${baseUrl}/join/${joinCode}`);
    expect(ogHtmlRes.status).toBe(200);
    expect(ogHtmlRes.headers.get('content-type')).toContain('text/html');
    const ogHtml = await ogHtmlRes.text();
    expect(ogHtml).toContain('property="og:title"');
    expect(ogHtml).toContain(`property="og:image"`);
    expect(ogHtml).toContain(`/og/join/${joinCode}.png`);

    const ogSvgRes = await fetch(`${baseUrl}/og/join/${joinCode}.svg`);
    expect(ogSvgRes.status).toBe(200);
    expect(ogSvgRes.headers.get('content-type')).toContain('image/svg+xml');
    const ogSvg = await ogSvgRes.text();
    expect(ogSvg).toContain('<svg ');
    expect(ogSvg).toContain(joinCode);

    // Anonymous register rejected with 401 AUTH_REQUIRED
    const unauthReg = await apiReq<{ error: string }>('POST', `/api/join/${joinCode}/register`, {
      body: { slots: VALID_DECK_SLOTS },
    });
    expect(unauthReg.status).toBe(401);
    expect(unauthReg.data.error).toBe('AUTH_REQUIRED');

    // Register 5 verified bladers -> 1..4 CONFIRMED with tickets, #5 WAITLIST #1
    const tickets: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const blader = await loginViaEmailOtp(`signup.p${i}@example.com`, {
        handle: `signup_p${i}`,
        displayName: `報名選手 #${i}`,
      });
      const regRes = await apiReq<{
        ok: boolean;
        status: 'CONFIRMED' | 'WAITLIST';
        playerId: string | null;
        checkInTicketCode: string | null;
        waitlistPosition: number | null;
      }>('POST', `/api/join/${joinCode}/register`, {
        cookie: blader.cookie,
        body: i <= 3 ? { slots: VALID_DECK_SLOTS } : { reserveSeatWithoutDeck: true },
      });
      expect(regRes.status).toBe(201);
      if (i <= 4) {
        expect(regRes.data.status).toBe('CONFIRMED');
        expect(regRes.data.checkInTicketCode).toMatch(/^CHK-/);
        tickets.push(regRes.data.checkInTicketCode!);
      } else {
        expect(regRes.data.status).toBe('WAITLIST');
        expect(regRes.data.waitlistPosition).toBe(1);
      }
    }

    // Check in all 4 confirmed players by personal ticket -> transitions to CHECK_IN
    for (const ticket of tickets) {
      const chk = await apiReq<{
        ok: boolean;
        tournament: { status: string };
        checkedInCount: number;
      }>('POST', `/api/tournaments/${tid}/checkin`, {
        cookie: organizer.cookie,
        body: { checkInTicketCode: ticket },
      });
      expect(chk.status).toBe(200);
      expect(chk.data.tournament.status).toBe('CHECK_IN');
    }

    // Start Swiss -> locks Phase 1 decks, pairs R1, dispatches stadiums, transitions to SWISS
    const started = await apiReq<{
      ok: boolean;
      tournament: { status: string; currentSwissRound: number };
      swissRounds: Array<{ pairings: unknown[] }>;
      stadiums: Array<{ currentMatchId: string | null }>;
    }>('POST', `/api/tournaments/${tid}/start-swiss`, {
      cookie: organizer.cookie,
      body: { requireCheckedIn: true },
    });
    expect(started.status).toBe(200);
    expect(started.data.tournament.status).toBe('SWISS');
    expect(started.data.tournament.currentSwissRound).toBe(1);
    expect(started.data.swissRounds[0]!.pairings).toHaveLength(2);
    expect(started.data.stadiums.filter((s) => s.currentMatchId !== null)).toHaveLength(2);

    // Private Invite-Only event hides roster from anonymous preview & stays off public globe
    const privateEvt = await apiReq<{
      id: string;
      joinCode: string;
      pin: { trustTier: string };
    }>('POST', '/api/tournaments', {
      cookie: organizer.cookie,
      body: {
        name: '私密店內練習賽 Closed Club',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 2,
        seatCap: 8,
        swissRounds: 3,
        startMode: 'REGISTRATION_OPEN',
        visibility: 'PRIVATE_INVITE_ONLY',
      },
    });
    expect(privateEvt.status).toBe(201);
    expect(privateEvt.data.pin.trustTier).toBe('TIER_0_LINK_ONLY');

    // Save a Garage loadout for a blader and 1-tap register with loadoutId
    const clubBlader = await loginViaEmailOtp('club.member@example.com', {
      handle: 'club_member_hk',
      displayName: '私密社成員',
    });
    const savedPreset = await apiReq<{ loadout: { loadoutId: string } }>('POST', '/api/me/garage', {
      cookie: clubBlader.cookie,
      body: { name: '1-Tap Club Deck', slots: VALID_DECK_SLOTS },
    });
    const regPrivate = await apiReq<{ status: string; hasDeck: boolean }>(
      'POST',
      `/api/join/${privateEvt.data.joinCode}/register`,
      {
        cookie: clubBlader.cookie,
        body: { loadoutId: savedPreset.data.loadout.loadoutId },
      },
    );
    expect(regPrivate.status).toBe(201);
    expect(regPrivate.data.status).toBe('CONFIRMED');
    expect(regPrivate.data.hasDeck).toBe(true);

    // Anonymous preview hides roster on PRIVATE_INVITE_ONLY, while registered member sees it
    const anonPrivate = await apiReq<{ rosterHiddenForPrivacy: boolean; rosterPreview: unknown[] }>(
      'GET',
      `/api/join/${privateEvt.data.joinCode}`,
    );
    expect(anonPrivate.data.rosterHiddenForPrivacy).toBe(true);
    expect(anonPrivate.data.rosterPreview).toHaveLength(0);

    const memberPrivate = await apiReq<{
      rosterHiddenForPrivacy: boolean;
      rosterPreview: unknown[];
      myRegistration: { status: string; hasDeck: boolean } | null;
    }>('GET', `/api/join/${privateEvt.data.joinCode}`, { cookie: clubBlader.cookie });
    expect(memberPrivate.data.rosterHiddenForPrivacy).toBe(false);
    expect(memberPrivate.data.rosterPreview).toHaveLength(1);
    expect(memberPrivate.data.myRegistration?.status).toBe('CONFIRMED');
    expect(memberPrivate.data.myRegistration?.hasDeck).toBe(true);
  });

  it('12. serves 520+ open-data /stores, 6 active /sparring beacons, and cleanly removes dead community-photo routes (404)', async () => {
    // 520+ stores across HK/TW/JP/TH/SG/KR/MY/UK/US/AU
    const allStores = await apiReq<{
      stores: Array<{ storeId: string; region: string; storeType: string; googleMapsUrl: string }>;
      total: number;
      regions: string[];
    }>('GET', '/api/stores');
    expect(allStores.status).toBe(200);
    expect(allStores.data.total).toBeGreaterThanOrEqual(520);
    expect(allStores.data.regions).toEqual(
      expect.arrayContaining(['HK', 'TW', 'JP', 'TH', 'SG', 'KR', 'MY', 'UK', 'US', 'AU']),
    );
    expect(allStores.data.stores.every((s) => s.googleMapsUrl.startsWith('https://'))).toBe(true);

    // Region + type + keyword query filters
    const hkShops = await apiReq<{ stores: Array<{ region: string; storeType: string }>; total: number }>(
      'GET',
      `/api/stores?region=HK&type=TOURNAMENT_SHOP&q=${encodeURIComponent('信和')}`,
    );
    expect(hkShops.status).toBe(200);
    expect(hkShops.data.total).toBeGreaterThanOrEqual(1);
    expect(hkShops.data.stores.every((s) => s.region === 'HK' && s.storeType === 'TOURNAMENT_SHOP')).toBe(
      true,
    );

    // Store apply requires auth
    const unauthStore = await apiReq<{ error: string }>('POST', '/api/stores/apply', {
      body: {
        name: 'Tsuen Wan Bey Shop',
        region: 'HK',
        city: 'Hong Kong',
        district: 'Tsuen Wan',
        address: 'Tsuen Wan Plaza',
        lat: 22.3707,
        lng: 114.1113,
        storeType: 'HOBBY_STORE',
        stadiumCount: 2,
        hours: '12:00-21:00',
      },
    });
    expect(unauthStore.status).toBe(401);

    const { cookie } = await loginViaEmailOtp('community.host@example.com', {
      handle: 'hk_community_host',
      displayName: '荃灣社群主',
    });

    const appliedStore = await apiReq<{
      ok: boolean;
      store: { storeId: string; status: string };
    }>('POST', '/api/stores/apply', {
      cookie,
      body: {
        name: '荃灣南豐中心陀螺館',
        region: 'HK',
        city: 'Hong Kong',
        district: '荃灣 Tsuen Wan',
        address: '荃灣青山公路南豐中心 2/F',
        lat: 22.3736,
        lng: 114.1157,
        storeType: 'TOURNAMENT_SHOP',
        stadiumCount: 4,
        hours: 'Mon–Sun 13:00–22:00',
      },
    });
    expect(appliedStore.status).toBe(201);
    expect(appliedStore.data.store.status).toBe('PENDING_REVIEW');

    // 6 pre-seeded active sparring beacons + authenticated publish
    const sparringInitial = await apiReq<{ beacons: Array<{ beaconId: string }>; total: number }>(
      'GET',
      '/api/sparring',
    );
    expect(sparringInitial.status).toBe(200);
    expect(sparringInitial.data.total).toBe(6);

    const newBeacon = await apiReq<{
      ok: boolean;
      beacon: { beaconId: string; hostHandle: string; format: string };
    }>('POST', '/api/sparring', {
      cookie,
      body: {
        title: '荃灣南豐放工 3on3 約戰',
        venueName: '荃灣南豐中心',
        district: '荃灣 Tsuen Wan',
        region: 'HK',
        openTables: 2,
        format: '3on3',
        skillNote: '練 UX-20 對戰節奏',
      },
    });
    expect(newBeacon.status).toBe(201);
    expect(newBeacon.data.beacon.hostHandle).toBe('hk_community_host');

    const sparringAfter = await apiReq<{ total: number }>('GET', '/api/sparring');
    expect(sparringAfter.data.total).toBe(7);

    // Dead Option B community-photo & media-overrides routes cleanly return 404
    const deadPhotoUpload = await apiReq<Record<string, unknown>>(
      'POST',
      '/api/parts/ux20-glory-valkyrie/community-photo',
      {
        cookie,
        body: { dataUri: 'data:image/png;base64,AAAA', originalPhotoConfirmed: true },
      },
    );
    expect(deadPhotoUpload.status).toBe(404);

    const deadOverrides = await apiReq<Record<string, unknown>>('GET', '/api/parts/media-overrides');
    expect(deadOverrides.status).toBe(404);
  });

  it('13. wires /api/wizard/advise to @beyblade-x/domain makespan/FSM and runs R1 bye-padded Direct Elim', async () => {
    // 13a. Exact N=35, 5R Swiss -> Split-Start DE Top 8 (4U+4L), 3ON3_4_7: S=4 OK (175-233m) vs S=2 RED (281-373m)
    const advS4 = await apiReq<{
      answers: { playerCount: number; swissRounds: number; stadiumCount: number };
      makespan: { minMinutes: number; maxMinutes: number; overtimeSeverity: string };
      recommendation: {
        recommendedAnswers: { swissRounds: number };
        diffs: unknown[];
      };
      activeSteps: { stepIds: string[]; skippedStepIds: string[] };
    }>('POST', '/api/wizard/advise', {
      body: {
        entryStage: 'SWISS_TO_TOPCUT',
        playerCount: 35,
        swissRounds: 5,
        topCutSize: 8,
        topCutFormat: 'SPLIT_START_DE',
        grandFinalsPolicy: 'BRACKET_RESET',
        matchFormat: '3ON3_4_7',
        allowPhase2Resubmit: true,
        stadiumCount: 4,
      },
    });
    expect(advS4.status).toBe(200);
    expect(advS4.data.makespan.minMinutes).toBe(175);
    expect(advS4.data.makespan.maxMinutes).toBe(233);
    expect(advS4.data.makespan.overtimeSeverity).toBe('OK');
    expect(advS4.data.activeSteps.stepIds).toContain('Q4');

    const advS2 = await apiReq<{
      makespan: {
        minMinutes: number;
        maxMinutes: number;
        overtimeSeverity: string;
        mitigations: Array<{ id: string }>;
      };
    }>('POST', '/api/wizard/advise', {
      body: {
        answers: {
          entryStage: 'SWISS_TO_TOPCUT',
          playerCount: 35,
          swissRounds: 5,
          topCutSize: 8,
          topCutFormat: 'SPLIT_START_DE',
          grandFinalsPolicy: 'BRACKET_RESET',
          matchFormat: '3ON3_4_7',
          allowPhase2Resubmit: true,
          stadiumCount: 2,
        },
      },
    });
    expect(advS2.status).toBe(200);
    expect(advS2.data.makespan.minMinutes).toBe(281);
    expect(advS2.data.makespan.maxMinutes).toBe(373);
    expect(advS2.data.makespan.overtimeSeverity).toBe('RED');
    expect(advS2.data.makespan.mitigations.length).toBeGreaterThan(0);

    // 13b. Zero-dead-end FSM: DIRECT_ELIM prunes Q4 & Phase-2 resubmit; AFL_FINAL_EIGHT locks K=8
    const advDirect = await apiReq<{
      activeSteps: { skippedStepIds: string[]; controls: { showPhase2Resubmit: boolean } };
    }>('POST', '/api/wizard/advise', {
      body: { entryStage: 'DIRECT_ELIM', playerCount: 24, topCutFormat: 'SINGLE_ELIM' },
    });
    expect(advDirect.status).toBe(200);
    expect(advDirect.data.activeSteps.skippedStepIds).toContain('Q4');
    expect(advDirect.data.activeSteps.controls.showPhase2Resubmit).toBe(false);

    const advAfl = await apiReq<{
      answers: { topCutSize: number; topCutFormat: string };
      activeSteps: { controls: { showGrandFinalsPolicy: boolean } };
    }>('POST', '/api/wizard/advise', {
      body: {
        entryStage: 'SWISS_TO_TOPCUT',
        playerCount: 32,
        topCutSize: 16,
        topCutFormat: 'AFL_FINAL_EIGHT',
        changedField: 'topCutFormat',
      },
    });
    expect(advAfl.status).toBe(200);
    expect(advAfl.data.answers.topCutSize).toBe(8);
    expect(advAfl.data.activeSteps.controls.showGrandFinalsPolicy).toBe(false);

    // 13c. Create REGISTRATION_OPEN DIRECT_ELIM tournament with non-power-of-2 (5) registered players -> R1 bye-padded 8-slot bracket!
    const host = await loginViaEmailOtp('de.organizer@example.com', {
      handle: 'de_organizer',
      displayName: '直接淘汰裁判長',
    });
    const createdDe = await apiReq<{
      id: string;
      joinCode: string;
      tournament: { status: string; makespanEstimate: { minMinutes: number } | null };
    }>('POST', '/api/tournaments', {
      cookie: host.cookie,
      body: {
        name: '旺角 5人快打單敗盃 (R1 Bye Padding)',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 2,
        seatCap: 8,
        entryStage: 'DIRECT_ELIM',
        topCutFormat: 'SINGLE_ELIM',
        wizardConfig: {
          entryStage: 'DIRECT_ELIM',
          playerCount: 5,
          topCutFormat: 'SINGLE_ELIM',
          stadiumCount: 2,
          matchFormat: '3ON3_4_4',
        },
      },
    });
    expect(createdDe.status).toBe(201);
    expect(createdDe.data.tournament.status).toBe('REGISTRATION_OPEN');
    expect(createdDe.data.tournament.makespanEstimate?.minMinutes).toBeGreaterThan(0);

    for (let i = 1; i <= 5; i++) {
      const p = await loginViaEmailOtp(`de.player${i}@example.com`, {
        handle: `de_player_${i}`,
        displayName: `單敗選手 #${i}`,
      });
      const r = await apiReq<{ status: string }>(
        'POST',
        `/api/join/${createdDe.data.joinCode}/register`,
        { cookie: p.cookie, body: { slots: VALID_DECK_SLOTS } },
      );
      expect(r.status).toBe(201);
      expect(r.data.status).toBe('CONFIRMED');
    }

    const startedDe = await apiReq<{
      ok: boolean;
      tournament: { status: string };
      topCutBracket: {
        format: string;
        totalEntrants: number;
        bracketSize?: number;
        r1Byes?: number;
      };
      stadiums: Array<{ currentMatchId: string | null }>;
    }>('POST', `/api/tournaments/${createdDe.data.id}/start-swiss`, {
      cookie: host.cookie,
      body: {},
    });
    expect(startedDe.status).toBe(200);
    expect(startedDe.data.tournament.status).toBe('TOPCUT');
    expect(startedDe.data.topCutBracket.format).toBe('SINGLE_ELIM');
    expect(startedDe.data.topCutBracket.totalEntrants).toBe(5);
    expect(startedDe.data.topCutBracket.bracketSize).toBe(8);
    expect(startedDe.data.topCutBracket.r1Byes).toBe(3);
    expect(startedDe.data.stadiums.filter((s) => s.currentMatchId !== null).length).toBeGreaterThanOrEqual(
      1,
    );
  });
});
