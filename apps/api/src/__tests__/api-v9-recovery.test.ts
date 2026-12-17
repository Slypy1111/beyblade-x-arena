import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';
import type { AuthUserDto, TournamentDetailResponse } from '../types.js';
import type { OpsAuditEntry } from '@beyblade-x/domain';

async function apiJson<T>(
  baseUrl: string,
  method: string,
  route: string,
  options: {
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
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
  const data = (text ? JSON.parse(text) : {}) as T;
  return { status: res.status, data };
}

async function loginEmailUser(
  baseUrl: string,
  email: string,
): Promise<{ token: string; user: AuthUserDto }> {
  const reqRes = await apiJson<{ ok: boolean; devOtpPreview?: string }>(
    baseUrl,
    'POST',
    '/api/auth/otp/request',
    { body: { email } },
  );
  expect(reqRes.status).toBe(200);
  expect(reqRes.data.devOtpPreview).toMatch(/^\d{6}$/);

  const verRes = await apiJson<{ ok: boolean; user: AuthUserDto; sessionToken: string }>(
    baseUrl,
    'POST',
    '/api/auth/otp/verify',
    {
      body: { email, code: reqRes.data.devOtpPreview },
      headers: { 'X-Client-Surface': 'CAPACITOR_IOS' },
    },
  );
  expect(verRes.status).toBe(200);
  return { token: verRes.data.sessionToken, user: verRes.data.user };
}

async function loginWechatUser(
  baseUrl: string,
  wxCode: string,
  displayName?: string,
): Promise<{ token: string; user: AuthUserDto }> {
  const res = await apiJson<{ ok: boolean; user: AuthUserDto; sessionToken: string }>(
    baseUrl,
    'POST',
    '/api/auth/wechat/code2session',
    { body: { code: wxCode, displayName } },
  );
  expect(res.status).toBe(200);
  return { token: res.data.sessionToken, user: res.data.user };
}

async function createDemoTournament(
  baseUrl: string,
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<TournamentDetailResponse> {
  const createRes = await apiJson<{ tournament: { id: string } }>(
    baseUrl,
    'POST',
    '/api/tournaments',
    {
      token,
      body: {
        name: 'v9 Ops Test Cup',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        visibility: 'PRIVATE_INVITE_ONLY',
        startMode: 'IMMEDIATE_DEMO',
        playerCount: 8,
        swissRounds: 3,
        stadiumCount: 4,
        entryStage: 'SWISS_TO_TOPCUT',
        matchFormat: '3ON3_4_7',
        topCutConfig: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        ...overrides,
      },
    },
  );
  expect(createRes.status).toBe(201);
  const detail = await apiJson<TournamentDetailResponse>(
    baseUrl,
    'GET',
    `/api/tournaments/${createRes.data.tournament.id}`,
    { token },
  );
  expect(detail.status).toBe(200);
  return detail.data;
}

describe('Beyblade X Arena v9 Cross-Platform Account Linking & Reversible Tournament Ops', () => {
  let rootTempDir: string;

  beforeAll(() => {
    rootTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-v9-test-'));
  });

  afterAll(() => {
    fs.rmSync(rootTempDir, { recursive: true, force: true });
  });

  it('1. unifies Email <-> WeChat accounts via 6-digit link code, enforces guardrails, and survives SQLite WAL cold restart', async () => {
    const dbPath = path.join(rootTempDir, 'v9-link.sqlite');
    let built: BuiltArenaApp = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    let baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    try {
      // Unauthenticated calls rejected with 401
      const unauthGen = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/auth/link/code');
      expect(unauthGen.status).toBe(401);
      const unauthClaim = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/auth/link/claim', {
        body: { code: '123456' },
      });
      expect(unauthClaim.status).toBe(401);

      // Sign in as real-email user (Web) & synthetic WeChat user (Mini Program)
      const emailSession = await loginEmailUser(baseUrl, 'blader.unified@example.com');
      expect(emailSession.user.hasWechatBound).toBe(false);
      expect(emailSession.user.isWechatSyntheticEmail).toBe(false);

      const wxSession = await loginWechatUser(baseUrl, 'wx-code-alpha-001', 'WX Alpha');
      expect(wxSession.user.hasWechatBound).toBe(true);
      expect(wxSession.user.isWechatSyntheticEmail).toBe(true);
      expect(wxSession.user.bladerId).not.toBe(emailSession.user.bladerId);

      // WeChat user creates a tournament BEFORE linking -> ownership must migrate to surviving primary!
      const wxTournament = await createDemoTournament(baseUrl, wxSession.token, {
        name: 'Pre-Link WeChat Event',
      });

      // Generate code #1, then generate code #2 -> code #1 must be invalidated
      const code1Res = await apiJson<{
        ok: true;
        code: string;
        expiresAt: string;
        primaryBladerId: string;
        primaryHandle: string;
        primaryEmail: string;
        hasWechatBound: boolean;
      }>(baseUrl, 'POST', '/api/auth/link/code', { token: emailSession.token });
      expect(code1Res.status).toBe(200);
      expect(code1Res.data.ok).toBe(true);
      expect(code1Res.data.code).toMatch(/^\d{6}$/);
      expect(code1Res.data.primaryBladerId).toBe(emailSession.user.bladerId);
      expect(code1Res.data.primaryEmail).toBe('blader.unified@example.com');
      expect(code1Res.data.hasWechatBound).toBe(false);

      const code2Res = await apiJson<{ ok: true; code: string; expiresAt: string }>(
        baseUrl,
        'POST',
        '/api/auth/link/code',
        { token: emailSession.token },
      );
      expect(code2Res.status).toBe(200);

      // Claiming invalidated code #1 -> 404 INVALID_LINK_CODE
      if (code1Res.data.code !== code2Res.data.code) {
        const staleClaim = await apiJson<{ error: string }>(
          baseUrl,
          'POST',
          '/api/auth/link/claim',
          { token: wxSession.token, body: { code: code1Res.data.code } },
        );
        expect(staleClaim.status).toBe(404);
        expect(staleClaim.data.error).toBe('INVALID_LINK_CODE');
      }

      // Self-link rejected with 409 CANNOT_LINK_SELF
      const selfClaim = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/auth/link/claim', {
        token: emailSession.token,
        body: { code: code2Res.data.code },
      });
      expect(selfClaim.status).toBe(409);
      expect(selfClaim.data.error).toBe('CANNOT_LINK_SELF');

      // Expired code rejected with 410 LINK_CODE_EXPIRED
      const expiredCode = built.service.generateAccountLinkCode(
        built.service.requireAuthUser(wxSession.token),
        Date.now() - 15 * 60_000,
      );
      const expClaim = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/auth/link/claim', {
        token: emailSession.token,
        body: { code: expiredCode.code },
      });
      expect(expClaim.status).toBe(410);
      expect(expClaim.data.error).toBe('LINK_CODE_EXPIRED');

      // Valid claim: WeChat user claims real-email user's code #2 -> real-email account survives!
      const claimRes = await apiJson<{
        ok: true;
        user: AuthUserDto;
        mergedFromBladerId: string;
        unified: true;
      }>(baseUrl, 'POST', '/api/auth/link/claim', {
        token: wxSession.token,
        body: { code: code2Res.data.code },
      });
      expect(claimRes.status).toBe(200);
      expect(claimRes.data.ok).toBe(true);
      expect(claimRes.data.unified).toBe(true);
      expect(claimRes.data.mergedFromBladerId).toBe(wxSession.user.bladerId);
      expect(claimRes.data.user.bladerId).toBe(emailSession.user.bladerId);
      expect(claimRes.data.user.email).toBe('blader.unified@example.com');
      expect(claimRes.data.user.hasWechatBound).toBe(true);
      expect(claimRes.data.user.isWechatSyntheticEmail).toBe(false);

      // Re-using consumed single-use code -> 404 INVALID_LINK_CODE
      const reuseRes = await apiJson<{ error: string }>(baseUrl, 'POST', '/api/auth/link/claim', {
        token: emailSession.token,
        body: { code: code2Res.data.code },
      });
      expect(reuseRes.status).toBe(404);
      expect(reuseRes.data.error).toBe('INVALID_LINK_CODE');

      // BOTH existing tokens now resolve to the unified real-email bladerId!
      const meEmail = await apiJson<{ authenticated: boolean; user: AuthUserDto }>(
        baseUrl,
        'GET',
        '/api/auth/me',
        { token: emailSession.token },
      );
      const meWx = await apiJson<{ authenticated: boolean; user: AuthUserDto }>(
        baseUrl,
        'GET',
        '/api/auth/me',
        { token: wxSession.token },
      );
      expect(meEmail.data.user.bladerId).toBe(emailSession.user.bladerId);
      expect(meWx.data.user.bladerId).toBe(emailSession.user.bladerId);
      expect(meWx.data.user.hasWechatBound).toBe(true);

      // Tournament originally organized by WeChat user is now manageable by unified email user!
      const orgCheck = await apiJson<{ ok: boolean }>(
        baseUrl,
        'POST',
        `/api/tournaments/${wxTournament.tournament.id}/swiss/rollback-round`,
        { token: emailSession.token, body: {} },
      );
      // 409 CANNOT_ROLLBACK_ROUND_1 proves organizer auth PASSED (not 403!)
      expect(orgCheck.status).toBe(409);

      // Conflict guardrail: two different real-email accounts with distinct WeChat IDs -> 409 WECHAT_ALREADY_BOUND
      const email2 = await loginEmailUser(baseUrl, 'blader.second@example.com');
      const wx2 = await loginWechatUser(baseUrl, 'wx-code-beta-002', 'WX Beta');
      const link2 = await apiJson<{ code: string }>(baseUrl, 'POST', '/api/auth/link/code', {
        token: email2.token,
      });
      const claim2 = await apiJson<{ ok: boolean }>(baseUrl, 'POST', '/api/auth/link/claim', {
        token: wx2.token,
        body: { code: link2.data.code },
      });
      expect(claim2.status).toBe(200);

      const conflictCode = await apiJson<{ code: string }>(
        baseUrl,
        'POST',
        '/api/auth/link/code',
        { token: emailSession.token },
      );
      const conflictClaim = await apiJson<{ error: string }>(
        baseUrl,
        'POST',
        '/api/auth/link/claim',
        { token: email2.token, body: { code: conflictCode.data.code } },
      );
      expect(conflictClaim.status).toBe(409);
      expect(conflictClaim.data.error).toBe('WECHAT_ALREADY_BOUND');

      // Verify SQLite users.wechat_open_id column and account_link_codes table populated
      const directDb = new DatabaseSync(dbPath, { readOnly: true });
      try {
        const userRow = directDb
          .prepare('SELECT blader_id, wechat_open_id FROM users WHERE blader_id = ?')
          .get(emailSession.user.bladerId) as { blader_id: string; wechat_open_id: string | null };
        expect(userRow.wechat_open_id).toBeTruthy();

        const codeCount = directDb
          .prepare('SELECT COUNT(*) AS cnt FROM account_link_codes')
          .get() as { cnt: number };
        expect(codeCount.cnt).toBeGreaterThanOrEqual(2);
      } finally {
        directDb.close();
      }
    } finally {
      await built.app.close();
    }

    // Cold restart from the SAME SQLite file -> WeChat link & sessions persist!
    built = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const freshWxLogin = await loginWechatUser(baseUrl, 'wx-code-alpha-001');
      expect(freshWxLogin.user.email).toBe('blader.unified@example.com');
      expect(freshWxLogin.user.hasWechatBound).toBe(true);
      expect(freshWxLogin.user.isWechatSyntheticEmail).toBe(false);
    } finally {
      await built.app.close();
    }
  });

  it('2. executes 1-tap Forfeit (W.O.) across Swiss, RoundRobin, TimedRanked, and Target-7 TopCut while skipping Glicko delta and enforcing COI', async () => {
    const built = await buildApp({ inMemory: true, webDistDir: null, logger: false });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    try {
      const org = await loginEmailUser(baseUrl, 'org.forfeit@example.com');
      const outsider = await loginEmailUser(baseUrl, 'outsider.forfeit@example.com');

      // --- A. Swiss Forfeit (single-side + double-forfeit + Glicko unchanged + auto-drop excludes from R2) ---
      const swissDetail = await createDemoTournament(baseUrl, org.token, {
        name: 'Swiss Forfeit Cup',
        playerCount: 6,
        swissRounds: 3,
      });
      const tId = swissDetail.tournament.id;
      const r1Pairings = swissDetail.swissRounds[0]!.pairings.filter((p) => !p.isBye && p.p2Id);
      expect(r1Pairings.length).toBe(3);

      const m1 = r1Pairings[0]!;
      const m2 = r1Pairings[1]!;
      const m3 = r1Pairings[2]!;

      // Snapshot initial Glicko ratings before forfeit
      const beforeP1Glicko = swissDetail.players.find((p) => p.playerId === m1.p1Id)!.glickoRating;
      const beforeP2Glicko = swissDetail.players.find((p) => p.playerId === m1.p2Id)!.glickoRating;

      // Outsider forbidden (403)
      const unauthForfeit = await apiJson<{ error: string }>(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/matches/${m1.matchId}/forfeit`,
        { token: outsider.token, body: { absentSide: 'P2' } },
      );
      expect(unauthForfeit.status).toBe(403);

      // Single-side forfeit P2 absent (dropAbsentPlayer defaults to true) -> 4:0 for P1, P2 dropped!
      const f1 = await apiJson<{
        ok: true;
        matchId: string;
        isForfeit: true;
        absentSide: string;
        droppedPlayerIds: string[];
        auditEntry: OpsAuditEntry;
        players: TournamentDetailResponse['players'];
        matchStates: TournamentDetailResponse['matchStates'];
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/matches/${m1.matchId}/forfeit`, {
        token: org.token,
        body: { absentSide: 'P2', reason: 'No show after 10m' },
      });
      expect(f1.status).toBe(200);
      expect(f1.data.ok).toBe(true);
      expect(f1.data.isForfeit).toBe(true);
      expect(f1.data.absentSide).toBe('P2');
      expect(f1.data.droppedPlayerIds).toEqual([m1.p2Id]);
      expect(f1.data.auditEntry.type).toBe('MATCH_FORFEIT');
      expect(f1.data.matchStates[m1.matchId]!.p1Score).toBe(4);
      expect(f1.data.matchStates[m1.matchId]!.p2Score).toBe(0);
      expect(f1.data.matchStates[m1.matchId]!.isForfeit).toBe(true);
      expect(f1.data.matchStates[m1.matchId]!.activeBouts).toHaveLength(0);

      // Verify Glicko skill delta was SKIPPED (FIDE walkover semantics!)
      const afterP1Glicko = f1.data.players.find((p) => p.playerId === m1.p1Id)!.glickoRating;
      const afterP2Glicko = f1.data.players.find((p) => p.playerId === m1.p2Id)!.glickoRating;
      expect(afterP1Glicko).toBe(beforeP1Glicko);
      expect(afterP2Glicko).toBe(beforeP2Glicko);

      // Double forfeit (BOTH absent, dropAbsentPlayer: false) -> 0:0, both 0-1, neither dropped!
      const f2 = await apiJson<{
        ok: true;
        droppedPlayerIds: string[];
        swissStandings: TournamentDetailResponse['swissStandings'];
        matchStates: TournamentDetailResponse['matchStates'];
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/matches/${m2.matchId}/forfeit`, {
        token: org.token,
        body: { absentSide: 'BOTH', dropAbsentPlayer: false, reason: 'Both missed call' },
      });
      expect(f2.status).toBe(200);
      expect(f2.data.droppedPlayerIds).toEqual([]);
      expect(f2.data.matchStates[m2.matchId]!.status).toBe('COMPLETED');
      expect(f2.data.matchStates[m2.matchId]!.winnerId).toBeNull();
      const sM2P1 = f2.data.swissStandings.find((s) => s.playerId === m2.p1Id)!;
      const sM2P2 = f2.data.swissStandings.find((s) => s.playerId === m2.p2Id)!;
      expect(sM2P1.wins).toBe(0);
      expect(sM2P1.losses).toBe(1);
      expect(sM2P2.wins).toBe(0);
      expect(sM2P2.losses).toBe(1);

      // Finish m3 normally -> auto-pairs Round 2, and dropped m1.p2Id MUST NOT appear in Round 2!
      const rec3 = await apiJson<{ ok: boolean; currentSwissRound: number }>(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/swiss/record`,
        {
          token: org.token,
          body: { matchId: m3.matchId, winnerId: m3.p1Id, p1Score: 4, p2Score: 1 },
        },
      );
      expect(rec3.status).toBe(200);
      expect(rec3.data.currentSwissRound).toBe(2);

      const afterR2 = await apiJson<TournamentDetailResponse>(
        baseUrl,
        'GET',
        `/api/tournaments/${tId}`,
        { token: org.token },
      );
      const r2Players = afterR2.data.swissRounds[1]!.pairings.flatMap((p) =>
        p.p2Id ? [p.p1Id, p.p2Id] : [p.p1Id],
      );
      expect(r2Players).not.toContain(m1.p2Id);

      // --- B. Round-Robin Forfeit ---
      const rrDetail = await createDemoTournament(baseUrl, org.token, {
        name: 'RR Forfeit Cup',
        playerCount: 4,
        entryStage: 'ROUND_ROBIN',
        swissRounds: 3,
        topCutConfig: {
          format: 'SINGLE_ELIM',
          upperCount: 4,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'POINT_PLUS_ONE',
        },
      });
      const rrM1 = rrDetail.roundRobinRounds[0]!.pairings[0]!;
      const rrF = await apiJson<{
        ok: true;
        isForfeit: true;
        roundRobinResults: TournamentDetailResponse['roundRobinResults'];
      }>(
        baseUrl,
        'POST',
        `/api/tournaments/${rrDetail.tournament.id}/matches/${rrM1.matchId}/forfeit`,
        { token: org.token, body: { absentSide: 'P1', dropAbsentPlayer: false } },
      );
      expect(rrF.status).toBe(200);
      expect(rrF.data.roundRobinResults[0]!.isForfeit).toBe(true);
      expect(rrF.data.roundRobinResults[0]!.winnerId).toBe(rrM1.p2Id);
      expect(rrF.data.roundRobinResults[0]!.p2Points).toBe(4);

      // --- C. Timed Ranked Forfeit ---
      const trDetail = await createDemoTournament(baseUrl, org.token, {
        name: 'Timed Ranked Forfeit Cup',
        playerCount: 6,
        entryStage: 'TIMED_RANKED_TO_TOPCUT',
        swissRounds: 1,
        topCutConfig: {
          format: 'SINGLE_ELIM',
          upperCount: 4,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'POINT_PLUS_ONE',
        },
      });
      const trId = trDetail.tournament.id;
      for (const p of trDetail.players.slice(0, 2)) {
        await apiJson(baseUrl, 'POST', `/api/tournaments/${trId}/ranked/queue`, {
          token: org.token,
          body: { playerId: p.playerId, status: 'QUEUED' },
        });
      }
      const mmRes = await apiJson<{
        assignments: Array<{ matchId: string; p1Id: string; p2Id: string }>;
      }>(baseUrl, 'POST', `/api/tournaments/${trId}/ranked/matchmake`, {
        token: org.token,
        body: {},
      });
      expect(mmRes.status).toBe(200);
      const trMatch = mmRes.data.assignments[0]!;
      const trForfeit = await apiJson<{
        ok: true;
        droppedPlayerIds: string[];
        timedRankedQueue: TournamentDetailResponse['timedRankedQueue'];
      }>(baseUrl, 'POST', `/api/tournaments/${trId}/matches/${trMatch.matchId}/forfeit`, {
        token: org.token,
        body: { absentSide: 'P2', dropAbsentPlayer: true },
      });
      expect(trForfeit.status).toBe(200);
      expect(trForfeit.data.droppedPlayerIds).toEqual([trMatch.p2Id]);
      expect(trForfeit.data.timedRankedQueue[trMatch.p2Id]!.status).toBe('DROPPED');
      expect(trForfeit.data.timedRankedQueue[trMatch.p1Id]!.status).toBe('IDLE');

      // --- D. Target-7 Top Cut Forfeit (awards 0:7!) ---
      const tcDetail = await createDemoTournament(baseUrl, org.token, {
        name: 'TopCut Target-7 Forfeit Cup',
        playerCount: 8,
        swissRounds: 1,
        matchFormat: '3ON3_4_7',
      });
      const tcId = tcDetail.tournament.id;
      for (const p of tcDetail.swissRounds[0]!.pairings) {
        if (p.isBye || !p.p2Id) continue;
        await apiJson(baseUrl, 'POST', `/api/tournaments/${tcId}/swiss/record`, {
          token: org.token,
          body: { matchId: p.matchId, winnerId: p.p1Id, p1Score: 4, p2Score: 2 },
        });
      }
      await apiJson(baseUrl, 'POST', `/api/tournaments/${tcId}/phase/advance-to-topcut`, {
        token: org.token,
        body: {},
      });
      await apiJson(baseUrl, 'POST', `/api/tournaments/${tcId}/phase/lock-topcut-decks`, {
        token: org.token,
      });

      const tcForfeit = await apiJson<{
        ok: true;
        matchStates: TournamentDetailResponse['matchStates'];
        topCutBracket: NonNullable<TournamentDetailResponse['topCutBracket']>;
      }>(baseUrl, 'POST', `/api/tournaments/${tcId}/matches/US1/forfeit`, {
        token: org.token,
        body: { absentSide: 'P1', reason: 'Late to Top Cut' },
      });
      expect(tcForfeit.status).toBe(200);
      expect(tcForfeit.data.matchStates['US1']!.p1Score).toBe(0);
      expect(tcForfeit.data.matchStates['US1']!.p2Score).toBe(7); // Target-7 Top Cut!
      expect(tcForfeit.data.topCutBracket.matches['US1']!.isForfeit).toBe(true);
      expect(tcForfeit.data.topCutBracket.matches['US1']!.winnerId).toBe(
        tcForfeit.data.topCutBracket.matches['US1']!.p2Id,
      );
    } finally {
      await built.app.close();
    }
  });

  it('3. edits completed scores on past Swiss rounds and Top Cut with 409 CASCADE_RESET_REQUIRED confirmation, plus reversible Swiss & Top Cut rollbacks, bracket slot swaps, and SQLite cold-restart persistence of opsAuditLog', async () => {
    const dbPath = path.join(rootTempDir, 'v9-ops-recovery.sqlite');
    let built: BuiltArenaApp = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    let baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    let savedTournamentId = '';
    let expectedAuditCount = 0;

    try {
      const org = await loginEmailUser(baseUrl, 'org.ops@example.com');
      const outsider = await loginEmailUser(baseUrl, 'outsider.ops@example.com');

      const detail = await createDemoTournament(baseUrl, org.token, {
        name: 'v9 Reversible Ops Championship',
        playerCount: 8,
        swissRounds: 2,
        matchFormat: '3ON3_4_7',
      });
      const tId = detail.tournament.id;
      savedTournamentId = tId;

      // Guardrail: cannot roll back Swiss Round 1
      const rbR1 = await apiJson<{ error: string }>(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/swiss/rollback-round`,
        { token: org.token, body: {} },
      );
      expect(rbR1.status).toBe(409);
      expect(rbR1.data.error).toBe('CANNOT_ROLLBACK_ROUND_1');

      // Complete Swiss Round 1 (first match as forfeit so we test editing walkover -> real score)
      const r1Pairings = detail.swissRounds[0]!.pairings.filter((p) => !p.isBye && p.p2Id);
      const r1m1 = r1Pairings[0]!;
      await apiJson(baseUrl, 'POST', `/api/tournaments/${tId}/matches/${r1m1.matchId}/forfeit`, {
        token: org.token,
        body: { absentSide: 'P2', dropAbsentPlayer: false, reason: 'Temporary W.O.' },
      });
      for (const p of r1Pairings.slice(1)) {
        const res = await apiJson(baseUrl, 'POST', `/api/tournaments/${tId}/swiss/record`, {
          token: org.token,
          body: { matchId: p.matchId, winnerId: p.p1Id, p1Score: 4, p2Score: 1 },
        });
        expect(res.status).toBe(200);
      }

      // Now in Swiss Round 2! Edit PAST Round 1 match r1m1 (flip winner from P1 W.O. -> P2 4:2)!
      const badScore = await apiJson<{ error: string }>(
        baseUrl,
        'PATCH',
        `/api/tournaments/${tId}/matches/${r1m1.matchId}/score`,
        {
          token: org.token,
          body: { winnerId: r1m1.p2Id, p1Score: 2, p2Score: 3 },
        },
      );
      expect(badScore.status).toBe(400);
      expect(badScore.data.error).toBe('TARGET_NOT_REACHED');

      const forbiddenEdit = await apiJson<{ error: string }>(
        baseUrl,
        'PATCH',
        `/api/tournaments/${tId}/matches/${r1m1.matchId}/score`,
        {
          token: outsider.token,
          body: { winnerId: r1m1.p2Id, p1Score: 2, p2Score: 4 },
        },
      );
      expect(forbiddenEdit.status).toBe(403);

      const editPastR1 = await apiJson<{
        ok: true;
        cascadedResetMatchIds: string[];
        auditEntry: OpsAuditEntry;
        swissRounds: TournamentDetailResponse['swissRounds'];
        swissStandings: TournamentDetailResponse['swissStandings'];
        matchStates: TournamentDetailResponse['matchStates'];
      }>(baseUrl, 'PATCH', `/api/tournaments/${tId}/matches/${r1m1.matchId}/score`, {
        token: org.token,
        body: {
          winnerId: r1m1.p2Id,
          p1Score: 2,
          p2Score: 4,
          reason: 'Player arrived on time and played',
        },
      });
      expect(editPastR1.status).toBe(200);
      expect(editPastR1.data.cascadedResetMatchIds).toEqual([]);
      expect(editPastR1.data.auditEntry.type).toBe('SCORE_EDITED');
      const updatedR1Res = editPastR1.data.swissRounds[0]!.results.find(
        (r) => r.matchId === r1m1.matchId,
      )!;
      expect(updatedR1Res.winnerId).toBe(r1m1.p2Id);
      expect(updatedR1Res.isForfeit).toBeUndefined();
      expect(editPastR1.data.matchStates[r1m1.matchId]!.isForfeit).toBeUndefined();
      // Standings recomputed: P2 now has 1 win, P1 has 0 wins!
      expect(
        editPastR1.data.swissStandings.find((s) => s.playerId === r1m1.p2Id)!.wins,
      ).toBe(1);
      expect(
        editPastR1.data.swissStandings.find((s) => s.playerId === r1m1.p1Id)!.wins,
      ).toBe(0);

      // Record 1 result in Round 2, then test Swiss Round Rollback 409 confirmation & confirmed rollback
      const r2Pairings = editPastR1.data.swissRounds[1]!.pairings.filter((p) => !p.isBye && p.p2Id);
      await apiJson(baseUrl, 'POST', `/api/tournaments/${tId}/swiss/record`, {
        token: org.token,
        body: {
          matchId: r2Pairings[0]!.matchId,
          winnerId: r2Pairings[0]!.p1Id,
          p1Score: 4,
          p2Score: 0,
        },
      });

      const rbNeedsConfirm = await apiJson<{
        error: string;
        details: { currentRound: number; targetRound: number; discardedResultCount: number };
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/swiss/rollback-round`, {
        token: org.token,
        body: {},
      });
      expect(rbNeedsConfirm.status).toBe(409);
      expect(rbNeedsConfirm.data.error).toBe('CONFIRM_ROLLBACK_REQUIRED');
      expect(rbNeedsConfirm.data.details).toEqual({
        currentRound: 2,
        targetRound: 1,
        discardedResultCount: 1,
      });

      const rbConfirmed = await apiJson<{
        ok: true;
        rolledBackFromRound: number;
        currentSwissRound: number;
        discardedResultCount: number;
        auditEntry: OpsAuditEntry;
        swissRounds: TournamentDetailResponse['swissRounds'];
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/swiss/rollback-round`, {
        token: org.token,
        body: { confirm: true, reason: 'Re-pair Round 2 after R1 fix' },
      });
      expect(rbConfirmed.status).toBe(200);
      expect(rbConfirmed.data.rolledBackFromRound).toBe(2);
      expect(rbConfirmed.data.currentSwissRound).toBe(1);
      expect(rbConfirmed.data.discardedResultCount).toBe(1);
      expect(rbConfirmed.data.auditEntry.type).toBe('SWISS_ROUND_ROLLED_BACK');
      expect(rbConfirmed.data.swissRounds).toHaveLength(1);
      expect(rbConfirmed.data.swissRounds[0]!.status).toBe('IN_PROGRESS');

      // Re-advance to Round 2 cleanly, finish Round 2, advance to Top Cut & lock decks!
      const advR2 = await apiJson<{ ok: true; currentSwissRound: number }>(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/swiss/advance`,
        { token: org.token, body: {} },
      );
      expect(advR2.status).toBe(200);
      expect(advR2.data.currentSwissRound).toBe(2);

      const d2 = await apiJson<TournamentDetailResponse>(
        baseUrl,
        'GET',
        `/api/tournaments/${tId}`,
        { token: org.token },
      );
      for (const p of d2.data.swissRounds[1]!.pairings) {
        if (p.isBye || !p.p2Id) continue;
        await apiJson(baseUrl, 'POST', `/api/tournaments/${tId}/swiss/record`, {
          token: org.token,
          body: { matchId: p.matchId, winnerId: p.p1Id, p1Score: 4, p2Score: 1 },
        });
      }

      const toTopCut = await apiJson(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/phase/advance-to-topcut`,
        { token: org.token, body: {} },
      );
      expect(toTopCut.status).toBe(200);

      // Calling swiss/rollback-round while in Top Cut -> 409 ROLLBACK_TOPCUT_FIRST
      const swissRbInTopCut = await apiJson<{ error: string }>(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/swiss/rollback-round`,
        { token: org.token, body: { confirm: true } },
      );
      expect(swissRbInTopCut.status).toBe(409);
      expect(swissRbInTopCut.data.error).toBe('ROLLBACK_TOPCUT_FIRST');

      const lockDecks = await apiJson(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/phase/lock-topcut-decks`,
        { token: org.token },
      );
      expect(lockDecks.status).toBe(200);

      // Complete US1, US2, UF (Target-7 Top Cut scores!)
      const tcState = await apiJson<TournamentDetailResponse>(
        baseUrl,
        'GET',
        `/api/tournaments/${tId}`,
        { token: org.token },
      );
      const us1 = tcState.data.topCutBracket!.matches['US1']!;
      const us2 = tcState.data.topCutBracket!.matches['US2']!;

      await apiJson(baseUrl, 'PATCH', `/api/tournaments/${tId}/matches/US1/score`, {
        token: org.token,
        body: { winnerId: us1.p1Id, p1Score: 7, p2Score: 3 },
      });
      await apiJson(baseUrl, 'PATCH', `/api/tournaments/${tId}/matches/US2/score`, {
        token: org.token,
        body: { winnerId: us2.p1Id, p1Score: 7, p2Score: 4 },
      });
      await apiJson(baseUrl, 'PATCH', `/api/tournaments/${tId}/matches/UF/score`, {
        token: org.token,
        body: { winnerId: us1.p1Id, p1Score: 7, p2Score: 5 },
      });

      // Top Cut score edit on US1 (flip winner to us1.p2Id) -> 409 CASCADE_RESET_REQUIRED (UF completed!)
      const tcCascadeGuard = await apiJson<{
        error: string;
        details: { affectedMatchIds: string[]; affectedCount: number };
      }>(baseUrl, 'PATCH', `/api/tournaments/${tId}/matches/US1/score`, {
        token: org.token,
        body: { winnerId: us1.p2Id, p1Score: 5, p2Score: 7 },
      });
      expect(tcCascadeGuard.status).toBe(409);
      expect(tcCascadeGuard.data.error).toBe('CASCADE_RESET_REQUIRED');
      expect(tcCascadeGuard.data.details).toEqual({
        affectedMatchIds: ['UF'],
        affectedCount: 1,
      });

      // Confirm cascade reset -> UF reset cleanly to READY (us1.p2Id vs us2.p1Id)!
      const tcEditOk = await apiJson<{
        ok: true;
        cascadedResetMatchIds: string[];
        topCutBracket: NonNullable<TournamentDetailResponse['topCutBracket']>;
      }>(baseUrl, 'PATCH', `/api/tournaments/${tId}/matches/US1/score`, {
        token: org.token,
        body: {
          winnerId: us1.p2Id,
          p1Score: 5,
          p2Score: 7,
          confirmCascadeReset: true,
          reason: 'Score sheet inverted',
        },
      });
      expect(tcEditOk.status).toBe(200);
      expect(tcEditOk.data.cascadedResetMatchIds).toEqual(['UF']);
      expect(tcEditOk.data.topCutBracket.matches['UF']!.status).toBe('READY');
      expect(tcEditOk.data.topCutBracket.matches['UF']!.p1Id).toBe(us1.p2Id);
      expect(tcEditOk.data.topCutBracket.matches['UF']!.p2Id).toBe(us2.p1Id);

      // Bracket slot swap with cascade guard (US1 is COMPLETED, LR1-1 is READY)
      const swapGuard = await apiJson<{
        error: string;
        details: { affectedMatchIds: string[]; affectedCount: number };
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/bracket/swap-slots`, {
        token: org.token,
        body: {
          from: { matchId: 'US1', side: 'P2' },
          to: { matchId: 'LR1-1', side: 'P1' },
        },
      });
      expect(swapGuard.status).toBe(409);
      expect(swapGuard.data.error).toBe('CASCADE_RESET_REQUIRED');
      expect(swapGuard.data.details.affectedMatchIds).toContain('US1');

      const swapOk = await apiJson<{
        ok: true;
        swapped: { from: { matchId: string; side: string }; to: { matchId: string; side: string } };
        cascadedResetMatchIds: string[];
        auditEntry: OpsAuditEntry;
        topCutBracket: NonNullable<TournamentDetailResponse['topCutBracket']>;
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/bracket/swap-slots`, {
        token: org.token,
        body: {
          from: { matchId: 'US1', side: 'P2' },
          to: { matchId: 'LR1-1', side: 'P1' },
          confirmCascadeReset: true,
          reason: 'Seed tiebreak adjustment',
        },
      });
      expect(swapOk.status).toBe(200);
      expect(swapOk.data.auditEntry.type).toBe('BRACKET_SLOTS_SWAPPED');
      expect(swapOk.data.topCutBracket.matches['US1']!.p2ShieldState).toBe('ACTIVE');
      expect(swapOk.data.topCutBracket.matches['LR1-1']!.p1ShieldState).toBe('CONSUMED');

      // Top Cut -> Swiss Rollback (US2 is still completed -> requires confirm!)
      const tcRbGuard = await apiJson<{
        error: string;
        details: { discardedTopCutMatches: number };
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/topcut/rollback-to-swiss`, {
        token: org.token,
        body: {},
      });
      expect(tcRbGuard.status).toBe(409);
      expect(tcRbGuard.data.error).toBe('CONFIRM_ROLLBACK_REQUIRED');
      expect(tcRbGuard.data.details.discardedTopCutMatches).toBe(1);

      const tcRbOk = await apiJson<{
        ok: true;
        currentSwissRound: number;
        discardedTopCutMatches: number;
        auditEntry: OpsAuditEntry;
        tournament: TournamentDetailResponse['tournament'];
        topCutBracket: TournamentDetailResponse['topCutBracket'];
        opsAuditLog: OpsAuditEntry[];
      }>(baseUrl, 'POST', `/api/tournaments/${tId}/topcut/rollback-to-swiss`, {
        token: org.token,
        body: { confirm: true, reason: 'Need to review final Swiss table' },
      });
      expect(tcRbOk.status).toBe(200);
      expect(tcRbOk.data.currentSwissRound).toBe(2);
      expect(tcRbOk.data.discardedTopCutMatches).toBe(1);
      expect(tcRbOk.data.topCutBracket).toBeNull();
      expect(tcRbOk.data.tournament.status).toBe('SWISS');
      expect(tcRbOk.data.auditEntry.type).toBe('TOPCUT_ROLLED_BACK');

      // Verify all 5 audit event types are present in opsAuditLog!
      const auditTypes = new Set(tcRbOk.data.opsAuditLog.map((e) => e.type));
      expect(auditTypes.has('MATCH_FORFEIT')).toBe(true);
      expect(auditTypes.has('SCORE_EDITED')).toBe(true);
      expect(auditTypes.has('SWISS_ROUND_ROLLED_BACK')).toBe(true);
      expect(auditTypes.has('BRACKET_SLOTS_SWAPPED')).toBe(true);
      expect(auditTypes.has('TOPCUT_ROLLED_BACK')).toBe(true);
      expectedAuditCount = tcRbOk.data.opsAuditLog.length;

      // Round-trip verification: can re-advance to Top Cut & lock decks cleanly after rollback!
      const reAdvance = await apiJson(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/phase/advance-to-topcut`,
        { token: org.token, body: {} },
      );
      expect(reAdvance.status).toBe(200);
      const reLock = await apiJson(
        baseUrl,
        'POST',
        `/api/tournaments/${tId}/phase/lock-topcut-decks`,
        { token: org.token },
      );
      expect(reLock.status).toBe(200);
    } finally {
      await built.app.close();
    }

    // Cold restart from SQLite WAL -> opsAuditLog survives intact!
    built = await buildApp({
      sqlitePath: dbPath,
      legacyJsonPath: null,
      webDistDir: null,
      logger: false,
    });
    baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const restartedDetail = await apiJson<TournamentDetailResponse>(
        baseUrl,
        'GET',
        `/api/tournaments/${savedTournamentId}`,
      );
      expect(restartedDetail.status).toBe(200);
      expect(restartedDetail.data.opsAuditLog).toHaveLength(expectedAuditCount);
      expect(restartedDetail.data.opsAuditLog.map((e) => e.type)).toEqual(
        expect.arrayContaining([
          'MATCH_FORFEIT',
          'SCORE_EDITED',
          'SWISS_ROUND_ROLLED_BACK',
          'BRACKET_SLOTS_SWAPPED',
          'TOPCUT_ROLLED_BACK',
        ]),
      );
    } finally {
      await built.app.close();
    }
  });

  it('4. enforces self-match COI on forfeit/score-edit, edits completed RR & TimedRanked scores, and preserves real-email primary in reverse WeChat->Email link claim', async () => {
    const built = await buildApp({ inMemory: true, webDistDir: null, logger: false });
    const baseUrl = await built.app.listen({ port: 0, host: '127.0.0.1' });

    try {
      // A. Reverse link flow: WeChat generates code -> real-email claims code -> real-email STILL survives!
      const realEmail = await loginEmailUser(baseUrl, 'reverse.real@example.com');
      const wxUser = await loginWechatUser(baseUrl, 'wx-reverse-999', 'WX Reverse');

      const wxCodeRes = await apiJson<{ ok: true; code: string }>(
        baseUrl,
        'POST',
        '/api/auth/link/code',
        { token: wxUser.token },
      );
      expect(wxCodeRes.status).toBe(200);

      const revClaim = await apiJson<{
        ok: true;
        user: AuthUserDto;
        mergedFromBladerId: string;
        unified: true;
      }>(baseUrl, 'POST', '/api/auth/link/claim', {
        token: realEmail.token,
        body: { code: wxCodeRes.data.code },
      });
      expect(revClaim.status).toBe(200);
      expect(revClaim.data.unified).toBe(true);
      expect(revClaim.data.user.bladerId).toBe(realEmail.user.bladerId);
      expect(revClaim.data.mergedFromBladerId).toBe(wxUser.user.bladerId);
      expect(revClaim.data.user.hasWechatBound).toBe(true);

      // B. Self-match COI check on /forfeit and /score: player-organizer cannot forfeit or score-edit their own match!
      const playerJudge = await loginEmailUser(baseUrl, 'coi.judge@example.com');
      const openEv = await apiJson<{ tournament: { id: string; joinCode: string } }>(
        baseUrl,
        'POST',
        '/api/tournaments',
        {
          token: playerJudge.token,
          body: {
            name: 'COI Forfeit Check Event',
            city: 'Hong Kong',
            countryCode: 'HK',
            timezone: 'Asia/Hong_Kong',
            lat: 22.3193,
            lng: 114.1694,
            visibility: 'PRIVATE_INVITE_ONLY',
            startMode: 'REGISTRATION_OPEN',
            seatCap: 8,
            swissRounds: 2,
            stadiumCount: 2,
            entryStage: 'SWISS_TO_TOPCUT',
            matchFormat: '3ON3_4_7',
            topCutConfig: {
              format: 'SINGLE_ELIM',
              upperCount: 4,
              lowerCount: 0,
              grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
              advantageType: 'POINT_PLUS_ONE',
            },
          },
        },
      );
      expect(openEv.status).toBe(201);
      const coiTid = openEv.data.tournament.id;
      const coiCode = openEv.data.tournament.joinCode;

      // Player-organizer registers themselves + 3 walk-ins
      const regSelf = await apiJson<{ ok: true; playerId: string }>(
        baseUrl,
        'POST',
        `/api/join/${coiCode}/register`,
        { token: playerJudge.token, body: { displayName: 'SelfJudge' } },
      );
      expect(regSelf.status).toBe(201);
      const selfPid = regSelf.data.playerId;

      const pasteRes = await apiJson<{ ok: true }>(
        baseUrl,
        'POST',
        `/api/tournaments/${coiTid}/roster/bulk-paste`,
        { token: playerJudge.token, body: { rawText: 'RivalA\nRivalB\nRivalC' } },
      );
      expect(pasteRes.status).toBe(200);

      const startRes = await apiJson<{ ok: true }>(
        baseUrl,
        'POST',
        `/api/tournaments/${coiTid}/start-swiss`,
        { token: playerJudge.token, body: {} },
      );
      expect(startRes.status).toBe(200);

      const coiDetail = await apiJson<TournamentDetailResponse>(
        baseUrl,
        'GET',
        `/api/tournaments/${coiTid}`,
        { token: playerJudge.token },
      );
      const selfMatch = coiDetail.data.swissRounds[0]!.pairings.find(
        (p) => p.p1Id === selfPid || p.p2Id === selfPid,
      )!;
      expect(selfMatch).toBeDefined();

      const coiForfeit = await apiJson<{ error: string }>(
        baseUrl,
        'POST',
        `/api/tournaments/${coiTid}/matches/${selfMatch.matchId}/forfeit`,
        { token: playerJudge.token, body: { absentSide: 'P2' } },
      );
      expect(coiForfeit.status).toBe(403);
      expect(coiForfeit.data.error).toBe('REFEREE_CONFLICT_SELF_MATCH');

      const coiScoreEdit = await apiJson<{ error: string }>(
        baseUrl,
        'PATCH',
        `/api/tournaments/${coiTid}/matches/${selfMatch.matchId}/score`,
        {
          token: playerJudge.token,
          body: { winnerId: selfMatch.p1Id, p1Score: 4, p2Score: 0 },
        },
      );
      expect(coiScoreEdit.status).toBe(403);
      expect(coiScoreEdit.data.error).toBe('REFEREE_CONFLICT_SELF_MATCH');

      // C. Edit completed Round Robin & Timed Ranked scores via PATCH /score
      const rrDetail = await createDemoTournament(baseUrl, realEmail.token, {
        name: 'RR Score Edit Cup',
        playerCount: 4,
        entryStage: 'ROUND_ROBIN',
        swissRounds: 3,
        topCutConfig: {
          format: 'SINGLE_ELIM',
          upperCount: 4,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'POINT_PLUS_ONE',
        },
      });
      const rrM1 = rrDetail.roundRobinRounds[0]!.pairings[0]!;
      await apiJson(
        baseUrl,
        'POST',
        `/api/tournaments/${rrDetail.tournament.id}/round-robin/record`,
        {
          token: realEmail.token,
          body: { matchId: rrM1.matchId, winnerId: rrM1.p1Id, p1Score: 4, p2Score: 1 },
        },
      );
      const rrEdit = await apiJson<{
        ok: true;
        roundRobinStandings: TournamentDetailResponse['roundRobinStandings'];
      }>(
        baseUrl,
        'PATCH',
        `/api/tournaments/${rrDetail.tournament.id}/matches/${rrM1.matchId}/score`,
        {
          token: realEmail.token,
          body: { winnerId: rrM1.p2Id, p1Score: 2, p2Score: 4, reason: 'Corrected RR winner' },
        },
      );
      expect(rrEdit.status).toBe(200);
      expect(rrEdit.data.roundRobinStandings.find((s) => s.playerId === rrM1.p2Id)!.wins).toBe(1);
      expect(rrEdit.data.roundRobinStandings.find((s) => s.playerId === rrM1.p1Id)!.wins).toBe(0);

      const trDetail = await createDemoTournament(baseUrl, realEmail.token, {
        name: 'Timed Ranked Score Edit Cup',
        playerCount: 6,
        entryStage: 'TIMED_RANKED_TO_TOPCUT',
        swissRounds: 1,
        topCutConfig: {
          format: 'SINGLE_ELIM',
          upperCount: 4,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'POINT_PLUS_ONE',
        },
      });
      const trId = trDetail.tournament.id;
      for (const p of trDetail.players.slice(0, 2)) {
        await apiJson(baseUrl, 'POST', `/api/tournaments/${trId}/ranked/queue`, {
          token: realEmail.token,
          body: { playerId: p.playerId, status: 'QUEUED' },
        });
      }
      const mmRes = await apiJson<{
        assignments: Array<{ matchId: string; p1Id: string; p2Id: string }>;
      }>(baseUrl, 'POST', `/api/tournaments/${trId}/ranked/matchmake`, {
        token: realEmail.token,
        body: {},
      });
      const trM = mmRes.data.assignments[0]!;
      await apiJson(baseUrl, 'POST', `/api/tournaments/${trId}/ranked/record`, {
        token: realEmail.token,
        body: { matchId: trM.matchId, winnerId: trM.p1Id, p1Score: 4, p2Score: 0 },
      });
      const trEdit = await apiJson<{
        ok: true;
        timedRankedStandings: TournamentDetailResponse['timedRankedStandings'];
      }>(baseUrl, 'PATCH', `/api/tournaments/${trId}/matches/${trM.matchId}/score`, {
        token: realEmail.token,
        body: { winnerId: trM.p2Id, p1Score: 1, p2Score: 4, reason: 'Flipped ranked result' },
      });
      expect(trEdit.status).toBe(200);
      const p2Ranked = trEdit.data.timedRankedStandings.find((s) => s.playerId === trM.p2Id)!;
      const p1Ranked = trEdit.data.timedRankedStandings.find((s) => s.playerId === trM.p1Id)!;
      expect(p2Ranked.rating).toBeGreaterThan(1500);
      expect(p1Ranked.rating).toBeLessThan(1500);
    } finally {
      await built.app.close();
    }
  });
});
