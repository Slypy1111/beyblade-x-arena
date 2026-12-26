import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';
import type {
  AuthUserDto,
  ClubDetailResponse,
  JoinPreviewResponse,
  TournamentDetailResponse,
} from '../types.js';

const ORIGINAL_ENV = { ...process.env };

function restoreEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

// 4 distinct official hardware topologies: BX 3-part, UX 3-part, CX 5-part, Integrated 2-part (Blade+Ratchet & Ratchet+Bit)
const DECK_MIXED_TOPOLOGIES = [
  {
    partIds: ['bx23-phoenix-wing', 'ratchet-3-60', 'bit-r'],
    label: 'BX 3-Part Phoenix Wing 3-60R',
  },
  {
    partIds: ['ux20-glory-valkyrie', 'bit-e'],
    label: 'Integrated Blade+Ratchet Glory Valkyrie E',
  },
  {
    partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
    label: 'CX 5-Part Emperor Blast W 9-70H',
  },
] as const;

const DECK_UX_AND_INTEGRATED_BIT = [
  {
    partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-h'],
    label: 'UX 3-Part Wizard Rod 1-60H',
  },
  {
    partIds: ['bx23-phoenix-wing', 'bit-tr'],
    label: 'Integrated Ratchet+Bit Phoenix Wing Tr',
  },
  {
    partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'],
    label: 'UX 3-Part Shark Scale 7-60LR',
  },
] as const;

const DECK_PHASE2_COUNTER = [
  {
    partIds: ['ux08-silver-wolf', 'ratchet-9-60', 'bit-fb'],
    label: 'Phase 2 Counter Silver Wolf 9-60FB',
  },
  {
    partIds: ['ux20-glory-valkyrie', 'bit-w'],
    label: 'Phase 2 Counter Glory Valkyrie W',
  },
  {
    partIds: ['cx-chip-valkyrie', 'cx-main-brave', 'cx-assist-slash', 'ratchet-3-60', 'bit-r'],
    label: 'Phase 2 Counter Valkyrie Brave S 3-60R',
  },
] as const;

async function apiJson<T>(
  baseUrl: string,
  method: string,
  route: string,
  options: {
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; data: T; text: string }> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let data = {} as T;
  if (text) {
    try {
      data = JSON.parse(text) as T;
    } catch {
      data = text as unknown as T;
    }
  }
  return { status: res.status, data, text };
}

async function signupOtpUser(
  baseUrl: string,
  email: string,
  opts: { handle?: string; displayName?: string } = {},
): Promise<{ token: string; user: AuthUserDto }> {
  const reqRes = await apiJson<{ ok: boolean; devOtpPreview?: string }>(
    baseUrl,
    'POST',
    '/api/auth/otp/request',
    { body: { email } },
  );
  expect(reqRes.status, `OTP request failed for ${email}: ${reqRes.text}`).toBe(200);
  expect(reqRes.data.devOtpPreview).toMatch(/^\d{6}$/);

  const verRes = await apiJson<{
    ok: boolean;
    user: AuthUserDto;
    sessionToken: string;
  }>(baseUrl, 'POST', '/api/auth/otp/verify', {
    body: {
      email,
      code: reqRes.data.devOtpPreview,
      handle: opts.handle,
      displayName: opts.displayName,
    },
    headers: { 'X-Client-Surface': 'CAPACITOR_IOS' },
  });
  expect(verRes.status, `OTP verify failed for ${email}: ${verRes.text}`).toBe(200);
  return { token: verRes.data.sessionToken, user: verRes.data.user };
}

