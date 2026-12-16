import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';
import { AuthRuntimeStore, sanitizeReturnTo } from '../auth.js';
import { JsonFileArenaRepository } from '../repository.js';

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] ?? '';
}

function assertValidPng1200x630(buf: Buffer): { width: number; height: number; byteLength: number } {
  expect(buf.byteLength).toBeGreaterThan(5_000);
  expect(buf.byteLength).toBeLessThan(400_000);
  // PNG 8-byte signature: 89 50 4E 47 0D 0A 1A 0A
  expect(buf[0]).toBe(0x89);
  expect(buf[1]).toBe(0x50);
  expect(buf[2]).toBe(0x4e);
  expect(buf[3]).toBe(0x47);
  expect(buf[4]).toBe(0x0d);
  expect(buf[5]).toBe(0x0a);
  expect(buf[6]).toBe(0x1a);
  expect(buf[7]).toBe(0x0a);
  // IHDR chunk width/height at offsets 16..23
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  expect(width).toBe(1200);
  expect(height).toBe(630);
  return { width, height, byteLength: buf.byteLength };
}

describe('Beyblade X Arena v6 Pre-Launch Hardening, PNG Open Graph & CSV Export', () => {
  let built: BuiltArenaApp;
  let baseUrl: string;
  let tempDir: string;
  let tempStorePath: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-v6-test-'));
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
    options: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
  ): Promise<{ status: number; data: T; headers: Headers }> {
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.cookie) headers['Cookie'] = options.cookie;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = (await res.json()) as T;
    return { status: res.status, data, headers: res.headers };
  }

  async function loginViaDemo(handle = 'benj_hk'): Promise<{
    cookie: string;
    user: { bladerId: string; handle: string; displayName: string };
  }> {
    const res = await apiReq<{
      ok: boolean;
      user: { bladerId: string; handle: string; displayName: string };
    }>('POST', '/api/auth/demo-login', { body: { handle } });
    expect(res.status).toBe(200);
    return {
      cookie: extractCookiePair(res.headers.get('set-cookie')),
      user: res.data.user,
    };
  }

  async function loginViaOtp(
    email: string,
    handle: string,
    displayName: string,
  ): Promise<{
    cookie: string;
    user: { bladerId: string; handle: string; displayName: string };
  }> {
    const reqRes = await apiReq<{ devOtpPreview?: string }>('POST', '/api/auth/otp/request', {
      body: { email },
    });
    expect(reqRes.status).toBe(200);
    expect(reqRes.data.devOtpPreview).toMatch(/^\d{6}$/);
    const verifyRes = await apiReq<{
      ok: boolean;
      user: { bladerId: string; handle: string; displayName: string };
    }>('POST', '/api/auth/otp/verify', {
      body: { email, code: reqRes.data.devOtpPreview, handle, displayName },
    });
    expect(verifyRes.status).toBe(200);
    return {
      cookie: extractCookiePair(verifyRes.headers.get('set-cookie')),
      user: verifyRes.data.user,
    };
  }

  it('30. rejects zero-width/invisible names (400), skips invisible lines in bulk-paste, and disambiguates duplicate names on /join/:code', async () => {
    const invisibleName = '   \u200B\u200B   ';

    // 1. OTP verify rejects zero-width displayName
    const otpReq = await apiReq<{ devOtpPreview: string }>('POST', '/api/auth/otp/request', {
      body: { email: 'v6-zw-test@example.com' },
    });
    expect(otpReq.status).toBe(200);
    const badOtpVerify = await apiReq<{ error: string }>('POST', '/api/auth/otp/verify', {
      body: {
        email: 'v6-zw-test@example.com',
        code: otpReq.data.devOtpPreview,
        handle: 'v6_zw_user',
        displayName: invisibleName,
      },
    });
    expect(badOtpVerify.status).toBe(400);
    expect(badOtpVerify.data.error).toBe('INVALID_DISPLAY_NAME');

    // 2. Profile update, Tournament creation, Club creation, and Discussion reject invisible-only text
    const benj = await loginViaDemo('benj_hk');

    const badProfile = await apiReq<{ error: string }>('PATCH', '/api/auth/profile', {
      cookie: benj.cookie,
      body: { displayName: '\u200B\uFEFF \u2060' },
    });
    expect(badProfile.status).toBe(400);
    expect(badProfile.data.error).toBe('INVALID_DISPLAY_NAME');

    const badTournament = await apiReq<{ error: string }>('POST', '/api/tournaments', {
      cookie: benj.cookie,
      body: {
        name: invisibleName,
        city: 'Hong Kong',
        countryCode: 'HK',
        stadiumCount: 2,
        seatCap: 8,
        swissRounds: 2,
      },
    });
    expect(badTournament.status).toBe(400);
    expect(badTournament.data.error).toBe('INVALID_DISPLAY_NAME');

    const badClub = await apiReq<{ error: string }>('POST', '/api/clubs', {
      cookie: benj.cookie,
      body: {
        name: invisibleName,
        tag: 'ZWX',
        region: 'HK',
        city: 'Hong Kong',
        district: '旺角 Mong Kok',
        bio: 'Valid description text',
      },
    });
    expect(badClub.status).toBe(400);
    expect(badClub.data.error).toBe('INVALID_DISPLAY_NAME');

    const badDiscussion = await apiReq<{ error: string }>('POST', '/api/discussions', {
      cookie: benj.cookie,
      body: {
        targetType: 'TOURNAMENT',
        targetId: 'hk-mk-gp-35',
        body: '   \u200B\u200C\uFEFF   ',
      },
    });
    expect(badDiscussion.status).toBe(400);

    // 3. Create a REGISTRATION_OPEN tournament for bulk-paste & /join/:code disambiguation
    const created = await apiReq<{
      tournament: { id: string; joinCode: string };
    }>('POST', '/api/tournaments', {
      cookie: benj.cookie,
      body: {
        name: '旺角 v6 淨化與重名測試盃',
        city: 'Hong Kong',
        countryCode: 'HK',
        venueAddress: '旺角信和中心 2F',
        stadiumCount: 2,
        seatCap: 16,
        swissRounds: 3,
        startMode: 'REGISTRATION_OPEN',
        visibility: 'PRIVATE_INVITE_ONLY',
      },
    });
    expect(created.status).toBe(201);
    const tid = created.data.tournament.id;
    const joinCode = created.data.tournament.joinCode;

    // 4. Bulk paste skips invisible-only lines cleanly into skippedInvalid (ZERO ghost players)
    const pasteRes = await apiReq<{
      ok: boolean;
      addedPlayers: Array<{ name: string }>;
      skippedInvalid: string[];
    }>('POST', `/api/tournaments/${tid}/roster/bulk-paste`, {
      cookie: benj.cookie,
      body: {
        rawText: ['1. 阿軒', `2. ${invisibleName}`, '3. \uFEFF\u2060\u200B', '4. 小晴'].join('\n'),
      },
    });
    expect(pasteRes.status).toBe(200);
    expect(pasteRes.data.addedPlayers.length).toBe(2);
    expect(pasteRes.data.skippedInvalid.length).toBe(2);
    expect(pasteRes.data.addedPlayers.map((p) => p.name)).toEqual(['阿軒', '小晴']);

    const afterPasteDetail = await apiReq<{ players: Array<{ name: string }> }>(
      'GET',
      `/api/tournaments/${tid}`,
      { cookie: benj.cookie },
    );
    expect(afterPasteDetail.data.players.map((p) => p.name)).toEqual(['阿軒', '小晴']);

    // 5. /join/:code registration rejects invisible displayName and disambiguates duplicate names across accounts
    const userA = await loginViaOtp('v6-dup-a@example.com', 'v6_dup_a', '選手A');
    const userB = await loginViaOtp('v6-dup-b@example.com', 'v6_dup_b', '選手B');
    const userC = await loginViaOtp('v6-dup-c@example.com', 'v6_dup_c', '選手C');

    const badJoinName = await apiReq<{ error: string }>('POST', `/api/join/${joinCode}/register`, {
      cookie: userA.cookie,
      body: { displayName: invisibleName, reserveSeatWithoutDeck: true },
    });
    expect(badJoinName.status).toBe(400);
    expect(badJoinName.data.error).toBe('INVALID_DISPLAY_NAME');

    const regA = await apiReq<{
      ok: boolean;
      displayName: string;
    }>('POST', `/api/join/${joinCode}/register`, {
      cookie: userA.cookie,
      body: { displayName: '重複選手測試', reserveSeatWithoutDeck: true },
    });
    expect(regA.status).toBe(201);
    expect(regA.data.displayName).toBe('重複選手測試');

    const regB = await apiReq<{
      ok: boolean;
      displayName: string;
    }>('POST', `/api/join/${joinCode}/register`, {
      cookie: userB.cookie,
      body: { displayName: '重複選手測試', reserveSeatWithoutDeck: true },
    });
    expect(regB.status).toBe(201);
    expect(regB.data.displayName).toBe('重複選手測試 #2');

    const regC = await apiReq<{
      ok: boolean;
      displayName: string;
    }>('POST', `/api/join/${joinCode}/register`, {
      cookie: userC.cookie,
      body: { displayName: '重複選手測試', reserveSeatWithoutDeck: true },
    });
    expect(regC.status).toBe(201);
    expect(regC.data.displayName).toBe('重複選手測試 #3');
  });

  it('31. enforces session RBAC (401/403), @qa_player persona, closed-deck IDOR protection, inviteCode redaction, and HTTPS URL hygiene', async () => {
    // 1. Unauthenticated mutations return 401 AUTH_REQUIRED
    const unauthInvite = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-mk-gp-35/judges/invite',
      { body: { displayName: 'Evil Judge', assignedTables: 'ALL' } },
    );
    expect(unauthInvite.status).toBe(401);
    expect(unauthInvite.data.error).toBe('AUTH_REQUIRED');

    const unauthCreate = await apiReq<{ error: string }>('POST', '/api/tournaments', {
      body: { name: 'Unauth Event', city: 'HK', countryCode: 'HK' },
    });
    expect(unauthCreate.status).toBe(401);
    expect(unauthCreate.data.error).toBe('AUTH_REQUIRED');

    // 2. Pre-seeded @qa_player participant demo persona
    const qaPlayer = await loginViaDemo('qa_player');
    expect(qaPlayer.user.bladerId).toBe('bld_hk_qa_player');
    expect(qaPlayer.user.handle).toBe('qa_player');
    expect(qaPlayer.user.displayName).toBe('阿朗 Participant');

    const qaMyEvents = await apiReq<{
      registered: Array<{ tournament: { id: string } }>;
      managed: Array<{ tournament: { id: string } }>;
    }>('GET', '/api/me/tournaments', { cookie: qaPlayer.cookie });
    expect(qaMyEvents.status).toBe(200);
    const registeredIds = qaMyEvents.data.registered.map((e) => e.tournament.id);
    expect(registeredIds).toContain('hk-mk-gp-35');
    expect(registeredIds).toContain('hk-momo-s1-18');
    expect(qaMyEvents.data.managed.length).toBe(0);

    // 3. Create a live Swiss tournament (CLOSED_SWISS_OPEN_TOPCUT) owned by @benj_hk with an invited judge
    const benj = await loginViaDemo('benj_hk');
    const swissCreated = await apiReq<{
      tournament: { id: string };
      swissRounds: Array<{ pairings: Array<{ matchId: string; p1Id: string; p2Id: string | null }> }>;
    }>('POST', '/api/tournaments', {
      cookie: benj.cookie,
      body: {
        name: 'v6 RBAC & Closed Deck Test',
        city: 'Hong Kong',
        countryCode: 'HK',
        stadiumCount: 2,
        playerCount: 4,
        swissRounds: 2,
        deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
        startMode: 'IMMEDIATE_DEMO',
      },
    });
    expect(swissCreated.status).toBe(201);
    const tid = swissCreated.data.tournament.id;
    const m1 = swissCreated.data.swissRounds[0]!.pairings[0]!;

    const invited = await apiReq<{
      ok: boolean;
      judge: { judgeId: string; inviteCode?: string };
    }>('POST', `/api/tournaments/${tid}/judges/invite`, {
      cookie: benj.cookie,
      body: { displayName: 'Table 1 Helper', assignedTables: [1] },
    });
    expect(invited.status).toBe(201);
    expect(invited.data.judge.inviteCode).toBeTruthy();

    // Non-judge @qa_player calling /swiss/record and /judges/invite -> 403
    const forbiddenRecord = await apiReq<{ error: string }>(
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        cookie: qaPlayer.cookie,
        body: { matchId: m1.matchId, winnerId: m1.p1Id, p1Score: 4, p2Score: 1 },
      },
    );
    expect(forbiddenRecord.status).toBe(403);
    expect(forbiddenRecord.data.error).toBe('JUDGE_UNAUTHORIZED');

    const forbiddenInvite = await apiReq<{ error: string }>(
      'POST',
      `/api/tournaments/${tid}/judges/invite`,
      {
        cookie: qaPlayer.cookie,
        body: { displayName: 'Fake Judge', assignedTables: 'ALL' },
      },
    );
    expect(forbiddenInvite.status).toBe(403);

    // 4. Closed-deck IDOR fix + judge inviteCode redaction
    // 4a. Anonymous spectator spoofing ?viewerRole=ORGANIZER
    const anonDetail = await apiReq<{
      deckRegistrations: Array<{ playerId: string; phase1Snapshot: unknown; phase1Redacted: boolean }>;
      judges: Array<{ judgeId: string; inviteCode?: string }>;
    }>('GET', `/api/tournaments/${tid}?viewerRole=ORGANIZER&viewerPlayerId=${m1.p1Id}`);
    expect(anonDetail.status).toBe(200);
    expect(anonDetail.data.deckRegistrations.length).toBe(4);
    expect(anonDetail.data.deckRegistrations.every((d) => d.phase1Snapshot === null)).toBe(true);
    expect(anonDetail.data.deckRegistrations.every((d) => d.phase1Redacted === true)).toBe(true);
    expect(anonDetail.data.judges.every((j) => j.inviteCode === undefined)).toBe(true);

    // 4b. @qa_player spoofing ?viewerRole=ORGANIZER&viewerPlayerId=hk-mk-gp-35-p01 on hk-mk-gp-35
    const qaGpDetail = await apiReq<{
      deckRegistrations: Array<{ playerId: string; phase1Snapshot: unknown; phase1Redacted: boolean }>;
      judges: Array<{ judgeId: string; inviteCode?: string }>;
    }>(
      'GET',
      '/api/tournaments/hk-mk-gp-35?viewerRole=ORGANIZER&viewerPlayerId=hk-mk-gp-35-p01',
      { cookie: qaPlayer.cookie },
    );
    expect(qaGpDetail.status).toBe(200);
    const p01Deck = qaGpDetail.data.deckRegistrations.find((d) => d.playerId === 'hk-mk-gp-35-p01')!;
    const qaOwnDeck = qaGpDetail.data.deckRegistrations.find((d) => d.playerId === 'hk-mk-gp-35-p13')!;
    expect(p01Deck.phase1Snapshot).toBeNull();
    expect(p01Deck.phase1Redacted).toBe(true);
    expect(qaOwnDeck.phase1Snapshot).not.toBeNull();
    expect(qaOwnDeck.phase1Redacted).toBe(false);
    expect(qaGpDetail.data.judges.every((j) => j.inviteCode === undefined)).toBe(true);

    // 4c. Real organizer (@benj_hk) sees all Phase 1 decks AND assistant judge inviteCode
    const orgDetail = await apiReq<{
      deckRegistrations: Array<{ playerId: string; phase1Snapshot: unknown; phase1Redacted: boolean }>;
      judges: Array<{ judgeId: string; role: string; inviteCode?: string }>;
    }>('GET', `/api/tournaments/${tid}`, { cookie: benj.cookie });
    expect(orgDetail.status).toBe(200);
    expect(orgDetail.data.deckRegistrations.every((d) => d.phase1Snapshot !== null)).toBe(true);
    const assistant = orgDetail.data.judges.find((j) => j.role === 'ASSISTANT_JUDGE');
    expect(assistant?.inviteCode).toBe(invited.data.judge.inviteCode);

    // 5. Strict HTTPS URL hygiene on store apply & leaderboard submit
    const badUrls = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://maps.google.com/?q=Mong+Kok',
    ];
    for (const url of badUrls) {
      const badStore = await apiReq<{ error: string }>('POST', '/api/stores/apply', {
        cookie: benj.cookie,
        body: {
          name: 'URL Hygiene Hobby Shop',
          region: 'HK',
          city: 'Hong Kong',
          district: '旺角 Mong Kok',
          address: 'Nathan Rd 123',
          lat: 22.319,
          lng: 114.169,
          storeType: 'TOURNAMENT_SHOP',
          googleMapsUrl: url,
        },
      });
      expect(badStore.status).toBe(400);

      const badLb = await apiReq<{ error: string }>('POST', '/api/leaderboard/submit', {
        cookie: benj.cookie,
        body: {
          playerName: 'URL Test Blader',
          region: 'HK',
          eventName: 'HK Test Cup',
          tier: 'G3',
          placement: 1,
          date: '2026-04-10',
          proofUrl: url,
        },
      });
      expect(badLb.status).toBe(400);
    }

    const okStore = await apiReq<{ ok: boolean }>('POST', '/api/stores/apply', {
      cookie: benj.cookie,
      body: {
        name: 'Safe HTTPS Hobby Shop',
        region: 'HK',
        city: 'Hong Kong',
        district: '旺角 Mong Kok',
        address: 'Nathan Rd 128',
        lat: 22.3195,
        lng: 114.1695,
        storeType: 'TOURNAMENT_SHOP',
        googleMapsUrl: 'https://maps.google.com/?q=Mong+Kok',
      },
    });
    expect(okStore.status).toBe(201);
    expect(okStore.data.ok).toBe(true);

    const okLb = await apiReq<{ ok: boolean }>('POST', '/api/leaderboard/submit', {
      cookie: benj.cookie,
      body: {
        playerName: 'Safe HTTPS Blader',
        region: 'HK',
        eventName: 'HK Test Cup',
        tier: 'G3',
        placement: 1,
        date: '2026-04-10',
        proofUrl: 'https://example.com/proof/g3-result',
      },
    });
    expect(okLb.status).toBe(201);
    expect(okLb.data.ok).toBe(true);
  });

  it('32. validates match scores (4:4, 1:4, 20:0 -> 400), enforces Target-7 Top Cut for 3ON3_4_7, and prevents Swiss double-submit double-Glicko', async () => {
    const benj = await loginViaDemo('benj_hk');
    const nam = await loginViaDemo('nam_mk');

    // Create 8-player 3ON3_4_7 tournament (2 Swiss rounds -> SE_4 Top Cut)
    const created = await apiReq<{
      tournament: { id: string };
      swissRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; p1Id: string; p2Id: string | null }>;
      }>;
    }>('POST', '/api/tournaments', {
      cookie: benj.cookie,
      body: {
        name: 'v6 Match Integrity & Target-7 Cup',
        city: 'Hong Kong',
        countryCode: 'HK',
        stadiumCount: 4,
        playerCount: 8,
        swissRounds: 2,
        topCutFormat: 'SINGLE_ELIM',
        topCutUpperCount: 4,
        matchFormat: '3ON3_4_7',
        startMode: 'IMMEDIATE_DEMO',
      },
    });
    expect(created.status).toBe(201);
    const tid = created.data.tournament.id;
    const r1Pairings = created.data.swissRounds[0]!.pairings;
    const m1 = r1Pairings[0]!;
    expect(m1.p2Id).toBeTruthy();

    // Invalid Swiss scores (target = 4) -> HTTP 400 with structured error codes
    const invalidCases: Array<{
      winnerId: string;
      p1Score: number;
      p2Score: number;
      expectedCode: string;
    }> = [
      { winnerId: m1.p1Id, p1Score: 4, p2Score: 4, expectedCode: 'TIE_NOT_ALLOWED' },
      { winnerId: m1.p1Id, p1Score: 1, p2Score: 4, expectedCode: 'WINNER_SCORE_MISMATCH' },
      { winnerId: m1.p1Id, p1Score: 2, p2Score: 1, expectedCode: 'TARGET_NOT_REACHED' },
      { winnerId: m1.p1Id, p1Score: 5, p2Score: 4, expectedCode: 'LOSER_EXCEEDED_TARGET' },
      { winnerId: m1.p1Id, p1Score: 20, p2Score: 0, expectedCode: 'OVERKILL_EXCEEDED' },
    ];
    for (const c of invalidCases) {
      const bad = await apiReq<{ error: string }>('POST', `/api/tournaments/${tid}/swiss/record`, {
        cookie: benj.cookie,
        body: { matchId: m1.matchId, winnerId: c.winnerId, p1Score: c.p1Score, p2Score: c.p2Score },
      });
      expect(bad.status).toBe(400);
      expect(bad.data.error).toBe(c.expectedCode);
    }

    // Valid Swiss submit on m1 (4:2)
    const firstSubmit = await apiReq<{ ok: boolean }>('POST', `/api/tournaments/${tid}/swiss/record`, {
      cookie: benj.cookie,
      body: { matchId: m1.matchId, winnerId: m1.p1Id, p1Score: 4, p2Score: 2, autoAdvance: false },
    });
    expect(firstSubmit.status).toBe(200);

    const snapshotAfterFirst = JSON.parse(fs.readFileSync(tempStorePath, 'utf8')) as {
      glickoRatings: Record<string, { rating: number; rd: number; volatility: number; matchesPlayed: number }>;
    };
    const p1GlickoAfterFirst = snapshotAfterFirst.glickoRatings[m1.p1Id]!;
    const p2GlickoAfterFirst = snapshotAfterFirst.glickoRatings[m1.p2Id!]!;
    expect(p1GlickoAfterFirst.matchesPlayed).toBe(1);
    expect(p2GlickoAfterFirst.matchesPlayed).toBe(1);

    // Re-submit the SAME Swiss match (must NOT double-apply Glicko-2!)
    const secondSubmit = await apiReq<{ ok: boolean }>('POST', `/api/tournaments/${tid}/swiss/record`, {
      cookie: benj.cookie,
      body: { matchId: m1.matchId, winnerId: m1.p1Id, p1Score: 5, p2Score: 2, autoAdvance: false },
    });
    expect(secondSubmit.status).toBe(200);

    const snapshotAfterSecond = JSON.parse(fs.readFileSync(tempStorePath, 'utf8')) as {
      glickoRatings: Record<string, { rating: number; rd: number; volatility: number; matchesPlayed: number }>;
    };
    expect(snapshotAfterSecond.glickoRatings[m1.p1Id]).toEqual(p1GlickoAfterFirst);
    expect(snapshotAfterSecond.glickoRatings[m1.p2Id!]).toEqual(p2GlickoAfterFirst);

    // Finish R1 and R2, then advance to Top Cut
    for (const p of r1Pairings.slice(1)) {
      if (!p.p2Id) continue;
      const r = await apiReq<{ ok: boolean }>('POST', `/api/tournaments/${tid}/swiss/record`, {
        cookie: benj.cookie,
        body: { matchId: p.matchId, winnerId: p.p1Id, p1Score: 4, p2Score: 1, autoAdvance: true },
      });
      expect(r.status).toBe(200);
    }

    const r2Detail = await apiReq<{
      swissRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; p1Id: string; p2Id: string | null }>;
      }>;
    }>('GET', `/api/tournaments/${tid}`, { cookie: benj.cookie });
    const r2Pairings = r2Detail.data.swissRounds.find((r) => r.round === 2)!.pairings;
    for (const p of r2Pairings) {
      if (!p.p2Id) continue;
      const r = await apiReq<{ ok: boolean }>('POST', `/api/tournaments/${tid}/swiss/record`, {
        cookie: benj.cookie,
        body: { matchId: p.matchId, winnerId: p.p1Id, p1Score: 4, p2Score: 2, autoAdvance: false },
      });
      expect(r.status).toBe(200);
    }

    const adv = await apiReq<{ ok: boolean }>('POST', `/api/tournaments/${tid}/phase/advance-to-topcut`, {
      cookie: benj.cookie,
    });
    expect(adv.status).toBe(200);
    const lock = await apiReq<{ ok: boolean }>(
      'POST',
      `/api/tournaments/${tid}/phase/lock-topcut-decks`,
      { cookie: benj.cookie },
    );
    expect(lock.status).toBe(200);

    const topCutDetail = await apiReq<{
      matchStates: Record<
        string,
        {
          matchId: string;
          phase: string;
          targetScore: number;
          p1Id: string | null;
          p2Id: string | null;
        }
      >;
    }>('GET', `/api/tournaments/${tid}`, { cookie: benj.cookie });
    expect(topCutDetail.status).toBe(200);

    const swissMatches = Object.values(topCutDetail.data.matchStates).filter(
      (m) => m.phase === 'SWISS',
    );
    const topCutMatches = Object.values(topCutDetail.data.matchStates).filter(
      (m) => m.phase === 'TOPCUT',
    );
    expect(swissMatches.length).toBeGreaterThanOrEqual(4);
    expect(swissMatches.every((m) => m.targetScore === 4)).toBe(true);
    expect(topCutMatches.length).toBeGreaterThanOrEqual(2);
    // Every Top Cut ledger in 3ON3_4_7 uses dynamic targetScore === 7 (not hardcoded 4)
    expect(topCutMatches.every((m) => m.targetScore === 7)).toBe(true);

    const sf1 = topCutMatches.find((m) => m.p1Id && m.p2Id)!;

    // Score correction on Target-7 Top Cut rejects 4:2 (TARGET_NOT_REACHED) & 10:4 (OVERKILL_EXCEEDED)
    const badTopCutShort = await apiReq<{ error: string }>(
      'POST',
      `/api/tournaments/${tid}/corrections`,
      {
        cookie: benj.cookie,
        body: {
          matchId: sf1.matchId,
          proposedWinnerId: sf1.p1Id,
          proposedScoreP1: 4,
          proposedScoreP2: 2,
          reason: 'Should fail target 7 check',
        },
      },
    );
    expect(badTopCutShort.status).toBe(400);
    expect(badTopCutShort.data.error).toBe('TARGET_NOT_REACHED');

    const badTopCutOverkill = await apiReq<{ error: string }>(
      'POST',
      `/api/tournaments/${tid}/corrections`,
      {
        cookie: benj.cookie,
        body: {
          matchId: sf1.matchId,
          proposedWinnerId: sf1.p1Id,
          proposedScoreP1: 10,
          proposedScoreP2: 4,
          reason: 'Should fail overkill check (> 7 + 2)',
        },
      },
    );
    expect(badTopCutOverkill.status).toBe(400);
    expect(badTopCutOverkill.data.error).toBe('OVERKILL_EXCEEDED');

    // Accepts 7:4 and 9:6 (Xtreme finish from 6 -> 9)
    const okTopCut74 = await apiReq<{ ok: boolean }>('POST', `/api/tournaments/${tid}/corrections`, {
      cookie: benj.cookie,
      body: {
        matchId: sf1.matchId,
        proposedWinnerId: sf1.p1Id,
        proposedScoreP1: 7,
        proposedScoreP2: 4,
        reason: 'Valid 7-4 Top Cut score',
      },
    });
    expect(okTopCut74.status).toBe(201);

    const okTopCut96 = await apiReq<{ ok: boolean }>('POST', `/api/tournaments/${tid}/corrections`, {
      cookie: benj.cookie,
      body: {
        matchId: sf1.matchId,
        proposedWinnerId: sf1.p1Id,
        proposedScoreP1: 9,
        proposedScoreP2: 6,
        reason: 'Valid 9-6 Xtreme finish from 6 points',
      },
    });
    expect(okTopCut96.status).toBe(201);

    // Also verify Round-Robin & Timed Ranked reject invalid scores (4:4, 20:0)
    const rrDetail = await apiReq<{
      roundRobinRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; tableNumber: number; p1Id: string; p2Id: string | null }>;
      }>;
    }>('GET', '/api/tournaments/hk-kt-rr-6', { cookie: nam.cookie });
    const r3 = rrDetail.data.roundRobinRounds.find((r) => r.round === 3)!;
    const pendingRr = r3.pairings.find((p) => p.tableNumber === 2)!;
    const badRrTie = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-kt-rr-6/round-robin/record',
      {
        cookie: nam.cookie,
        body: { matchId: pendingRr.matchId, winnerId: pendingRr.p1Id, p1Score: 4, p2Score: 4 },
      },
    );
    expect(badRrTie.status).toBe(400);
    expect(badRrTie.data.error).toBe('TIE_NOT_ALLOWED');

    const rankedDetail = await apiReq<{
      timedRankedActiveMatches: Array<{ matchId: string; p1Id: string; p2Id: string }>;
    }>('GET', '/api/tournaments/hk-mk-ranked-live', { cookie: nam.cookie });
    const activeRanked = rankedDetail.data.timedRankedActiveMatches[0]!;
    const badRankedOverkill = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/ranked/record',
      {
        cookie: nam.cookie,
        body: {
          matchId: activeRanked.matchId,
          winnerId: activeRanked.p1Id,
          p1Score: 20,
          p2Score: 0,
        },
      },
    );
    expect(badRankedOverkill.status).toBe(400);
    expect(badRankedOverkill.data.error).toBe('OVERKILL_EXCEEDED');
  });

  it(
    '33. renders crisp 1200x630 PNG Open Graph cards (< 400KB) across all 5 locales & serves PNG crawler HTML ignoring spoofed Host',
    async () => {
      const gpDetail = await apiReq<{
        tournament: { joinCode: string };
      }>('GET', '/api/tournaments/hk-mk-gp-35');
      const joinCode = gpDetail.data.tournament.joinCode;

      // 1. /og/join/:code.png across all 5 locales in parallel (non-blocking renderAsync)
      const locales = ['zh-HK', 'zh-CN', 'en', 'ja', 'th'] as const;
      const joinResults = await Promise.all(
        locales.map(async (lang) => {
          const res = await fetch(
            `${baseUrl}/og/join/${joinCode}.png?lang=${encodeURIComponent(lang)}`,
          );
          expect(res.status).toBe(200);
          expect(res.headers.get('content-type')).toContain('image/png');
          const buf = Buffer.from(await res.arrayBuffer());
          return { lang, info: assertValidPng1200x630(buf) };
        }),
      );
      expect(joinResults.every((r) => r.info.byteLength > 5_000)).toBe(true);

      // 2. /og/tournaments/:id.png for both completed (podium) and live tournaments
      const [momoPngRes, gpPngRes] = await Promise.all([
        fetch(`${baseUrl}/og/tournaments/hk-momo-s1-18.png?lang=zh-HK`),
        fetch(`${baseUrl}/og/tournaments/hk-mk-gp-35.png?lang=th`),
      ]);
      expect(momoPngRes.status).toBe(200);
      expect(momoPngRes.headers.get('content-type')).toContain('image/png');
      const momoInfo = assertValidPng1200x630(Buffer.from(await momoPngRes.arrayBuffer()));

      expect(gpPngRes.status).toBe(200);
      expect(gpPngRes.headers.get('content-type')).toContain('image/png');
      const gpInfo = assertValidPng1200x630(Buffer.from(await gpPngRes.arrayBuffer()));

      expect(momoInfo.byteLength).toBeGreaterThan(5_000);
      expect(gpInfo.byteLength).toBeGreaterThan(5_000);

      // LRU cache hit returns immediately with identical bytes
      const cacheStart = Date.now();
      const cachedRes = await fetch(`${baseUrl}/og/tournaments/hk-momo-s1-18.png?lang=zh-HK`);
      expect(cachedRes.status).toBe(200);
      const cachedBuf = Buffer.from(await cachedRes.arrayBuffer());
      expect(cachedBuf.byteLength).toBe(momoInfo.byteLength);
      expect(Date.now() - cacheStart).toBeLessThan(250);

      // 3. /join/:code HTML points og:image to .png (NOT .svg) and uses fixed PUBLIC_APP_ORIGIN
      const joinHtmlRes = await fetch(`${baseUrl}/join/${joinCode}?lang=zh-HK`, {
        headers: { Host: 'evil.attacker.example' },
      });
      expect(joinHtmlRes.status).toBe(200);
      expect(joinHtmlRes.headers.get('content-type')).toContain('text/html');
      const joinHtml = await joinHtmlRes.text();
      expect(joinHtml).toContain(`/og/join/${encodeURIComponent(joinCode)}.png?lang=zh-HK`);
      expect(joinHtml).not.toContain('.svg');
      expect(joinHtml).toContain('property="og:image:type" content="image/png"');
      expect(joinHtml).toContain('property="og:image:width" content="1200"');
      expect(joinHtml).toContain('property="og:image:height" content="630"');
      expect(joinHtml).toContain('name="twitter:card" content="summary_large_image"');
      expect(joinHtml).not.toContain('evil.attacker.example');

      // 4. /og/tournaments/:id crawler HTML preview route
      const tourneyHtmlRes = await fetch(`${baseUrl}/og/tournaments/hk-momo-s1-18?lang=ja`);
      expect(tourneyHtmlRes.status).toBe(200);
      expect(tourneyHtmlRes.headers.get('content-type')).toContain('text/html');
      const tourneyHtml = await tourneyHtmlRes.text();
      expect(tourneyHtml).toContain('/og/tournaments/hk-momo-s1-18.png?lang=ja');
      expect(tourneyHtml).toContain('property="og:image:type" content="image/png"');
      expect(tourneyHtml).toContain('property="og:image:width" content="1200"');
      expect(tourneyHtml).toContain('property="og:image:height" content="630"');
    },
    45_000,
  );

  it('34. exports tournament CSV with UTF-8 BOM, standings, match log, and OWASP formula-injection escaping', async () => {
    const benj = await loginViaDemo('benj_hk');

    const created = await apiReq<{
      tournament: { id: string };
      swissRounds: Array<{ pairings: Array<{ matchId: string; p1Id: string; p2Id: string | null }> }>;
    }>('POST', '/api/tournaments', {
      cookie: benj.cookie,
      body: {
        name: 'CSV Formula Test Cup',
        city: 'Hong Kong',
        countryCode: 'HK',
        stadiumCount: 2,
        playerCount: 4,
        swissRounds: 2,
        startMode: 'IMMEDIATE_DEMO',
        playerNames: ['=SUM(A1)', '+1+1', '-2+3', '@HYPERLINK("http://evil")'],
      },
    });
    expect(created.status).toBe(201);
    const tid = created.data.tournament.id;
    const p1 = created.data.swissRounds[0]!.pairings[0]!;
    await apiReq('POST', `/api/tournaments/${tid}/swiss/record`, {
      cookie: benj.cookie,
      body: { matchId: p1.matchId, winnerId: p1.p1Id, p1Score: 4, p2Score: 1, autoAdvance: false },
    });

    const csvRes = await fetch(`${baseUrl}/api/tournaments/${tid}/export.csv`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    expect(csvRes.headers.get('content-type')).toContain('charset=utf-8');
    expect(csvRes.headers.get('content-disposition')).toContain('attachment;');

    const rawBytes = Buffer.from(await csvRes.arrayBuffer());
    // UTF-8 BOM: EF BB BF
    expect(rawBytes[0]).toBe(0xef);
    expect(rawBytes[1]).toBe(0xbb);
    expect(rawBytes[2]).toBe(0xbf);

    const csvText = rawBytes.toString('utf8');
    expect(csvText.charCodeAt(0)).toBe(0xfeff);
    expect(csvText).toContain('STANDINGS');
    expect(csvText).toContain('MATCH RESULTS');
    expect(csvText).toContain("'=SUM(A1)");
    expect(csvText).toContain("'+1+1");
    expect(csvText).toContain("'-2+3");
    expect(csvText).toContain("'@HYPERLINK(");
    // Ensure no unescaped formula cell begins directly after a comma
    expect(csvText).not.toMatch(/,=SUM\(A1\)/);
    expect(csvText).not.toMatch(/,\+1\+1/);
    expect(csvText).not.toMatch(/,@HYPERLINK/);

    // Also verify seeded completed tournament CSV includes CJK standings & matches
    const momoCsvRes = await fetch(`${baseUrl}/api/tournaments/hk-momo-s1-18/export.csv`);
    expect(momoCsvRes.status).toBe(200);
    const momoBytes = Buffer.from(await momoCsvRes.arrayBuffer());
    expect(momoBytes[0]).toBe(0xef);
    expect(momoBytes[1]).toBe(0xbb);
    expect(momoBytes[2]).toBe(0xbf);
    const momoCsv = momoBytes.toString('utf8');
    expect(momoCsv.charCodeAt(0)).toBe(0xfeff);
    expect(momoCsv).toContain('Benj');
    expect(momoCsv).toContain('阿澤 MomoAce');
    expect(momoCsv).toContain('阿朗 Participant');
    expect(momoCsv).toContain('MATCH RESULTS');
  });

  it('35. preserves safe returnTo query params, enforces production gates, prunes AuthRuntimeStore TTL, validates SSE CORS, and quarantines corrupt store.json', async () => {
    // 1. sanitizeReturnTo preserves safe whitelisted query params while rejecting open redirects
    expect(sanitizeReturnTo('/join/MK35-X9A2?ref=benj_hk&lang=ja')).toBe(
      '/join/MK35-X9A2?ref=benj_hk&lang=ja',
    );
    expect(sanitizeReturnTo('/tournaments/hk-mk-gp-35?utm_source=ig&tab=bracket')).toBe(
      '/tournaments/hk-mk-gp-35?utm_source=ig&tab=bracket',
    );
    expect(sanitizeReturnTo('//evil.com')).toBe('/');
    expect(sanitizeReturnTo('https://evil.com/join/MK35')).toBe('/');
    expect(sanitizeReturnTo('/join/MK35?next=//evil.com')).toBe('/');
    expect(sanitizeReturnTo('\\evil.com')).toBe('/');

    // 2. AuthRuntimeStore TTL cleanup removes expired OTP & passkey entries
    const runtime = new AuthRuntimeStore({ otpSecret: 'test-secret', perEmailCooldownMs: 0 });
    const t0 = 1_700_000_000_000;
    runtime.checkAndRecordEmailRateLimit('ttl@example.com', t0);
    runtime.issueOtpChallenge('ttl@example.com', '/events', t0);
    runtime.createPasskeyChallenge('bld_test', 'register', t0);
    expect(runtime.getRuntimeStats().activeChallenges).toBe(1);
    expect(runtime.getRuntimeStats().activePasskeyChallenges).toBe(1);
    expect(runtime.getRuntimeStats().trackedEmailLogs).toBe(1);
    runtime.pruneExpired(t0 + 61 * 60 * 1000);
    expect(runtime.getRuntimeStats().activeChallenges).toBe(0);
    expect(runtime.getRuntimeStats().activePasskeyChallenges).toBe(0);
    expect(runtime.getRuntimeStats().trackedEmailLogs).toBe(0);

    // 3. SSE stream CORS echoes validated origin and never emits wildcard *
    const okSseController = new AbortController();
    const okSseRes = await fetch(`${baseUrl}/api/tournaments/hk-mk-gp-35/stream`, {
      headers: { Origin: 'http://localhost:5173' },
      signal: okSseController.signal,
    });
    expect(okSseRes.status).toBe(200);
    expect(okSseRes.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    okSseController.abort();

    const evilSseController = new AbortController();
    const evilSseRes = await fetch(`${baseUrl}/api/tournaments/hk-mk-gp-35/stream`, {
      headers: { Origin: 'https://evil.attacker.example' },
      signal: evilSseController.signal,
    });
    expect(evilSseRes.status).toBe(200);
    expect(evilSseRes.headers.get('access-control-allow-origin')).toBeNull();
    evilSseController.abort();

    // 4. Production gates (NODE_ENV=production): dev/reset 403, demo-login 403, OTP hides devOtpPreview, corrupt store quarantines & throws
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAllowReset = process.env.ALLOW_DEV_RESET;
    const prevAllowDemo = process.env.ALLOW_DEMO_LOGIN;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ALLOW_DEV_RESET;
      delete process.env.ALLOW_DEMO_LOGIN;

      const prodReset = await apiReq<{ error: string }>('POST', '/api/dev/reset');
      expect(prodReset.status).toBe(403);

      const prodDemo = await apiReq<{ error: string }>('POST', '/api/auth/demo-login', {
        body: { handle: 'benj_hk' },
      });
      expect(prodDemo.status).toBe(403);

      const prodOtp = await apiReq<{ ok: boolean; devOtpPreview?: string }>(
        'POST',
        '/api/auth/otp/request',
        { body: { email: 'prod-otp-check@example.com' } },
      );
      expect(prodOtp.status).toBe(200);
      expect(prodOtp.data.ok).toBe(true);
      expect(prodOtp.data.devOtpPreview).toBeUndefined();

      const corruptFile = path.join(tempDir, 'prod-corrupt-store.json');
      fs.writeFileSync(corruptFile, '{ broken json !!!', 'utf8');
      const repo = new JsonFileArenaRepository(corruptFile);
      expect(() => repo.load()).toThrow(/quarantined/i);
      const filesInDir = fs.readdirSync(tempDir);
      expect(filesInDir.some((f) => /^prod-corrupt-store\.corrupt\.\d+\.json$/.test(f))).toBe(true);
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevAllowReset === undefined) delete process.env.ALLOW_DEV_RESET;
      else process.env.ALLOW_DEV_RESET = prevAllowReset;
      if (prevAllowDemo === undefined) delete process.env.ALLOW_DEMO_LOGIN;
      else process.env.ALLOW_DEMO_LOGIN = prevAllowDemo;
    }
  });
});
