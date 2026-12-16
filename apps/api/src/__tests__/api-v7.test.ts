import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';
import { SqliteArenaRepository } from '../sqlite-repository.js';

function rawHttpGet(
  port: number,
  rawPath: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method: 'GET',
        path: rawPath,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('Beyblade X Arena v7 SQLite WAL Persistence, Mobile Bearer Auth & Single-Origin SPA', () => {
  let rootTempDir: string;

  beforeAll(() => {
    rootTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-v7-test-'));
  });

  afterAll(() => {
    fs.rmSync(rootTempDir, { recursive: true, force: true });
  });

  it('36. runs SQLite WAL mode, populates all 18 tables, performs <=3-row diff writes, persists open conflicts across restart, and verifies VACUUM INTO backup', async () => {
    const testDir = path.join(rootTempDir, 'sqlite-wal-core');
    const dbPath = path.join(testDir, 'arena.sqlite');
    const backupPath = path.join(testDir, 'backups', 'arena-backup.sqlite');

    const built = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    const sqliteRepo = built.repository as SqliteArenaRepository;
    expect(sqliteRepo).toBeInstanceOf(SqliteArenaRepository);

    // 1. /api/health reports sqlite-wal, journal_mode === 'wal', size, and normalized tableCounts
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      ok: boolean;
      storageEngine: string;
      sqliteJournalMode: string;
      dbSizeBytes: number;
      tableCounts: Record<string, number>;
    };
    expect(health.ok).toBe(true);
    expect(health.storageEngine).toBe('sqlite-wal');
    expect(health.sqliteJournalMode).toBe('wal');
    expect(health.dbSizeBytes).toBeGreaterThan(0);
    expect(health.tableCounts.tournaments).toBe(12);
    expect(health.tableCounts.globe_pins).toBe(20);
    expect(health.tableCounts.stores).toBeGreaterThanOrEqual(500);
    expect(health.tableCounts.users).toBeGreaterThanOrEqual(20);
    expect(health.tableCounts.clubs).toBe(6);
    expect(health.tableCounts.referee_profiles).toBe(6);
    expect(health.tableCounts.community_leaderboard).toBe(18);
    expect(health.tableCounts.kv_meta).toBeGreaterThanOrEqual(7);

    // 2. Login as @nam_mk via Bearer token and score 1 live bout on LR2-1 -> verify <= 3 rows written!
    const loginRes = await fetch(`${baseUrl}/api/auth/demo-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Surface': 'CAPACITOR_IOS',
      },
      body: JSON.stringify({ handle: 'nam_mk' }),
    });
    expect(loginRes.status).toBe(200);
    const loginData = (await loginRes.json()) as { sessionToken: string };
    const authHeader = { Authorization: `Bearer ${loginData.sessionToken}` };

    const boutRes = await fetch(`${baseUrl}/api/tournaments/hk-mk-gp-35/commands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({
        commandId: 'v7-diff-lr21-b1',
        matchId: 'LR2-1',
        expectedVersion: 0,
        actorId: 'judge-table-2',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 1,
          winnerSide: 'P1',
          finishType: 'XTREME',
          p1Slot: 0,
          p2Slot: 0,
        },
        clientTs: Date.now(),
      }),
    });
    expect(boutRes.status).toBe(200);
    const boutData = (await boutRes.json()) as { outcome: string; actualVersion: number };
    expect(boutData.outcome).toBe('SYNCED');
    expect(boutData.actualVersion).toBe(1);

    const diffStats = sqliteRepo.getLastSaveStats();
    // 1 tournament row + 1 sync_event row + 1 kv_meta row = 3 rows out of ~680+ total rows!
    expect(diffStats.totalTrackedRows).toBeGreaterThan(600);
    expect(diffStats.rowsWritten).toBeGreaterThanOrEqual(1);
    expect(diffStats.rowsWritten).toBeLessThanOrEqual(3);

    // 3. Create an OPEN judge conflict (stale expectedVersion: 0 on LR2-1 now at version 1)
    const conflictRes = await fetch(`${baseUrl}/api/tournaments/hk-mk-gp-35/commands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({
        commandId: 'v7-stale-conflict-cmd',
        matchId: 'LR2-1',
        expectedVersion: 0,
        actorId: 'judge-offline-b',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 1,
          winnerSide: 'P2',
          finishType: 'SPIN',
          p1Slot: 0,
          p2Slot: 0,
        },
        clientTs: Date.now(),
      }),
    });
    expect(conflictRes.status).toBe(200);
    const conflictData = (await conflictRes.json()) as {
      outcome: string;
      conflict?: { conflictId: string; status: string };
    };
    expect(conflictData.outcome).toBe('CONFLICT');
    expect(conflictData.conflict?.status).toBe('OPEN');
    const createdConflictId = conflictData.conflict!.conflictId;

    // 4. Create a backup via VACUUM INTO before closing
    sqliteRepo.backupTo(backupPath);
    expect(fs.existsSync(backupPath)).toBe(true);
    const backupDb = new DatabaseSync(backupPath, { readOnly: true });
    try {
      const backupConflicts = backupDb
        .prepare('SELECT conflict_id, resolved FROM conflicts')
        .all() as Array<{ conflict_id: string; resolved: number }>;
      expect(backupConflicts).toEqual([{ conflict_id: createdConflictId, resolved: 0 }]);

      const backupTournamentsCount = backupDb
        .prepare('SELECT COUNT(*) AS cnt FROM tournaments')
        .get() as { cnt: number };
      expect(backupTournamentsCount.cnt).toBe(12);
    } finally {
      backupDb.close();
    }

    await built.app.close();

    // 5. Cold restart from the same SQLite DB -> tournaments, users, clubs, referees AND open conflicts survive!
    const restarted = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    const restartedUrl = await restarted.app.listen({ port: 0, host: '127.0.0.1' });
    try {
      // Session persisted in SQLite sessions table still works after restart!
      const meRes = await fetch(`${restartedUrl}/api/auth/me`, { headers: authHeader });
      const meData = (await meRes.json()) as { authenticated: boolean; user: { handle: string } };
      expect(meData.authenticated).toBe(true);
      expect(meData.user.handle).toBe('nam_mk');

      // Tournament detail & open conflict survived restart!
      const detailRes = await fetch(`${restartedUrl}/api/tournaments/hk-mk-gp-35`);
      const detail = (await detailRes.json()) as {
        matchStates: Record<string, { p1Score: number; syncVersion: number }>;
        openConflicts: Array<{ conflictId: string; status: string; commandId: string }>;
      };
      expect(detail.matchStates['LR2-1']!.p1Score).toBe(3);
      expect(detail.matchStates['LR2-1']!.syncVersion).toBe(1);
      expect(detail.openConflicts).toHaveLength(1);
      expect(detail.openConflicts[0]!.conflictId).toBe(createdConflictId);
      expect(detail.openConflicts[0]!.status).toBe('OPEN');

      // Retrying the same stale conflicting command after restart deduplicates cleanly!
      const dupConflictRes = await fetch(
        `${restartedUrl}/api/tournaments/hk-mk-gp-35/commands`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeader },
          body: JSON.stringify({
            commandId: 'v7-stale-conflict-cmd',
            matchId: 'LR2-1',
            expectedVersion: 0,
            actorId: 'judge-offline-b',
            actorRole: 'TABLE_JUDGE',
            payload: {
              type: 'RECORD_BOUT',
              boutIndex: 1,
              winnerSide: 'P2',
              finishType: 'SPIN',
              p1Slot: 0,
              p2Slot: 0,
            },
            clientTs: Date.now(),
          }),
        },
      );
      const dupConflictData = (await dupConflictRes.json()) as {
        outcome: string;
        deduplicated: boolean;
        conflict: { conflictId: string };
      };
      expect(dupConflictData.outcome).toBe('CONFLICT');
      expect(dupConflictData.deduplicated).toBe(true);
      expect(dupConflictData.conflict.conflictId).toBe(createdConflictId);

      // An unrelated persisted write (e.g. heartbeat) MUST NOT wipe the hydrated open conflict!
      await fetch(`${restartedUrl}/api/globe/pins/pin-hk-mk-gp-35/heartbeat`, { method: 'POST' });
      const conflictsAfterWrite = (await (
        await fetch(`${restartedUrl}/api/tournaments/hk-mk-gp-35/conflicts`)
      ).json()) as { openConflicts: Array<{ conflictId: string }> };
      expect(conflictsAfterWrite.openConflicts).toHaveLength(1);
      expect(conflictsAfterWrite.openConflicts[0]!.conflictId).toBe(createdConflictId);

      // Resolving the hydrated open conflict works cleanly and persists resolved=1
      const resolveRes = await fetch(
        `${restartedUrl}/api/tournaments/hk-mk-gp-35/conflicts/${createdConflictId}/resolve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeader },
          body: JSON.stringify({ action: 'DISCARD', headJudgeId: 'head-judge-mk' }),
        },
      );
      expect(resolveRes.status).toBe(200);
      const resolveData = (await resolveRes.json()) as { ok: boolean; conflict: { status: string } };
      expect(resolveData.ok).toBe(true);
      expect(resolveData.conflict.status).toBe('RESOLVED_DISCARDED');

      // Clubs & referees also intact
      const clubsRes = await fetch(`${restartedUrl}/api/clubs`);
      const clubsData = (await clubsRes.json()) as { clubs: unknown[] };
      expect(clubsData.clubs).toHaveLength(6);

      const refsRes = await fetch(`${restartedUrl}/api/referees`);
      const refsData = (await refsRes.json()) as { referees: unknown[] };
      expect(refsData.referees).toHaveLength(6);
    } finally {
      await restarted.app.close();
    }
  });

  it('37. automatically migrates legacy store.json into SQLite WAL without data loss and archives store.json', async () => {
    const migDir = path.join(rootTempDir, 'legacy-migration');
    fs.mkdirSync(migDir, { recursive: true });
    const legacyJsonPath = path.join(migDir, 'store.json');
    const sqlitePath = path.join(migDir, 'arena.sqlite');

    // Step 1: Boot with legacy JSON repo and create custom tournament + custom user
    const jsonApp = await buildApp({
      storePath: legacyJsonPath,
      webDistDir: null,
      logger: false,
    });
    const jsonUrl = await jsonApp.app.listen({ port: 0, host: '127.0.0.1' });
    let customTournamentId: string;
    let customTournamentJoinCode: string;
    try {
      const otpReq = (await (
        await fetch(`${jsonUrl}/api/auth/otp/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'legacy-migrator@example.com' }),
        })
      ).json()) as { devOtpPreview: string };

      const verifyRes = await fetch(`${jsonUrl}/api/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'legacy-migrator@example.com',
          code: otpReq.devOtpPreview,
          handle: 'legacy_migrator',
          displayName: 'Legacy Migrator HK',
        }),
      });
      const cookie = (verifyRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      const createRes = await fetch(`${jsonUrl}/api/tournaments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          name: 'Legacy JSON Migration Verification Cup',
          city: 'Hong Kong',
          countryCode: 'HK',
          stadiumCount: 2,
          seatCap: 16,
          swissRounds: 3,
          startMode: 'REGISTRATION_OPEN',
        }),
      });
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as { tournament: { id: string; joinCode: string } };
      customTournamentId = created.tournament.id;
      customTournamentJoinCode = created.tournament.joinCode;
    } finally {
      await jsonApp.app.close();
    }

    expect(fs.existsSync(legacyJsonPath)).toBe(true);

    // Step 2: Boot SQLite in the same directory -> auto-migrates sibling store.json!
    const sqliteApp = await buildApp({
      sqlitePath,
      webDistDir: null,
      logger: false,
    });
    const sqliteUrl = await sqliteApp.app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const health = (await (await fetch(`${sqliteUrl}/api/health`)).json()) as {
        storageEngine: string;
        sqliteJournalMode: string;
        tableCounts: Record<string, number>;
      };
      expect(health.storageEngine).toBe('sqlite-wal');
      expect(health.sqliteJournalMode).toBe('wal');
      expect(health.tableCounts.tournaments).toBe(13);

      // Legacy store.json was renamed to store.json.migrated.<ts>.bak
      expect(fs.existsSync(legacyJsonPath)).toBe(false);
      const files = fs.readdirSync(migDir);
      expect(files.some((f) => /^store\.json\.migrated\.\d+\.bak$/.test(f))).toBe(true);

      // Custom tournament & user migrated with zero data loss
      const joinRes = await fetch(`${sqliteUrl}/api/join/${customTournamentJoinCode}`);
      expect(joinRes.status).toBe(200);
      const joinData = (await joinRes.json()) as { tournamentId: string; name: string };
      expect(joinData.tournamentId).toBe(customTournamentId);
      expect(joinData.name).toBe('Legacy JSON Migration Verification Cup');

      const userRes = await fetch(`${sqliteUrl}/api/users/legacy_migrator`);
      expect(userRes.status).toBe(200);
      const userData = (await userRes.json()) as { handle: string; displayName: string };
      expect(userData.handle).toBe('legacy_migrator');
      expect(userData.displayName).toBe('Legacy Migrator HK');
    } finally {
      await sqliteApp.app.close();
    }
  });

  it('38. enforces cross-surface Bearer token auth (CAPACITOR_IOS receives sessionToken while Web omits it)', async () => {
    const dbPath = path.join(rootTempDir, 'bearer-auth', 'arena.sqlite');
    const built = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    try {
      // 1. Standard Web OTP verify omits sessionToken from JSON body (cookie-only!)
      const webOtpReq = (await (
        await fetch(`${baseUrl}/api/auth/otp/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'web-browser-user@example.com' }),
        })
      ).json()) as { devOtpPreview: string };

      const webVerifyRes = await fetch(`${baseUrl}/api/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'web-browser-user@example.com',
          code: webOtpReq.devOtpPreview,
          handle: 'web_browser_u',
          displayName: 'Web Browser User',
        }),
      });
      expect(webVerifyRes.status).toBe(200);
      expect(webVerifyRes.headers.get('set-cookie')).toContain('HttpOnly');
      const webVerifyBody = (await webVerifyRes.json()) as Record<string, unknown>;
      expect(webVerifyBody.ok).toBe(true);
      expect('sessionToken' in webVerifyBody).toBe(false);

      // Web demo-login also omits sessionToken
      const webDemoRes = await fetch(`${baseUrl}/api/auth/demo-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle: 'benj_hk' }),
      });
      const webDemoBody = (await webDemoRes.json()) as Record<string, unknown>;
      expect('sessionToken' in webDemoBody).toBe(false);

      // 2. Native Capacitor iOS OTP verify DOES return sessionToken and works with ZERO cookies!
      const iosOtpReq = (await (
        await fetch(`${baseUrl}/api/auth/otp/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'ios-native-blader@example.com' }),
        })
      ).json()) as { devOtpPreview: string };

      const iosVerifyRes = await fetch(`${baseUrl}/api/auth/otp/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Surface': 'CAPACITOR_IOS',
        },
        body: JSON.stringify({
          email: 'ios-native-blader@example.com',
          code: iosOtpReq.devOtpPreview,
          handle: 'ios_blader',
          displayName: 'iOS Native Blader',
        }),
      });
      expect(iosVerifyRes.status).toBe(200);
      const iosVerifyBody = (await iosVerifyRes.json()) as {
        ok: boolean;
        sessionToken?: string;
        user: { bladerId: string; handle: string };
      };
      expect(iosVerifyBody.ok).toBe(true);
      expect(typeof iosVerifyBody.sessionToken).toBe('string');
      expect(iosVerifyBody.sessionToken!.length).toBeGreaterThanOrEqual(32);

      // Authenticate GET /api/auth/me with Authorization: Bearer only (zero cookies)
      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${iosVerifyBody.sessionToken}` },
      });
      expect(meRes.status).toBe(200);
      const meBody = (await meRes.json()) as {
        authenticated: boolean;
        user: { handle: string; displayName: string };
      };
      expect(meBody.authenticated).toBe(true);
      expect(meBody.user.handle).toBe('ios_blader');

      // Authenticate POST /api/tournaments with Authorization: Bearer only (zero cookies)
      const createTourneyRes = await fetch(`${baseUrl}/api/tournaments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${iosVerifyBody.sessionToken}`,
        },
        body: JSON.stringify({
          name: 'Capacitor iOS Bearer Cup',
          city: 'Hong Kong',
          countryCode: 'HK',
          stadiumCount: 2,
          seatCap: 16,
          swissRounds: 3,
          startMode: 'REGISTRATION_OPEN',
        }),
      });
      expect(createTourneyRes.status).toBe(201);
      const createdTourney = (await createTourneyRes.json()) as { tournament: { name: string } };
      expect(createdTourney.tournament.name).toBe('Capacitor iOS Bearer Cup');

      // Logout via Bearer token revokes the session cleanly
      const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${iosVerifyBody.sessionToken}` },
      });
      expect(logoutRes.status).toBe(200);

      const meAfterLogout = (await (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${iosVerifyBody.sessionToken}` },
        })
      ).json()) as { authenticated: boolean; user: unknown };
      expect(meAfterLogout.authenticated).toBe(false);
      expect(meAfterLogout.user).toBeNull();
    } finally {
      await built.app.close();
    }
  });

  it('39. supports POST /api/auth/wechat/code2session dev flow, authenticates /api/me/tournaments, persists across restart, and guards production config', async () => {
    const dbPath = path.join(rootTempDir, 'wechat-auth', 'arena.sqlite');
    let built: BuiltArenaApp = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    let baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    let token1 = '';
    let bladerId1 = '';

    try {
      const wxRes = await fetch(`${baseUrl}/api/auth/wechat/code2session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Surface': 'WECHAT_MINIPROGRAM',
        },
        body: JSON.stringify({
          code: 'wx_js_code_hk_2026_001',
          displayName: '小程序陀螺手阿軒',
        }),
      });
      expect(wxRes.status).toBe(200);
      const wxData = (await wxRes.json()) as {
        ok: boolean;
        openidBound: boolean;
        sessionToken: string;
        user: { bladerId: string; displayName: string; handle: string };
      };
      expect(wxData.ok).toBe(true);
      expect(wxData.openidBound).toBe(true);
      expect(typeof wxData.sessionToken).toBe('string');
      expect(wxData.user.displayName).toBe('小程序陀螺手阿軒');
      expect(wxData.user.handle).toMatch(/^wx_dev_[a-f0-9]{12}$/);
      token1 = wxData.sessionToken;
      bladerId1 = wxData.user.bladerId;

      // Authenticate GET /api/me/tournaments using Bearer token
      const myEventsRes = await fetch(`${baseUrl}/api/me/tournaments`, {
        headers: { Authorization: `Bearer ${token1}` },
      });
      expect(myEventsRes.status).toBe(200);
      const myEvents = (await myEventsRes.json()) as {
        registered: unknown[];
        managed: unknown[];
        eventSquare: unknown[];
      };
      expect(Array.isArray(myEvents.registered)).toBe(true);
      expect(Array.isArray(myEvents.managed)).toBe(true);
      expect(myEvents.eventSquare.length).toBeGreaterThan(0);

      // Re-logging in with the same code resolves the exact same Blader account (deterministic openid)
      const wxRes2 = await fetch(`${baseUrl}/api/auth/wechat/code2session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'wx_js_code_hk_2026_001' }),
      });
      expect(wxRes2.status).toBe(200);
      const wxData2 = (await wxRes2.json()) as {
        user: { bladerId: string };
        sessionToken: string;
      };
      expect(wxData2.user.bladerId).toBe(bladerId1);
      token1 = wxData2.sessionToken;

      // Production without WECHAT_APP_ID & WECHAT_APP_SECRET returns 503 WECHAT_CONFIG_MISSING
      const prevNodeEnv = process.env.NODE_ENV;
      const prevAppId = process.env.WECHAT_APP_ID;
      const prevSecret = process.env.WECHAT_APP_SECRET;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.WECHAT_APP_ID;
        delete process.env.WECHAT_APP_SECRET;

        const prodWxRes = await fetch(`${baseUrl}/api/auth/wechat/code2session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: 'prod_code_without_env' }),
        });
        expect(prodWxRes.status).toBe(503);
        const prodWxErr = (await prodWxRes.json()) as { error: string };
        expect(prodWxErr.error).toBe('WECHAT_CONFIG_MISSING');
      } finally {
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevNodeEnv;
        if (prevAppId !== undefined) process.env.WECHAT_APP_ID = prevAppId;
        if (prevSecret !== undefined) process.env.WECHAT_APP_SECRET = prevSecret;
      }
    } finally {
      await built.app.close();
    }

    // Cold restart verifies WeChat user & session persisted in SQLite!
    built = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const meAfterRestart = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token1}` },
      });
      const meBody = (await meAfterRestart.json()) as {
        authenticated: boolean;
        user: { bladerId: string };
      };
      expect(meBody.authenticated).toBe(true);
      expect(meBody.user.bladerId).toBe(bladerId1);
    } finally {
      await built.app.close();
    }
  });

  it('40. serves single-origin static SPA with smart crawler UA routing, immutable /assets/* cache, and traversal protection', async () => {
    const spaParentDir = path.join(rootTempDir, 'spa-origin');
    const webDistDir = path.join(spaParentDir, 'dist');
    const assetsDir = path.join(webDistDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });

    const secretMarker = 'TOP_SECRET_OUTSIDE_WEB_DIST_DO_NOT_LEAK';
    fs.writeFileSync(path.join(spaParentDir, 'secret.txt'), secretMarker, 'utf8');
    fs.writeFileSync(
      path.join(webDistDir, 'index.html'),
      '<!DOCTYPE html><html><body><div id="root">BEYBLADE_X_SPA_SHELL</div></body></html>',
      'utf8',
    );
    fs.writeFileSync(path.join(assetsDir, 'index-v7hash.js'), 'console.log("bxa-v7");', 'utf8');
    fs.writeFileSync(path.join(assetsDir, 'theme-v7hash.css'), 'body{background:#090d16}', 'utf8');
    fs.writeFileSync(
      path.join(webDistDir, 'manifest.webmanifest'),
      JSON.stringify({ name: 'Beyblade X Arena' }),
      'utf8',
    );

    const dbPath = path.join(spaParentDir, 'arena.sqlite');
    const built = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir,
      logger: false,
    });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });
    const port = Number(new URL(baseUrl).port);

    try {
      const chromeUa =
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
      const whatsappUa = 'WhatsApp/2.24.16.76 A';
      const wechatUa = 'Mozilla/5.0 MicroMessenger/8.0.50 NetType/WIFI';

      // 1. /join/:code — WhatsApp crawler gets PNG OG HTML; Chrome browser gets SPA index.html
      const joinCrawlerRes = await fetch(`${baseUrl}/join/MK35-X9A2?lang=zh-HK`, {
        headers: { 'User-Agent': whatsappUa },
      });
      expect(joinCrawlerRes.status).toBe(200);
      expect(joinCrawlerRes.headers.get('content-type')).toContain('text/html');
      const joinCrawlerHtml = await joinCrawlerRes.text();
      expect(joinCrawlerHtml).toContain('property="og:image"');
      expect(joinCrawlerHtml).toContain('/og/join/MK35-X9A2.png?lang=zh-HK');
      expect(joinCrawlerHtml).not.toContain('BEYBLADE_X_SPA_SHELL');

      const joinBrowserRes = await fetch(`${baseUrl}/join/MK35-X9A2`, {
        headers: { 'User-Agent': chromeUa },
      });
      expect(joinBrowserRes.status).toBe(200);
      expect(joinBrowserRes.headers.get('content-type')).toContain('text/html');
      expect(await joinBrowserRes.text()).toContain('BEYBLADE_X_SPA_SHELL');

      // Explicit ?og=1 forces OG HTML even for Chrome browser
      const joinForceOgRes = await fetch(`${baseUrl}/join/MK35-X9A2?og=1`, {
        headers: { 'User-Agent': chromeUa },
      });
      expect(joinForceOgRes.status).toBe(200);
      expect(await joinForceOgRes.text()).toContain('property="og:image"');

      // 2. /tournaments/:id — WhatsApp/WeChat crawlers get PNG OG HTML; Chrome gets SPA index.html
      const tourneyCrawlerRes = await fetch(`${baseUrl}/tournaments/hk-mk-gp-35?lang=en`, {
        headers: { 'User-Agent': whatsappUa },
      });
      expect(tourneyCrawlerRes.status).toBe(200);
      const tourneyCrawlerHtml = await tourneyCrawlerRes.text();
      expect(tourneyCrawlerHtml).toContain('/og/tournaments/hk-mk-gp-35.png?lang=en');
      expect(tourneyCrawlerHtml).toContain('property="og:image:type" content="image/png"');

      const tourneyWeChatRes = await fetch(`${baseUrl}/tournaments/hk-mk-gp-35`, {
        headers: { 'User-Agent': wechatUa },
      });
      expect(tourneyWeChatRes.status).toBe(200);
      expect(await tourneyWeChatRes.text()).toContain('property="og:image"');

      const tourneyBrowserRes = await fetch(`${baseUrl}/tournaments/hk-mk-gp-35`, {
        headers: { 'User-Agent': chromeUa },
      });
      expect(tourneyBrowserRes.status).toBe(200);
      expect(await tourneyBrowserRes.text()).toContain('BEYBLADE_X_SPA_SHELL');

      // 3. /assets/* serves exact MIME types with immutable cache headers
      const jsAsset = await fetch(`${baseUrl}/assets/index-v7hash.js`);
      expect(jsAsset.status).toBe(200);
      expect(jsAsset.headers.get('content-type')).toContain('application/javascript');
      expect(jsAsset.headers.get('cache-control')).toContain('immutable');
      expect(await jsAsset.text()).toContain('bxa-v7');

      const cssAsset = await fetch(`${baseUrl}/assets/theme-v7hash.css`);
      expect(cssAsset.status).toBe(200);
      expect(cssAsset.headers.get('content-type')).toContain('text/css');
      expect(cssAsset.headers.get('cache-control')).toContain('immutable');

      const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
      expect(manifestRes.status).toBe(200);
      expect(manifestRes.headers.get('content-type')).toContain('application/manifest+json');

      // Missing /assets/* returns 404 (not index.html)
      const missingAsset = await fetch(`${baseUrl}/assets/does-not-exist.js`);
      expect(missingAsset.status).toBe(404);

      // 4. Client-side SPA routes fall back to index.html, while unknown /api/* stays 404 JSON
      const spaRoute = await fetch(`${baseUrl}/clubs/club-hk-kowloon`);
      expect(spaRoute.status).toBe(200);
      expect(await spaRoute.text()).toContain('BEYBLADE_X_SPA_SHELL');

      const unknownApi = await fetch(`${baseUrl}/api/does-not-exist`);
      expect(unknownApi.status).toBe(404);
      const unknownApiBody = (await unknownApi.json()) as { error: string };
      expect(unknownApiBody.error).toBe('NOT_FOUND');

      // 5. Path traversal attempts are strictly blocked (400/404) and NEVER expose secret.txt
      const traversalPaths = [
        '/%2e%2e/secret.txt',
        '/assets/%2e%2e/%2e%2e/secret.txt',
        '/assets/../../secret.txt',
        '/..\\secret.txt',
        '/assets/..%2f..%2fsecret.txt',
      ];
      for (const badPath of traversalPaths) {
        const res = await rawHttpGet(port, badPath);
        expect([400, 404]).toContain(res.status);
        expect(res.body).not.toContain(secretMarker);
      }
    } finally {
      await built.app.close();
    }
  });
});