describe('v11 Zero-State Production SQLite, Multi-Actor Pairwise Matrix & Stateful Metamorphic QA', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
    restoreEnv();
  });

  async function spawnZeroStateSqliteApp(existingDbPath?: string): Promise<{
    built: BuiltArenaApp;
    baseUrl: string;
    dbPath: string;
    tmpDir: string | null;
  }> {
    process.env.DATA_STORE_ENGINE = 'sqlite';
    process.env.SEED_MODE = 'production';
    process.env.NODE_ENV = 'test';
    delete process.env.ALLOW_DEMO_LOGIN;
    delete process.env.CF_EMAIL_API_TOKEN;
    delete process.env.RESEND_API_KEY;

    let tmpDir: string | null = null;
    let dbPath = existingDbPath;
    if (!dbPath) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bxarena-v11-zero-'));
      dbPath = path.join(tmpDir, 'arena.sqlite');
    }

    const built = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
      otpOptions: {
        perEmailCooldownMs: 0,
        perEmailHourlyMax: 500,
        externalMailerConfigured: false,
      },
    });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    const dirToClean = tmpDir;
    cleanups.push(async () => {
      await built.app.close();
      if (dirToClean && fs.existsSync(dirToClean)) {
        fs.rmSync(dirToClean, { recursive: true, force: true });
      }
    });

    return { built, baseUrl, dbPath, tmpDir };
  }

  it('1. zero-state production SQLite smoke: all public & error routes return clean 200/400/401/403/404 with zero 500s', async () => {
    const { baseUrl } = await spawnZeroStateSqliteApp();

    const health = await apiJson<{
      ok: boolean;
      seedMode: string;
      demoLoginEnabled: boolean;
      storageEngine: string;
      tableCounts: Record<string, number>;
    }>(baseUrl, 'GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.data.seedMode).toBe('production');
    expect(health.data.demoLoginEnabled).toBe(false);
    expect(health.data.storageEngine).toBe('sqlite-wal');
    expect(health.data.tableCounts.users).toBe(0);
    expect(health.data.tableCounts.organizers).toBe(0);
    expect(health.data.tableCounts.tournaments).toBe(0);
    expect(health.data.tableCounts.clubs).toBe(0);
    expect(health.data.tableCounts.referee_profiles).toBe(0);
    expect(health.data.tableCounts.discussions).toBe(0);
    expect(health.data.tableCounts.sparring_beacons).toBe(0);
    expect(health.data.tableCounts.stores).toBeGreaterThanOrEqual(600);

    // Demo login MUST return 403 even in test/dev NODE_ENV when SEED_MODE=production
    const demoAttempt = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/auth/demo-login', {
      body: { handle: 'benj_hk' },
    });
    expect(demoAttempt.status).toBe(403);
    expect(demoAttempt.data.error).toBe('DEMO_LOGIN_DISABLED');

    const publicGetRoutes = [
      '/api/auth/me',
      '/api/parts',
      '/api/tournaments',
      '/api/tournaments?publicOnly=true',
      '/api/globe/tournaments',
      '/api/events/square',
      '/api/meta',
      '/api/meta?segment=SWISS',
      '/api/meta?segment=TOPCUT',
      '/api/discussions',
      '/api/leaderboard',
      '/api/leaderboard/clubs',
      '/api/clubs',
      '/api/referees',
      '/api/referees/quiz',
      '/api/sparring',
      '/api/pulse',
      '/api/stores',
    ];
    for (const route of publicGetRoutes) {
      const res = await apiJson<Record<string, unknown>>(baseUrl, 'GET', route);
      expect(res.status, `GET ${route} should be 200 on empty DB, got ${res.status}: ${res.text}`).toBe(200);
    }

    // Bad/nonexistent resource lookups -> clean 404
    for (const route of [
      '/api/tournaments/nonexistent-id',
      '/api/join/DEAD-9999',
      '/api/clubs/nonexistent-club',
      '/api/users/nonexistent_blader',
      '/api/tournaments/nonexistent-id/export.csv',
      '/api/tournaments/nonexistent-id/events',
      '/api/tournaments/nonexistent-id/conflicts',
    ]) {
      const res = await apiJson<{ error: string }>(baseUrl, 'GET', route);
      expect(res.status, `GET ${route} should be 404`).toBe(404);
    }

    const badPin = await apiJson<{ error: string }>(
      baseUrl,
      'POST',
      '/api/globe/pins/no-such-pin/heartbeat',
    );
    expect(badPin.status).toBe(404);

    // Guest unauthenticated access to protected routes -> clean 401
    for (const [method, route, body] of [
      ['POST', '/api/tournaments', { name: 'Guest Cup' }],
      ['GET', '/api/me/tournaments', undefined],
      ['GET', '/api/me/clubs', undefined],
      ['GET', '/api/me/garage', undefined],
      ['GET', '/api/referees/me', undefined],
      ['DELETE', '/api/auth/account', { confirmPhrase: 'DELETE' }],
    ] as const) {
      const res = await apiJson<{ error: string }>(baseUrl, method, route, { body });
      expect(res.status, `${method} ${route} as Guest should be 401`).toBe(401);
    }
  });

  it('2. fixes TestFlight empty-organizers crash, verifies pairwise Wizard/Custom x EntryStage x TopCut x Boundary counts & walk-in dirty names', async () => {
    const { baseUrl } = await spawnZeroStateSqliteApp();
    const orgA = await signupOtpUser(baseUrl, 'org.alpha@bxarena.test', {
      handle: 'org_alpha',
      displayName: 'Alpha Organizer',
    });

    // Exact TestFlight "采用推荐并开赛" repro on 0-organizer production DB!
    const testflightRepro = await apiJson<
      TournamentDetailResponse & { id: string; joinCode: string; pin: { organizerId: string; organizerName: string } }
    >(baseUrl, 'POST', '/api/tournaments', {
      token: orgA.token,
      body: {
        name: '旺角週末 16人標準賽 (TestFlight Repro)',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 4,
        seatCap: 16,
        playerCount: 16,
        swissRounds: 4,
        entryStage: 'SWISS_TO_TOPCUT',
        matchFormat: '3ON3_4_7',
        topCutFormat: 'SPLIT_START_DE',
        topCutUpperCount: 4,
        topCutLowerCount: 4,
        grandFinalsPolicy: 'BRACKET_RESET',
        visibility: 'PUBLIC_GLOBE',
        startMode: 'REGISTRATION_OPEN',
        creationMode: 'WIZARD',
        wizardConfig: {
          entryStage: 'SWISS_TO_TOPCUT',
          playerCount: 16,
          topCutSize: 8,
          topCutFormat: 'SPLIT_START_DE',
          stadiumCount: 4,
        },
      },
    });
    expect(testflightRepro.status, testflightRepro.text).toBe(201);
    expect(testflightRepro.data.tournament.organizerId).toBe(`org-user-${orgA.user.bladerId}`);
    expect(testflightRepro.data.tournament.organizerName).toBe('Alpha Organizer');
    expect(testflightRepro.data.pin.organizerId).toBe(`org-user-${orgA.user.bladerId}`);

    // Verify Globe & Join Preview & CSV export work immediately on 0-player tournament
    const globe = await apiJson<{ events: Array<{ tournamentId?: string }>; organizers: Array<{ organizerId: string }> }>(
      baseUrl,
      'GET',
      '/api/globe/tournaments',
    );
    expect(globe.status).toBe(200);
    expect(globe.data.organizers.some((o) => o.organizerId === `org-user-${orgA.user.bladerId}`)).toBe(true);
    expect(globe.data.events.some((e) => e.tournamentId === testflightRepro.data.id)).toBe(true);

    const preview = await apiJson<JoinPreviewResponse>(
      baseUrl,
      'GET',
      `/api/join/${testflightRepro.data.joinCode}`,
    );
    expect(preview.status).toBe(200);
    expect(preview.data.organizerName).toBe('Alpha Organizer');
    expect(preview.data.registeredCount).toBe(0);

    const csvEmpty = await apiJson<string>(
      baseUrl,
      'GET',
      `/api/tournaments/${testflightRepro.data.id}/export.csv`,
    );
    expect(csvEmpty.status).toBe(200);
    expect(csvEmpty.text).toContain('Beyblade X Arena Tournament Export');

    // Pairwise Matrix: creationMode x entryStage x topCutFormat x boundary playerCount (3,4,5,8,16,35,64)
    const pairwiseCases: Array<{
      label: string;
      body: Record<string, unknown>;
      expectStatus: string;
      expectPlayers: number;
      expectTopCutBracket?: boolean;
      expectRrRounds?: number;
    }> = [
      {
        label: 'WIZARD x SWISS x SINGLE_ELIM x N=3',
        body: {
          name: 'Pairwise Swiss 3P',
          creationMode: 'WIZARD',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'SWISS_TO_TOPCUT',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 3,
          swissRounds: 2,
          stadiumCount: 1,
        },
        expectStatus: 'SWISS',
        expectPlayers: 3,
      },
      {
        label: 'WIZARD x SWISS x SPLIT_START_DE 4U+4L x N=16',
        body: {
          name: 'Pairwise Swiss 16P 4U4L',
          creationMode: 'WIZARD',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'SWISS_TO_TOPCUT',
          topCutFormat: 'SPLIT_START_DE',
          topCutUpperCount: 4,
          topCutLowerCount: 4,
          playerCount: 16,
          swissRounds: 4,
          stadiumCount: 4,
        },
        expectStatus: 'SWISS',
        expectPlayers: 16,
      },
      {
        label: 'WIZARD x SWISS x SPLIT_START_DE 8U+8L x N=35',
        body: {
          name: 'Pairwise Swiss 35P 8U8L',
          creationMode: 'WIZARD',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'SWISS_TO_TOPCUT',
          topCutFormat: 'SPLIT_START_DE',
          topCutUpperCount: 8,
          topCutLowerCount: 8,
          playerCount: 35,
          swissRounds: 5,
          stadiumCount: 6,
        },
        expectStatus: 'SWISS',
        expectPlayers: 35,
      },
      {
        label: 'CUSTOM x SWISS x SPLIT_START_DE 8U+8L x N=64',
        body: {
          name: 'Pairwise Swiss 64P 8U8L',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'SWISS_TO_TOPCUT',
          topCutFormat: 'SPLIT_START_DE',
          topCutUpperCount: 8,
          topCutLowerCount: 8,
          playerCount: 64,
          swissRounds: 6,
          stadiumCount: 8,
        },
        expectStatus: 'SWISS',
        expectPlayers: 64,
      },
      {
        label: 'CUSTOM x SWISS x AFL_FINAL_EIGHT x N=8',
        body: {
          name: 'Pairwise Swiss 8P AFL8',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'SWISS_TO_TOPCUT',
          topCutFormat: 'AFL_FINAL_EIGHT',
          playerCount: 8,
          swissRounds: 3,
          stadiumCount: 4,
        },
        expectStatus: 'SWISS',
        expectPlayers: 8,
      },
      {
        label: 'CUSTOM x TIMED_RANKED x DOUBLE_ELIM x N=8',
        body: {
          name: 'Pairwise TimedRanked 8P DE',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'TIMED_RANKED_TO_TOPCUT',
          topCutFormat: 'DOUBLE_ELIM',
          topCutUpperCount: 4,
          playerCount: 8,
          stadiumCount: 2,
        },
        expectStatus: 'SWISS',
        expectPlayers: 8,
      },
      {
        label: 'CUSTOM x ROUND_ROBIN pure 0U+0L x N=4 (REGISTRATION_OPEN UI payload)',
        body: {
          name: 'Pairwise Pure RR 4P RegOpen',
          creationMode: 'CUSTOM',
          startMode: 'REGISTRATION_OPEN',
          entryStage: 'ROUND_ROBIN',
          swissRounds: 0,
          topCutFormat: 'SINGLE_ELIM',
          topCutUpperCount: 0,
          topCutLowerCount: 0,
          playerCount: 4,
          seatCap: 4,
          stadiumCount: 2,
        },
        expectStatus: 'REGISTRATION_OPEN',
        expectPlayers: 0,
      },
      {
        label: 'CUSTOM x ROUND_ROBIN pure 0U+0L x N=5 (IMMEDIATE_DEMO)',
        body: {
          name: 'Pairwise Pure RR 5P',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'ROUND_ROBIN',
          swissRounds: 0,
          topCutFormat: 'SINGLE_ELIM',
          topCutUpperCount: 0,
          topCutLowerCount: 0,
          playerCount: 5,
          seatCap: 5,
          stadiumCount: 2,
        },
        expectStatus: 'SWISS',
        expectPlayers: 5,
        expectRrRounds: 5,
      },
      {
        label: 'WIZARD x ROUND_ROBIN x N=3',
        body: {
          name: 'Pairwise RR 3P',
          creationMode: 'WIZARD',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'ROUND_ROBIN',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 3,
          stadiumCount: 1,
        },
        expectStatus: 'SWISS',
        expectPlayers: 3,
        expectRrRounds: 3,
      },
      {
        label: 'CUSTOM x ROUND_ROBIN x N=5',
        body: {
          name: 'Pairwise RR 5P',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'ROUND_ROBIN',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 5,
          stadiumCount: 2,
        },
        expectStatus: 'SWISS',
        expectPlayers: 5,
        expectRrRounds: 5,
      },
      {
        label: 'WIZARD x ROUND_ROBIN x N=16',
        body: {
          name: 'Pairwise RR 16P',
          creationMode: 'WIZARD',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'ROUND_ROBIN',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 16,
          stadiumCount: 4,
        },
        expectStatus: 'SWISS',
        expectPlayers: 16,
        expectRrRounds: 15,
      },
      {
        label: 'CUSTOM x DIRECT_ELIM x SINGLE_ELIM x N=3',
        body: {
          name: 'Pairwise Direct SE 3P',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 3,
          stadiumCount: 2,
        },
        expectStatus: 'TOPCUT',
        expectPlayers: 3,
        expectTopCutBracket: true,
      },
      {
        label: 'WIZARD x DIRECT_ELIM x SINGLE_ELIM x N=5',
        body: {
          name: 'Pairwise Direct SE 5P',
          creationMode: 'WIZARD',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 5,
          stadiumCount: 2,
        },
        expectStatus: 'TOPCUT',
        expectPlayers: 5,
        expectTopCutBracket: true,
      },
      {
        label: 'CUSTOM x DIRECT_ELIM x SINGLE_ELIM x N=35',
        body: {
          name: 'Pairwise Direct SE 35P',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 35,
          stadiumCount: 6,
        },
        expectStatus: 'TOPCUT',
        expectPlayers: 35,
        expectTopCutBracket: true,
      },
      {
        label: 'CUSTOM x DIRECT_ELIM x SINGLE_ELIM x N=64',
        body: {
          name: 'Pairwise Direct SE 64P',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'SINGLE_ELIM',
          playerCount: 64,
          stadiumCount: 8,
        },
        expectStatus: 'TOPCUT',
        expectPlayers: 64,
        expectTopCutBracket: true,
      },
      {
        label: 'WIZARD x DIRECT_ELIM x SPLIT_START_DE 4U+4L x N=8',
        body: {
          name: 'Pairwise Direct 4U4L 8P',
          creationMode: 'WIZARD',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'SPLIT_START_DE',
          topCutUpperCount: 4,
          topCutLowerCount: 4,
          playerCount: 8,
          stadiumCount: 4,
        },
        expectStatus: 'TOPCUT',
        expectPlayers: 8,
        expectTopCutBracket: true,
      },
      {
        label: 'CUSTOM x DIRECT_ELIM x AFL_FINAL_EIGHT x N=8',
        body: {
          name: 'Pairwise Direct AFL8 8P',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'AFL_FINAL_EIGHT',
          playerCount: 8,
          stadiumCount: 4,
        },
        expectStatus: 'TOPCUT',
        expectPlayers: 8,
        expectTopCutBracket: true,
      },
      {
        label: 'CUSTOM x DIRECT_ELIM x DOUBLE_ELIM x N=4',
        body: {
          name: 'Pairwise Direct DE 4P',
          creationMode: 'CUSTOM',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'DOUBLE_ELIM',
          playerCount: 4,
          stadiumCount: 2,
        },
        expectStatus: 'TOPCUT',
        expectPlayers: 4,
        expectTopCutBracket: true,
      },
    ];

    for (const tc of pairwiseCases) {
      const res = await apiJson<TournamentDetailResponse>(baseUrl, 'POST', '/api/tournaments', {
        token: orgA.token,
        body: tc.body,
      });
      expect(res.status, `${tc.label} failed: ${res.text}`).toBe(201);
      expect(res.data.tournament.status, tc.label).toBe(tc.expectStatus);
      expect(res.data.players, tc.label).toHaveLength(tc.expectPlayers);
      if (tc.expectTopCutBracket) {
        expect(res.data.topCutBracket, `${tc.label} should build topCutBracket`).not.toBeNull();
        expect(res.data.topCutBracket!.totalEntrants, tc.label).toBe(tc.expectPlayers);
        expect(Object.keys(res.data.matchStates).length, tc.label).toBeGreaterThan(0);
      }
      if (tc.expectRrRounds !== undefined) {
        expect(res.data.roundRobinRounds, tc.label).toHaveLength(tc.expectRrRounds);
      }
    }

    // Invalid boundary player counts & illegal configs MUST return 400 (never 500)
    const invalidBodies: Array<{ label: string; body: Record<string, unknown> }> = [
      { label: 'playerCount=0', body: { name: 'Bad 0', playerCount: 0 } },
      { label: 'playerCount=1', body: { name: 'Bad 1', playerCount: 1 } },
      { label: 'playerCount=2', body: { name: 'Bad 2', playerCount: 2 } },
      { label: 'playerCount=999', body: { name: 'Bad 999', playerCount: 999 } },
      { label: 'seatCap=0', body: { name: 'Bad Cap 0', seatCap: 0 } },
      { label: 'seatCap=1', body: { name: 'Bad Cap 1', seatCap: 1 } },
      { label: 'seatCap=999', body: { name: 'Bad Cap 999', seatCap: 999 } },
      {
        label: 'RoundRobin N=17',
        body: { name: 'Bad RR 17', entryStage: 'ROUND_ROBIN', playerCount: 17, startMode: 'IMMEDIATE_DEMO' },
      },
      {
        label: 'RoundRobin seatCap=20',
        body: { name: 'Bad RR Cap 20', entryStage: 'ROUND_ROBIN', seatCap: 20, startMode: 'REGISTRATION_OPEN' },
      },
      {
        label: 'DirectElim AFL_FINAL_EIGHT N=5',
        body: {
          name: 'Bad Direct AFL5',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'AFL_FINAL_EIGHT',
          playerCount: 5,
          startMode: 'IMMEDIATE_DEMO',
        },
      },
      {
        label: 'DirectElim DOUBLE_ELIM N=35',
        body: {
          name: 'Bad Direct DE35',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'DOUBLE_ELIM',
          playerCount: 35,
          startMode: 'IMMEDIATE_DEMO',
        },
      },
      {
        label: 'DirectElim SPLIT_START_DE N=5',
        body: {
          name: 'Bad Direct Split5',
          entryStage: 'DIRECT_ELIM',
          topCutFormat: 'SPLIT_START_DE',
          playerCount: 5,
          startMode: 'IMMEDIATE_DEMO',
        },
      },
    ];
    for (const inv of invalidBodies) {
      const res = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/tournaments', {
        token: orgA.token,
        body: inv.body,
      });
      expect(res.status, `${inv.label} must return 400, got ${res.status}: ${res.text}`).toBe(400);
    }

    // Walk-in IMMEDIATE_DEMO with emoji / XSS / blank / invisible / duplicate names
    const walkIn = await apiJson<TournamentDetailResponse>(baseUrl, 'POST', '/api/tournaments', {
      token: orgA.token,
      body: {
        name: 'Walk-in Dirty Names Cup',
        startMode: 'IMMEDIATE_DEMO',
        entryStage: 'SWISS_TO_TOPCUT',
        topCutFormat: 'SINGLE_ELIM',
        topCutUpperCount: 4,
        playerCount: 5,
        swissRounds: 2,
        stadiumCount: 2,
        playerNames: [
          '🔥 爆裂王者',
          '<script>alert(1)</script>',
          '    ',
          '\u200B\u200C\uFEFF',
          '🔥 爆裂王者',
        ],
      },
    });
    expect(walkIn.status, walkIn.text).toBe(201);
    const walkInNames = walkIn.data.players.map((p) => p.name);
    expect(walkInNames[0]).toBe('🔥 爆裂王者');
    expect(walkInNames[1]).toBe('<script>alert(1)</script>');
    expect(walkInNames[2]).toMatch(/^陀螺手 #03$/);
    expect(walkInNames[3]).toMatch(/^陀螺手 #04$/);
    expect(walkInNames[4]).toBe('🔥 爆裂王者 #2');

    // OG SVG properly XML-escapes XSS strings without crashing
    const ogSvg = await apiJson<string>(
      baseUrl,
      'GET',
      `/og/tournaments/${walkIn.data.tournament.id}.svg?lang=en`,
    );
    expect(ogSvg.status).toBe(200);
    expect(ogSvg.text).not.toContain('<script>');
  });

  it('3. real 35-account REGISTRATION_OPEN lifecycle: multi-topology decks, check-in, role RBAC (403), missing-deck drop safety, full Swiss -> Top Cut -> Champion', async () => {
    const { baseUrl } = await spawnZeroStateSqliteApp();

    const orgA = await signupOtpUser(baseUrl, 'org.a35@bxarena.test', {
      handle: 'org_a35',
      displayName: 'Organizer A',
    });
    const orgB = await signupOtpUser(baseUrl, 'org.b35@bxarena.test', {
      handle: 'org_b35',
      displayName: 'Unauthorized Outsider B',
    });
    const tableJudge = await signupOtpUser(baseUrl, 'judge.t1@bxarena.test', {
      handle: 'table_judge_1',
      displayName: 'Table 1 Judge',
    });

    // 1. Verify missing-deck autoFillMissingDecksForDemo=false does not 500-crash
    const noAutoFillEvt = await apiJson<TournamentDetailResponse & { id: string; joinCode: string }>(
      baseUrl,
      'POST',
      '/api/tournaments',
      {
        token: orgA.token,
        body: {
          name: 'Strict Deck Check Cup',
          startMode: 'REGISTRATION_OPEN',
          entryStage: 'SWISS_TO_TOPCUT',
          topCutFormat: 'SINGLE_ELIM',
          topCutUpperCount: 2,
          seatCap: 5,
          swissRounds: 2,
          stadiumCount: 2,
        },
      },
    );
    expect(noAutoFillEvt.status).toBe(201);
    for (let i = 1; i <= 4; i++) {
      const p = await signupOtpUser(baseUrl, `strict.p${i}@bxarena.test`, {
        handle: `strict_p${i}`,
        displayName: `Strict Player ${i}`,
      });
      const reg = await apiJson<{ status: string }>(
        baseUrl,
        'POST',
        `/api/join/${noAutoFillEvt.data.joinCode}/register`,
        {
          token: p.token,
          body: i === 4 ? { reserveSeatWithoutDeck: true } : { slots: DECK_MIXED_TOPOLOGIES },
        },
      );
      expect(reg.status).toBe(201);
    }
    const startedStrict = await apiJson<TournamentDetailResponse>(
      baseUrl,
      'POST',
      `/api/tournaments/${noAutoFillEvt.data.id}/start-swiss`,
      {
        token: orgA.token,
        body: { autoFillMissingDecksForDemo: false },
      },
    );
    expect(startedStrict.status, startedStrict.text).toBe(200);
    // Player 4 without deck was auto-dropped instead of throwing 500; 3 remaining players start cleanly!
    expect(startedStrict.data.players.filter((p) => p.droppedAfterRound !== null)).toHaveLength(1);
    expect(startedStrict.data.swissRounds[0]!.pairings).toHaveLength(2); // 1 real match + 1 BYE

    // 2. Full 35-player multi-account tournament
    const created = await apiJson<TournamentDetailResponse & { id: string; joinCode: string }>(
      baseUrl,
      'POST',
      '/api/tournaments',
      {
        token: orgA.token,
        body: {
          name: 'Production Zero-State 35P Grand Prix',
          city: 'Hong Kong',
          countryCode: 'HK',
          timezone: 'Asia/Hong_Kong',
          lat: 22.3193,
          lng: 114.1694,
          stadiumCount: 6,
          seatCap: 35,
          swissRounds: 5,
          entryStage: 'SWISS_TO_TOPCUT',
          matchFormat: '3ON3_4_7',
          topCutFormat: 'SPLIT_START_DE',
          topCutUpperCount: 4,
          topCutLowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
          startMode: 'REGISTRATION_OPEN',
          creationMode: 'WIZARD',
        },
      },
    );
    expect(created.status).toBe(201);
    const tid = created.data.id;
    const joinCode = created.data.joinCode;

    // Sign up 35 real Bladers and self-register with alternating BX/UX/CX 5-part/integrated 2-part decks
    const bladers: Array<{ token: string; user: AuthUserDto; playerId: string; ticket: string }> = [];
    for (let i = 1; i <= 35; i++) {
      const b = await signupOtpUser(baseUrl, `gp35.blader${i}@bxarena.test`, {
        handle: `gp35_b${String(i).padStart(2, '0')}`,
        displayName: `Blader ${String(i).padStart(2, '0')}`,
      });
      const deckSlots = i % 2 === 1 ? DECK_MIXED_TOPOLOGIES : DECK_UX_AND_INTEGRATED_BIT;
      const reg = await apiJson<{
        status: string;
        playerId: string;
        checkInTicketCode: string;
      }>(baseUrl, 'POST', `/api/join/${joinCode}/register`, {
        token: b.token,
        body: i === 35 ? { reserveSeatWithoutDeck: true } : { slots: deckSlots },
      });
      expect(reg.status).toBe(201);
      expect(reg.data.status).toBe('CONFIRMED');
      bladers.push({
        token: b.token,
        user: b.user,
        playerId: reg.data.playerId,
        ticket: reg.data.checkInTicketCode,
      });
    }

    // Player 35 submits Phase 1 deck after signup; unauthorized Organizer B cannot overwrite it (403)
    const badDeckEdit = await apiJson<{ error: string }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/players/${bladers[34]!.playerId}/deck`,
      {
        token: orgB.token,
        body: { phase: 'PHASE_1', slots: DECK_MIXED_TOPOLOGIES },
      },
    );
    expect(badDeckEdit.status).toBe(403);

    const goodDeckEdit = await apiJson<{ ok: boolean }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/players/${bladers[34]!.playerId}/deck`,
      {
        token: bladers[34]!.token,
        body: { phase: 'PHASE_1', slots: DECK_MIXED_TOPOLOGIES },
      },
    );
    expect(goodDeckEdit.status).toBe(200);

    // Unauthorized Organizer B blocked on Organizer ops (403)
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${tid}/checkin`, {
          token: orgB.token,
          body: { action: 'OPEN_CHECK_IN' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${tid}/start-swiss`, {
          token: orgB.token,
          body: {},
        })
      ).status,
    ).toBe(403);

    // Organizer A opens check-in & checks in all 35 players
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${tid}/checkin`, {
          token: orgA.token,
          body: { action: 'OPEN_CHECK_IN' },
        })
      ).status,
    ).toBe(200);
    for (const b of bladers) {
      const chk = await apiJson<{ ok: boolean }>(
        baseUrl,
        'POST',
        `/api/tournaments/${tid}/checkin`,
        {
          token: orgA.token,
          body: { checkInTicketCode: b.ticket },
        },
      );
      expect(chk.status).toBe(200);
    }

    // Invite & bind Table 1 Judge
    const inviteRes = await apiJson<{ inviteCode: string; judge: { judgeId: string } }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/judges/invite`,
      {
        token: orgA.token,
        body: { displayName: 'Table 1 Judge', assignedTables: [1] },
      },
    );
    expect(inviteRes.status).toBe(201);
    const joinJudgeRes = await apiJson<{ ok: boolean }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/judges/join`,
      {
        token: tableJudge.token,
        body: { inviteCode: inviteRes.data.inviteCode },
      },
    );
    expect(joinJudgeRes.status).toBe(200);

    // Start 35-player Swiss
    let detail = (
      await apiJson<TournamentDetailResponse>(
        baseUrl,
        'POST',
        `/api/tournaments/${tid}/start-swiss`,
        {
          token: orgA.token,
          body: { requireCheckedIn: true, autoFillMissingDecksForDemo: false },
        },
      )
    ).data;
    expect(detail.tournament.status).toBe('SWISS');
    expect(detail.players).toHaveLength(35);

    // Table 1 Judge blocked from scoring Table 2 (403 JUDGE_TABLE_FORBIDDEN), allowed on Table 1
    const r1Pairings = detail.swissRounds[0]!.pairings.filter((p) => !p.isBye && p.p2Id);
    const table2Match = r1Pairings.find((p) => p.tableNumber === 2)!;
    const forbiddenTable2 = await apiJson<{ error: string }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        token: tableJudge.token,
        body: {
          matchId: table2Match.matchId,
          winnerId: table2Match.p1Id,
          p1Score: 4,
          p2Score: 1,
        },
      },
    );
    expect(forbiddenTable2.status).toBe(403);
    expect(forbiddenTable2.data.error).toBe('JUDGE_TABLE_FORBIDDEN');

    // Unauthorized outsider B blocked from scoring (403)
    const outsiderScore = await apiJson<{ error: string }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        token: orgB.token,
        body: {
          matchId: r1Pairings[0]!.matchId,
          winnerId: r1Pairings[0]!.p1Id,
          p1Score: 4,
          p2Score: 0,
        },
      },
    );
    expect(outsiderScore.status).toBe(403);

    // Complete all 5 Swiss rounds (using Table Judge for Table 1, Organizer A for others)
    for (let round = 1; round <= 5; round++) {
      const roundRec = detail.swissRounds.find((r) => r.round === round)!;
      for (const pairing of roundRec.pairings) {
        if (pairing.isBye || !pairing.p2Id) continue;
        const actorToken = pairing.tableNumber === 1 ? tableJudge.token : orgA.token;
        const rec = await apiJson<{ ok: boolean }>(
          baseUrl,
          'POST',
          `/api/tournaments/${tid}/swiss/record`,
          {
            token: actorToken,
            body: {
              matchId: pairing.matchId,
              winnerId: pairing.p1Id,
              p1Score: 4,
              p2Score: 1,
            },
          },
        );
        expect(rec.status, `Swiss R${round} T${pairing.tableNumber}: ${rec.text}`).toBe(200);
      }
      detail = (
        await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${tid}`, {
          token: orgA.token,
        })
      ).data;
    }
    expect(detail.swissRounds).toHaveLength(5);

    // Advance to Top Cut (4U+4L) -> 1 qualifier submits Phase-2 counter deck -> lock decks
    const advRes = await apiJson<{ qualifiers: string[] }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/phase/advance-to-topcut`,
      { token: orgA.token, body: { unlockMinutes: 15 } },
    );
    expect(advRes.status).toBe(200);
    expect(advRes.data.qualifiers).toHaveLength(8);

    const top1Blader = bladers.find((b) => b.playerId === advRes.data.qualifiers[0])!;
    const p2Deck = await apiJson<{ ok: boolean }>(
      baseUrl,
      'POST',
      `/api/tournaments/${tid}/players/${top1Blader.playerId}/deck`,
      {
        token: top1Blader.token,
        body: { phase: 'PHASE_2', slots: DECK_PHASE2_COUNTER },
      },
    );
    expect(p2Deck.status).toBe(200);

    const lockRes = await apiJson<{
      ok: boolean;
      resubmittedPlayerIds: string[];
      autoClonedPlayerIds: string[];
    }>(baseUrl, 'POST', `/api/tournaments/${tid}/phase/lock-topcut-decks`, {
      token: orgA.token,
      body: {},
    });
    expect(lockRes.status).toBe(200);
    expect(lockRes.data.resubmittedPlayerIds).toEqual([top1Blader.playerId]);
    expect(lockRes.data.autoClonedPlayerIds).toHaveLength(7);

    // Play Top Cut to Champion (3ON3_4_7 -> target 7 in Top Cut)
    let safety = 0;
    while (safety < 30) {
      safety += 1;
      detail = (
        await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${tid}`, {
          token: orgA.token,
        })
      ).data;
      if (detail.tournament.status === 'COMPLETED') break;
      const bracket = detail.topCutBracket!;
      const ready = bracket.matchOrder
        .map((id) => bracket.matches[id]!)
        .filter((m) => m.status === 'READY' && m.p1Id && m.p2Id);
      expect(ready.length).toBeGreaterThan(0);
      for (const m of ready) {
        const editScore = await apiJson<{ ok: boolean }>(
          baseUrl,
          'PATCH',
          `/api/tournaments/${tid}/matches/${m.matchId}/score`,
          {
            token: orgA.token,
            body: {
              winnerId: m.p1Id!,
              p1Score: 7,
              p2Score: 3,
              reason: 'Official Top Cut score entry',
            },
          },
        );
        expect(editScore.status, `TopCut ${m.matchId}: ${editScore.text}`).toBe(200);
      }
    }

    expect(detail.tournament.status).toBe('COMPLETED');
    expect(detail.tournament.championId).toBeTruthy();
    expect(detail.unifiedFinalRankings).toHaveLength(35);
    expect(detail.metagame.all.totalMatches).toBeGreaterThan(0);
    expect(detail.glickoLeaderboard).toHaveLength(35);
  }, 20_000);

  it('4. compensating transactions & metamorphic oracle: undo/edit/rollback matches clean run + bracket swap + drop/forfeit in Swiss & TopCut', async () => {
    const { baseUrl } = await spawnZeroStateSqliteApp();
    const orgA = await signupOtpUser(baseUrl, 'meta.org@bxarena.test', {
      handle: 'meta_org',
      displayName: 'Metamorphic TO',
    });

    const fixedNames = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
    const baseConfig = {
      startMode: 'IMMEDIATE_DEMO',
      entryStage: 'SWISS_TO_TOPCUT',
      matchFormat: '3ON3_4_4',
      topCutFormat: 'SINGLE_ELIM',
      topCutUpperCount: 4,
      playerCount: 8,
      swissRounds: 3,
      stadiumCount: 4,
      playerNames: fixedNames,
    };

    const cleanCreated = await apiJson<TournamentDetailResponse>(baseUrl, 'POST', '/api/tournaments', {
      token: orgA.token,
      body: { ...baseConfig, name: 'Oracle Clean Run' },
    });
    const compCreated = await apiJson<TournamentDetailResponse>(baseUrl, 'POST', '/api/tournaments', {
      token: orgA.token,
      body: { ...baseConfig, name: 'Oracle Compensated Run' },
    });
    expect(cleanCreated.status).toBe(201);
    expect(compCreated.status).toBe(201);

    const cleanId = cleanCreated.data.tournament.id;
    const compId = compCreated.data.tournament.id;

    // Deterministic winner policy based on player seat suffix ("p01".."p08"): lower seat number always wins 4:1
    const seatOf = (pid: string): number => Number(pid.slice(-2));

    // A) Clean single-pass run across 3 Swiss rounds
    let cleanDetail = cleanCreated.data;
    for (let round = 1; round <= 3; round++) {
      const rRec = cleanDetail.swissRounds.find((r) => r.round === round)!;
      for (const p of rRec.pairings) {
        const winnerId = seatOf(p.p1Id) < seatOf(p.p2Id!) ? p.p1Id : p.p2Id!;
        const p1Score = winnerId === p.p1Id ? 4 : 1;
        const p2Score = winnerId === p.p2Id ? 4 : 1;
        const res = await apiJson(baseUrl, 'POST', `/api/tournaments/${cleanId}/swiss/record`, {
          token: orgA.token,
          body: { matchId: p.matchId, winnerId, p1Score, p2Score },
        });
        expect(res.status).toBe(200);
      }
      cleanDetail = (
        await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${cleanId}`, {
          token: orgA.token,
        })
      ).data;
    }
    const cleanAdv = await apiJson<{ qualifiers: string[] }>(
      baseUrl,
      'POST',
      `/api/tournaments/${cleanId}/phase/advance-to-topcut`,
      { token: orgA.token, body: {} },
    );
    expect(cleanAdv.status).toBe(200);

    // B) Compensated run: wrong score -> undo -> wrong score -> advance R2 -> score R2 -> rollback R2->R1 -> edit R1 -> re-advance R2 -> finish R2 & R3
    let compDetail = compCreated.data;
    const compR1 = compDetail.swissRounds[0]!.pairings;
    const t1 = compR1[0]!;
    const t1WrongWinner = seatOf(t1.p1Id) < seatOf(t1.p2Id!) ? t1.p2Id! : t1.p1Id;
    const t1RightWinner = seatOf(t1.p1Id) < seatOf(t1.p2Id!) ? t1.p1Id : t1.p2Id!;

    // Record wrong score on T1 (autoAdvance: false), then UNDO it!
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${compId}/swiss/record`, {
          token: orgA.token,
          body: {
            matchId: t1.matchId,
            winnerId: t1WrongWinner,
            p1Score: t1WrongWinner === t1.p1Id ? 4 : 1,
            p2Score: t1WrongWinner === t1.p2Id ? 4 : 1,
            autoAdvance: false,
          },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${compId}/swiss/undo`, {
          token: orgA.token,
          body: { matchId: t1.matchId },
        })
      ).status,
    ).toBe(200);

    // Record wrong score on T1 again and complete R1 -> auto-pairs R2 with corrupted pairings
    for (let i = 0; i < compR1.length; i++) {
      const p = compR1[i]!;
      const winnerId = i === 0 ? t1WrongWinner : seatOf(p.p1Id) < seatOf(p.p2Id!) ? p.p1Id : p.p2Id!;
      expect(
        (
          await apiJson(baseUrl, 'POST', `/api/tournaments/${compId}/swiss/record`, {
            token: orgA.token,
            body: {
              matchId: p.matchId,
              winnerId,
              p1Score: winnerId === p.p1Id ? 4 : 1,
              p2Score: winnerId === p.p2Id ? 4 : 1,
            },
          })
        ).status,
      ).toBe(200);
    }

    compDetail = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${compId}`, {
        token: orgA.token,
      })
    ).data;
    expect(compDetail.tournament.currentSwissRound).toBe(2);

    // Record 1 match in R2, then attempt rollback without confirm (409) -> then confirm=true (200)
    const r2m1 = compDetail.swissRounds[1]!.pairings[0]!;
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${compId}/swiss/record`, {
          token: orgA.token,
          body: {
            matchId: r2m1.matchId,
            winnerId: r2m1.p1Id,
            p1Score: 4,
            p2Score: 0,
            autoAdvance: false,
          },
        })
      ).status,
    ).toBe(200);

    const rollbackNoConfirm = await apiJson<{ error: string }>(
      baseUrl,
      'POST',
      `/api/tournaments/${compId}/swiss/rollback-round`,
      { token: orgA.token, body: {} },
    );
    expect(rollbackNoConfirm.status).toBe(409);
    expect(rollbackNoConfirm.data.error).toBe('CONFIRM_ROLLBACK_REQUIRED');

    const rollbackOk = await apiJson<{ currentSwissRound: number }>(
      baseUrl,
      'POST',
      `/api/tournaments/${compId}/swiss/rollback-round`,
      { token: orgA.token, body: { confirm: true, reason: 'Fix R1 Table 1 winner' } },
    );
    expect(rollbackOk.status).toBe(200);
    expect(rollbackOk.data.currentSwissRound).toBe(1);

    // Edit R1 Table 1 to the TRUE score & re-advance to R2!
    const editT1 = await apiJson(
      baseUrl,
      'PATCH',
      `/api/tournaments/${compId}/matches/${t1.matchId}/score`,
      {
        token: orgA.token,
        body: {
          winnerId: t1RightWinner,
          p1Score: t1RightWinner === t1.p1Id ? 4 : 1,
          p2Score: t1RightWinner === t1.p2Id ? 4 : 1,
          reason: 'Correct R1 Table 1 result',
        },
      },
    );
    expect(editT1.status).toBe(200);

    const advR2 = await apiJson<{ currentSwissRound: number }>(
      baseUrl,
      'POST',
      `/api/tournaments/${compId}/swiss/advance`,
      { token: orgA.token, body: {} },
    );
    expect(advR2.status).toBe(200);
    expect(advR2.data.currentSwissRound).toBe(2);

    // Finish R2 and R3 using the exact same policy
    for (let round = 2; round <= 3; round++) {
      compDetail = (
        await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${compId}`, {
          token: orgA.token,
        })
      ).data;
      const rRec = compDetail.swissRounds.find((r) => r.round === round)!;
      for (const p of rRec.pairings) {
        const winnerId = seatOf(p.p1Id) < seatOf(p.p2Id!) ? p.p1Id : p.p2Id!;
        expect(
          (
            await apiJson(baseUrl, 'POST', `/api/tournaments/${compId}/swiss/record`, {
              token: orgA.token,
              body: {
                matchId: p.matchId,
                winnerId,
                p1Score: winnerId === p.p1Id ? 4 : 1,
                p2Score: winnerId === p.p2Id ? 4 : 1,
              },
            })
          ).status,
        ).toBe(200);
      }
    }

    const compAdv = await apiJson<{ qualifiers: string[] }>(
      baseUrl,
      'POST',
      `/api/tournaments/${compId}/phase/advance-to-topcut`,
      { token: orgA.token, body: {} },
    );
    expect(compAdv.status).toBe(200);

    compDetail = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${compId}`, {
        token: orgA.token,
      })
    ).data;
    cleanDetail = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${cleanId}`, {
        token: orgA.token,
      })
    ).data;

    // METAMORPHIC EQUIVALENCE ORACLE: compensated standings & Top-Cut seeds MUST match clean single-pass run identically!
    const projectStandings = (d: TournamentDetailResponse) =>
      d.swissStandings.map((s) => ({
        name: s.playerName,
        rank: s.rank,
        wins: s.wins,
        losses: s.losses,
        matchPoints: s.matchPoints,
        omwPct: Number(s.omwPct.toFixed(6)),
        buchholzCut1: s.buchholzCut1,
        netPointDiff: s.netPointDiff,
      }));
    expect(projectStandings(compDetail)).toEqual(projectStandings(cleanDetail));
    expect(compAdv.data.qualifiers.map(seatOf)).toEqual(cleanAdv.data.qualifiers.map(seatOf));

    // Lock Top Cut decks -> Bracket slot swap -> TopCut cascade-reset edit -> TopCut forfeit & double forfeit -> Rollback TopCut->Swiss!
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${compId}/phase/lock-topcut-decks`, {
          token: orgA.token,
          body: {},
        })
      ).status,
    ).toBe(200);

    const beforeSwap = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${compId}`, {
        token: orgA.token,
      })
    ).data;
    const origSemi1P2 = beforeSwap.topCutBracket!.matches['SE-R1-1']!.p2Id;
    const origSemi2P2 = beforeSwap.topCutBracket!.matches['SE-R1-2']!.p2Id;

    const swapRes = await apiJson<TournamentDetailResponse>(
      baseUrl,
      'POST',
      `/api/tournaments/${compId}/bracket/swap-slots`,
      {
        token: orgA.token,
        body: {
          from: { matchId: 'SE-R1-1', side: 'P2' },
          to: { matchId: 'SE-R1-2', side: 'P2' },
          reason: 'Avoid club teammate R1 rematch',
        },
      },
    );
    expect(swapRes.status).toBe(200);
    expect(swapRes.data.topCutBracket!.matches['SE-R1-1']!.p2Id).toBe(origSemi2P2);
    expect(swapRes.data.topCutBracket!.matches['SE-R1-2']!.p2Id).toBe(origSemi1P2);

    // Score SE-R1-1, SE-R1-2, and GF, then flip SE-R1-1 -> assert 409 CASCADE_RESET_REQUIRED then 200 with confirmCascadeReset
    const s1 = swapRes.data.topCutBracket!.matches['SE-R1-1']!;
    const s2 = swapRes.data.topCutBracket!.matches['SE-R1-2']!;
    expect(
      (
        await apiJson(baseUrl, 'PATCH', `/api/tournaments/${compId}/matches/SE-R1-1/score`, {
          token: orgA.token,
          body: { winnerId: s1.p1Id!, p1Score: 4, p2Score: 1 },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await apiJson(baseUrl, 'PATCH', `/api/tournaments/${compId}/matches/SE-R1-2/score`, {
          token: orgA.token,
          body: { winnerId: s2.p1Id!, p1Score: 4, p2Score: 2 },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await apiJson(baseUrl, 'PATCH', `/api/tournaments/${compId}/matches/GF/score`, {
          token: orgA.token,
          body: { winnerId: s1.p1Id!, p1Score: 4, p2Score: 0 },
        })
      ).status,
    ).toBe(200);

    const cascadeBlocked = await apiJson<{ error: string }>(
      baseUrl,
      'PATCH',
      `/api/tournaments/${compId}/matches/SE-R1-1/score`,
      {
        token: orgA.token,
        body: { winnerId: s1.p2Id!, p1Score: 1, p2Score: 4, reason: 'Flip Semi 1 winner' },
      },
    );
    expect(cascadeBlocked.status).toBe(409);
    expect(cascadeBlocked.data.error).toBe('CASCADE_RESET_REQUIRED');

    const cascadeOk = await apiJson<{ ok: boolean; cascadedResetMatchIds: string[] }>(
      baseUrl,
      'PATCH',
      `/api/tournaments/${compId}/matches/SE-R1-1/score`,
      {
        token: orgA.token,
        body: {
          winnerId: s1.p2Id!,
          p1Score: 1,
          p2Score: 4,
          confirmCascadeReset: true,
          reason: 'Confirmed flip Semi 1 winner',
        },
      },
    );
    expect(cascadeOk.status).toBe(200);
    expect(cascadeOk.data.cascadedResetMatchIds).toContain('GF');

    // Forfeit GF after cascade reset (P2 absent -> P1 wins walkover)
    const tcForfeit = await apiJson<TournamentDetailResponse>(
      baseUrl,
      'POST',
      `/api/tournaments/${compId}/matches/GF/forfeit`,
      {
        token: orgA.token,
        body: { absentSide: 'P2', dropAbsentPlayer: true, reason: 'No-show in Grand Final' },
      },
    );
    expect(tcForfeit.status).toBe(200);
    expect(tcForfeit.data.topCutBracket!.matches['GF']!.winnerId).toBe(s1.p2Id);

    // Rollback Top Cut -> Swiss requires confirm=true when matches completed
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${compId}/topcut/rollback-to-swiss`, {
          token: orgA.token,
          body: {},
        })
      ).status,
    ).toBe(409);

    const tcRollback = await apiJson<TournamentDetailResponse>(
      baseUrl,
      'POST',
      `/api/tournaments/${compId}/topcut/rollback-to-swiss`,
      { token: orgA.token, body: { confirm: true, reason: 'Re-seed after late correction' } },
    );
    expect(tcRollback.status).toBe(200);
    expect(tcRollback.data.tournament.status).toBe('SWISS');
    expect(tcRollback.data.topCutBracket).toBeNull();

    // End-to-end Pure Round Robin (4P, 0U+0L): record -> undo -> advanceToTopCut blocked cleanly (409) -> finish -> auto-COMPLETED
    const rrEvt = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'POST', '/api/tournaments', {
        token: orgA.token,
        body: {
          name: 'Zero-State 4P Round Robin',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'ROUND_ROBIN',
          matchFormat: '3ON3_4_4',
          swissRounds: 0,
          topCutFormat: 'SINGLE_ELIM',
          topCutUpperCount: 0,
          topCutLowerCount: 0,
          playerCount: 4,
          stadiumCount: 2,
        },
      })
    ).data;
    const noTopCutRes = await apiJson<{ error: string }>(
      baseUrl,
      'POST',
      `/api/tournaments/${rrEvt.tournament.id}/phase/advance-to-topcut`,
      { token: orgA.token, body: {} },
    );
    expect(noTopCutRes.status).toBe(409);
    expect(noTopCutRes.data.error).toBe('NO_TOPCUT_CONFIGURED');
    const allRrPairings = rrEvt.roundRobinRounds.flatMap((r) => r.pairings);
    expect(allRrPairings).toHaveLength(6);
    const rrFirst = allRrPairings[0]!;
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${rrEvt.tournament.id}/round-robin/record`, {
          token: orgA.token,
          body: { matchId: rrFirst.matchId, winnerId: rrFirst.p1Id, p1Score: 4, p2Score: 1 },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${rrEvt.tournament.id}/round-robin/undo`, {
          token: orgA.token,
          body: { matchId: rrFirst.matchId },
        })
      ).status,
    ).toBe(200);
    for (const p of allRrPairings) {
      expect(
        (
          await apiJson(baseUrl, 'POST', `/api/tournaments/${rrEvt.tournament.id}/round-robin/record`, {
            token: orgA.token,
            body: { matchId: p.matchId, winnerId: p.p1Id, p1Score: 4, p2Score: 1 },
          })
        ).status,
      ).toBe(200);
    }
    const rrDone = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'GET', `/api/tournaments/${rrEvt.tournament.id}`, {
        token: orgA.token,
      })
    ).data;
    expect(rrDone.tournament.status).toBe('COMPLETED');
    expect(rrDone.tournament.championId).toBeTruthy();

    // End-to-end Timed Ranked: matchmake -> record -> advanceToTopCut -> lockTopCutDecks
    const trEvt = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'POST', '/api/tournaments', {
        token: orgA.token,
        body: {
          name: 'Zero-State 6P Timed Ranked',
          startMode: 'IMMEDIATE_DEMO',
          entryStage: 'TIMED_RANKED_TO_TOPCUT',
          matchFormat: '3ON3_4_4',
          topCutFormat: 'SINGLE_ELIM',
          topCutUpperCount: 4,
          playerCount: 6,
          stadiumCount: 3,
        },
      })
    ).data;
    const mm = await apiJson<{ assignments: Array<{ matchId: string; p1Id: string; p2Id: string }> }>(
      baseUrl,
      'POST',
      `/api/tournaments/${trEvt.tournament.id}/ranked/matchmake`,
      { token: orgA.token, body: {} },
    );
    expect(mm.status).toBe(200);
    expect(mm.data.assignments.length).toBeGreaterThanOrEqual(2);
    for (const a of mm.data.assignments) {
      expect(
        (
          await apiJson(baseUrl, 'POST', `/api/tournaments/${trEvt.tournament.id}/ranked/record`, {
            token: orgA.token,
            body: { matchId: a.matchId, winnerId: a.p1Id, p1Score: 4, p2Score: 2 },
          })
        ).status,
      ).toBe(200);
    }
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/tournaments/${trEvt.tournament.id}/phase/advance-to-topcut`, {
          token: orgA.token,
          body: {},
        })
      ).status,
    ).toBe(200);

    // REGISTRATION_OPEN Direct Elim with SPLIT_START_DE (4U+4L) & 8 real registered players -> starts cleanly without 500!
    const deSplitEvt = (
      await apiJson<TournamentDetailResponse & { id: string; joinCode: string }>(
        baseUrl,
        'POST',
        '/api/tournaments',
        {
          token: orgA.token,
          body: {
            name: 'Zero-State Direct Elim 4U+4L RegOpen',
            startMode: 'REGISTRATION_OPEN',
            entryStage: 'DIRECT_ELIM',
            topCutFormat: 'SPLIT_START_DE',
            topCutUpperCount: 4,
            topCutLowerCount: 4,
            seatCap: 8,
            stadiumCount: 4,
          },
        },
      )
    ).data;
    const bulk8 = await apiJson<{ ok: boolean }>(
      baseUrl,
      'POST',
      `/api/tournaments/${deSplitEvt.id}/roster/bulk-paste`,
      {
        token: orgA.token,
        body: {
          rawText: '1. Alpha\n2. Beta\n3. Gamma\n4. Delta\n5. Epsilon\n6. Zeta\n7. Eta\n8. Theta',
          autoCheckIn: true,
        },
      },
    );
    expect(bulk8.status).toBe(200);
    const startDeSplit = await apiJson<TournamentDetailResponse>(
      baseUrl,
      'POST',
      `/api/tournaments/${deSplitEvt.id}/start-swiss`,
      { token: orgA.token, body: {} },
    );
    expect(startDeSplit.status, startDeSplit.text).toBe(200);
    expect(startDeSplit.data.tournament.status).toBe('TOPCUT');
    expect(startDeSplit.data.topCutBracket?.format).toBe('SPLIT_START_DE');
    expect(startDeSplit.data.topCutBracket?.upperCount).toBe(4);
    expect(startDeSplit.data.topCutBracket?.lowerCount).toBe(4);

    // Separate Swiss forfeit + drop + undo-drop check
    const dropEvt = (
      await apiJson<TournamentDetailResponse>(baseUrl, 'POST', '/api/tournaments', {
        token: orgA.token,
        body: { ...baseConfig, name: 'Swiss Forfeit & Drop Cup', playerCount: 6, swissRounds: 2 },
      })
    ).data;
    const swM1 = dropEvt.swissRounds[0]!.pairings[0]!;
    const swForfeit = await apiJson<TournamentDetailResponse>(
      baseUrl,
      'POST',
      `/api/tournaments/${dropEvt.tournament.id}/matches/${swM1.matchId}/forfeit`,
      {
        token: orgA.token,
        body: { absentSide: 'P1', dropAbsentPlayer: true, reason: 'Left venue early' },
      },
    );
    expect(swForfeit.status).toBe(200);
    expect(
      swForfeit.data.players.find((p) => p.playerId === swM1.p1Id)?.droppedAfterRound,
    ).toBe(1);

    // Explicit undo drop restores player cleanly
    const undoDrop = await apiJson<{ ok: boolean; player: { droppedAfterRound: number | null } }>(
      baseUrl,
      'POST',
      `/api/tournaments/${dropEvt.tournament.id}/players/${swM1.p1Id}/drop`,
      { token: orgA.token, body: { undo: true } },
    );
    expect(undoDrop.status).toBe(200);
    expect(undoDrop.data.player.droppedAfterRound).toBeNull();
  });

  it('5. zero-state Clubs, Referees, Discussions, Sparring, SQLite close/reopen persistence & safe post-deletion reads', async () => {
    const first = await spawnZeroStateSqliteApp();
    const { baseUrl, dbPath } = first;

    const founder = await signupOtpUser(baseUrl, 'club.founder@bxarena.test', {
      handle: 'club_founder',
      displayName: 'Club Founder',
    });
    const applicant = await signupOtpUser(baseUrl, 'club.applicant@bxarena.test', {
      handle: 'club_applicant',
      displayName: 'Club Applicant',
    });
    const refereeUser = await signupOtpUser(baseUrl, 'ref.zero@bxarena.test', {
      handle: 'ref_zero',
      displayName: 'Zero-State Referee',
    });
    const reporter = await signupOtpUser(baseUrl, 'reporter.zero@bxarena.test', {
      handle: 'reporter_zero',
      displayName: 'Community Reporter',
    });

    // --- Clubs on empty DB ---
    const badClub = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/clubs', {
      token: founder.token,
      body: {
        name: 'Bad Shortener Club',
        tag: 'BAD',
        region: 'HK',
        city: 'Hong Kong',
        district: 'Mong Kok',
        socialChannels: [{ platform: 'DISCORD', kind: 'URL', value: 'https://bit.ly/phish' }],
      },
    });
    expect(badClub.status).toBe(400);

    const clubRes = await apiJson<{ club: { clubId: string } }>(baseUrl, 'POST', '/api/clubs', {
      token: founder.token,
      body: {
        name: 'Kowloon Zero-State Club',
        tag: 'KZSC',
        region: 'HK',
        city: 'Hong Kong',
        district: 'Mong Kok',
        bio: 'Clean competitive Beyblade X club',
        socialChannels: [
          { platform: 'DISCORD', kind: 'URL', value: 'https://discord.gg/bxarena-kzsc' },
        ],
      },
    });
    expect(clubRes.status).toBe(201);
    const clubId = clubRes.data.club.clubId;

    // Applicant requests to join -> Founder approves
    const joinReq = await apiJson<{ request: { requestId: string } }>(
      baseUrl,
      'POST',
      `/api/clubs/${clubId}/join-requests`,
      { token: applicant.token, body: { message: 'Excited to train 3on3!' } },
    );
    expect(joinReq.status).toBe(201);

    // Non-manager cannot review join request (403)
    expect(
      (
        await apiJson(
          baseUrl,
          'POST',
          `/api/clubs/${clubId}/join-requests/${joinReq.data.request.requestId}/review`,
          { token: reporter.token, body: { action: 'APPROVE' } },
        )
      ).status,
    ).toBe(403);

    const approveReq = await apiJson<{ ok: boolean; membership: { role: string } }>(
      baseUrl,
      'POST',
      `/api/clubs/${clubId}/join-requests/${joinReq.data.request.requestId}/review`,
      { token: founder.token, body: { action: 'APPROVE' } },
    );
    expect(approveReq.status).toBe(200);
    expect(approveReq.data.membership.role).toBe('MEMBER');

    // Founder posts announcement -> Reporter reports & blocks author
    const annRes = await apiJson<{ announcement: { announcementId: string } }>(
      baseUrl,
      'POST',
      `/api/clubs/${clubId}/announcements`,
      {
        token: founder.token,
        body: { title: 'Weekly Practice', body: 'Saturday 3pm at Mong Kok.', pinned: true },
      },
    );
    expect(annRes.status).toBe(201);

    const repAnn = await apiJson<{ ok: boolean; blocked: boolean }>(
      baseUrl,
      'POST',
      `/api/clubs/${clubId}/announcements/${annRes.data.announcement.announcementId}/report`,
      { token: reporter.token, body: { reason: 'SPAM_OR_FAKE_EVENT', blockAuthor: true } },
    );
    expect(repAnn.status).toBe(200);
    expect(repAnn.data.blocked).toBe(true);

    const clubDetailForReporter = await apiJson<ClubDetailResponse>(
      baseUrl,
      'GET',
      `/api/clubs/${clubId}`,
      { token: reporter.token },
    );
    expect(clubDetailForReporter.data.announcements).toHaveLength(0);

    // --- Referees on empty DB ---
    const quizRes = await apiJson<{ questions: Array<Record<string, unknown>> }>(
      baseUrl,
      'GET',
      '/api/referees/quiz',
    );
    expect(quizRes.status).toBe(200);
    expect(quizRes.data.questions.length).toBeGreaterThanOrEqual(5);
    expect(quizRes.data.questions[0]!.correctIndex).toBeUndefined();

    const refApply = await apiJson<{
      ok: boolean;
      quizResult: { passed: boolean; scorePct: number };
      profile: { bladerId: string; certLevel: string };
    }>(baseUrl, 'POST', '/api/referees/apply', {
      token: refereeUser.token,
      body: {
        quizAnswers: [0, 1, 1, 2, 2],
        districts: ['Mong Kok', 'Sham Shui Po'],
        languages: ['zh-HK', 'en'],
        bio: 'Independent tournament judge',
        rateCard: {
          billingUnit: 'PER_EVENT',
          amountHkd: 300,
          travelNote: 'MTR accessible',
          availableForWitness: true,
        },
      },
    });
    expect(refApply.status).toBe(201);
    expect(refApply.data.quizResult.passed).toBe(true);
    expect(refApply.data.profile.certLevel).toBe('L1_TABLE');

    // Create tournament by Founder (different club than Referee -> valid independent witness booking!)
    const evtRes = await apiJson<TournamentDetailResponse & { id: string }>(
      baseUrl,
      'POST',
      '/api/tournaments',
      {
        token: founder.token,
        body: {
          name: 'Witnessed Zero-State Open',
          startMode: 'REGISTRATION_OPEN',
          seatCap: 16,
          clubId,
        },
      },
    );
    expect(evtRes.status).toBe(201);

    // Self-booking COI rejected with 409
    const selfBook = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/referees/bookings', {
      token: refereeUser.token,
      body: {
        refereeBladerId: refereeUser.user.bladerId,
        bookingKind: 'TOURNAMENT_WITNESS',
        tournamentId: evtRes.data.id,
        eventName: 'Self Witness Attempt',
        venue: 'Mong Kok',
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        feeSplitMode: 'HOST_PAID',
      },
    });
    expect(selfBook.status).toBe(409);
    expect(selfBook.data.error).toBe('WITNESS_COI_VIOLATION');

    // Founder books independent Referee -> Referee accepts -> completes settled
    const bookRes = await apiJson<{ booking: { bookingId: string; status: string } }>(
      baseUrl,
      'POST',
      '/api/referees/bookings',
      {
        token: founder.token,
        body: {
          refereeBladerId: refereeUser.user.bladerId,
          bookingKind: 'TOURNAMENT_WITNESS',
          tournamentId: evtRes.data.id,
          eventName: 'Witnessed Zero-State Open',
          venue: 'Mong Kok Arena',
          scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
          feeSplitMode: 'HOST_PAID',
        },
      },
    );
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.data.booking.bookingId;

    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/referees/bookings/${bookingId}/respond`, {
          token: refereeUser.token,
          body: { action: 'ACCEPT', note: 'Confirmed on-site!' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await apiJson(baseUrl, 'POST', `/api/referees/bookings/${bookingId}/respond`, {
          token: founder.token,
          body: { action: 'COMPLETE_SETTLED', note: 'Settled offline in person.' },
        })
      ).status,
    ).toBe(200);

    // Discussions, Sparring Beacon, Leaderboard submission on empty DB
    expect(
      (
        await apiJson(baseUrl, 'POST', '/api/discussions', {
          token: applicant.token,
          body: {
            targetType: 'TOURNAMENT',
            targetId: evtRes.data.id,
            body: 'Looking forward to the zero-state production launch!',
          },
        })
      ).status,
    ).toBe(201);

    expect(
      (
        await apiJson(baseUrl, 'POST', '/api/sparring', {
          token: applicant.token,
          body: {
            title: 'Mong Kok Night Practice',
            venueName: 'Sino Centre 14F',
            district: 'Mong Kok',
            openTables: 2,
            format: '3on3',
          },
        })
      ).status,
    ).toBe(201);

    expect(
      (
        await apiJson(baseUrl, 'POST', '/api/leaderboard/submit', {
          token: applicant.token,
          body: {
            playerName: 'Club Applicant',
            region: 'HK',
            eventName: 'Zero-State G3 Qualifier',
            tier: 'G3',
            placement: 1,
          },
        })
      ).status,
    ).toBe(201);

    // --- SQLite Close & Cold Reopen Persistence Check ---
    await first.built.app.close();
    cleanups.pop(); // prevent double close; ensure tmpDir is deleted AFTER reopened.built.app.close()
    cleanups.unshift(async () => {
      if (first.tmpDir && fs.existsSync(first.tmpDir)) {
        fs.rmSync(first.tmpDir, { recursive: true, force: true });
      }
    });

    const reopened = await spawnZeroStateSqliteApp(dbPath);

    const reloadedHealth = await apiJson<{
      seedMode: string;
      tableCounts: Record<string, number>;
    }>(reopened.baseUrl, 'GET', '/api/health');
    expect(reloadedHealth.status).toBe(200);
    expect(reloadedHealth.data.seedMode).toBe('production');
    expect(reloadedHealth.data.tableCounts.organizers).toBe(1);
    expect(reloadedHealth.data.tableCounts.tournaments).toBe(1);
    expect(reloadedHealth.data.tableCounts.clubs).toBe(1);
    expect(reloadedHealth.data.tableCounts.referee_profiles).toBe(1);
    expect(reloadedHealth.data.tableCounts.witness_bookings).toBe(1);
    expect(reloadedHealth.data.tableCounts.discussions).toBe(1);
    expect(reloadedHealth.data.tableCounts.sparring_beacons).toBe(1);

    // Verify Founder's session & organizer record survived SQLite reload
    const meReloaded = await apiJson<{ authenticated: boolean; user: AuthUserDto }>(
      reopened.baseUrl,
      'GET',
      '/api/auth/me',
      { token: founder.token },
    );
    expect(meReloaded.status).toBe(200);
    expect(meReloaded.data.authenticated).toBe(true);

    const reloadedEvt = await apiJson<TournamentDetailResponse>(
      reopened.baseUrl,
      'GET',
      `/api/tournaments/${evtRes.data.id}`,
      { token: founder.token },
    );
    expect(reloadedEvt.status).toBe(200);
    expect(reloadedEvt.data.tournament.organizerName).toBe('Club Founder');

    const reloadedRefs = await apiJson<{ total: number; referees: Array<{ officiatedMatches: number }> }>(
      reopened.baseUrl,
      'GET',
      '/api/referees',
    );
    expect(reloadedRefs.status).toBe(200);
    expect(reloadedRefs.data.total).toBe(1);
    expect(reloadedRefs.data.referees[0]!.officiatedMatches).toBe(6);

    // --- Account Deletion & Post-Deletion Safety ---
    const badDelete = await apiJson<{ error: string }>(
      reopened.baseUrl,
      'DELETE',
      '/api/auth/account',
      { token: founder.token, body: { confirmPhrase: 'nope' } },
    );
    expect(badDelete.status).toBe(400);

    const goodDelete = await apiJson<{ ok: boolean }>(
      reopened.baseUrl,
      'DELETE',
      '/api/auth/account',
      { token: founder.token, body: { confirmPhrase: 'DELETE' } },
    );
    expect(goodDelete.status).toBe(200);

    // After Founder deletion, tournament, globe, club detail, and pulse MUST still return 200 cleanly (and anonymized!)
    const afterDelEvt = await apiJson<TournamentDetailResponse>(
      reopened.baseUrl,
      'GET',
      `/api/tournaments/${evtRes.data.id}`,
    );
    expect(afterDelEvt.status).toBe(200);
    expect(afterDelEvt.data.tournament.organizerName).toBe('Deleted Organizer');

    const afterDelClub = await apiJson<ClubDetailResponse>(
      reopened.baseUrl,
      'GET',
      `/api/clubs/${clubId}`,
    );
    expect(afterDelClub.status).toBe(200);

    const afterDelPulse = await apiJson<Record<string, unknown>>(
      reopened.baseUrl,
      'GET',
      '/api/pulse',
    );
    expect(afterDelPulse.status).toBe(200);
  });
});
