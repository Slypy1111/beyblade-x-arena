import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';

describe('Beyblade X Arena v4 Option B Cleanup & BeyMatch Pro Ops', () => {
  let built: BuiltArenaApp;
  let baseUrl: string;
  let tempDir: string;
  let tempStorePath: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-v4-test-'));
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
    body?: unknown,
    cookie?: string,
  ): Promise<{ status: number; data: T; headers: Headers }> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers['Cookie'] = cookie;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as T;
    return { status: res.status, data, headers: res.headers };
  }

  async function loginViaDemo(handle = 'nam_mk'): Promise<{
    cookie: string;
    user: { bladerId: string; handle: string };
  }> {
    const res = await apiReq<{
      ok: boolean;
      user: { bladerId: string; handle: string };
    }>('POST', '/api/auth/demo-login', { handle });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('set-cookie') ?? '';
    return {
      cookie: setCookie.split(';')[0] ?? '',
      user: res.data.user,
    };
  }

  it('19. enforces Option B API cleanup (dead gallery/combo/photo routes 404, autocomplete & validator kept, returnTo allowlist updated)', async () => {
    // Removed routes MUST return 404
    expect((await apiReq('GET', '/api/parts/boxed')).status).toBe(404);
    expect((await apiReq('GET', '/api/combos')).status).toBe(404);
    expect((await apiReq('GET', '/api/parts/media-overrides')).status).toBe(404);
    expect(
      (
        await apiReq('POST', '/api/parts/ux20-glory-valkyrie/community-photo', {
          dataUri: 'data:image/png;base64,AAAA',
          originalPhotoConfirmed: true,
        })
      ).status,
    ).toBe(404);

    // Lightweight GET /api/parts and POST /api/combos/validate remain intact
    const parts = await apiReq<{ total: number; parts: Array<{ id: string }> }>(
      'GET',
      '/api/parts?q=ux20',
    );
    expect(parts.status).toBe(200);
    expect(parts.data.total).toBeGreaterThanOrEqual(1);

    const validate = await apiReq<{ valid: boolean }>('POST', '/api/combos/validate', {
      partIds: ['ux20-glory-valkyrie', 'bit-e'],
    });
    expect(validate.status).toBe(200);
    expect(validate.data.valid).toBe(true);

    // SAFE_RETURN_TO_ALLOWLIST rejects removed paths & allows /leaderboard and /tools
    for (const removed of ['/parts', '/parts/ux20', '/combos', '/deck-builder']) {
      const r = await apiReq<{ error: string }>('POST', '/api/auth/otp/request', {
        email: 'allowlist-check@example.com',
        returnTo: removed,
      });
      expect(r.status).toBe(400);
      expect(r.data.error).toBe('INVALID_RETURN_TO');
    }

    for (const allowed of ['/', '/leaderboard', '/tools', '/stores', '/host', '/meta', '/me', '/u/nam_mk']) {
      const r = await apiReq<{ ok: boolean }>('POST', '/api/auth/otp/request', {
        email: 'allowlist-ok@example.com',
        returnTo: allowed,
      });
      expect(r.status).toBe(200);
      expect(r.data.ok).toBe(true);
    }
  });

  it('20. runs Single Round-Robin lifecycle (seeded hk-kt-rr-6 live Round 3/5, scoring, judge table guard, undo, auto-complete)', async () => {
    // 20a. Inspect seeded 6-player HK store Round-Robin tournament
    const rrDetail = await apiReq<{
      tournament: { id: string; name: string; status: string; entryStage: string; currentSwissRound: number; swissRounds: number };
      players: Array<{ playerId: string; name: string; playerStatus: string }>;
      roundRobinRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; tableNumber: number; p1Id: string; p2Id: string }>;
      }>;
      roundRobinResults: Array<{ matchId: string }>;
      roundRobinStandings: Array<{ rank: number; playerId: string; playerName: string; wins: number; matchesPlayed: number }>;
      judges: Array<{ judgeId: string; role: string; assignedTables: number[] | 'ALL' }>;
      roundAdvanceGuard: { allowed: boolean; pendingCount: number; pendingTables: number[] };
    }>('GET', '/api/tournaments/hk-kt-rr-6');

    expect(rrDetail.status).toBe(200);
    expect(rrDetail.data.tournament.name).toContain('觀塘小店 6 人單循環切磋賽');
    expect(rrDetail.data.tournament.entryStage).toBe('ROUND_ROBIN');
    expect(rrDetail.data.tournament.status).toBe('SWISS');
    expect(rrDetail.data.tournament.currentSwissRound).toBe(3);
    expect(rrDetail.data.tournament.swissRounds).toBe(5);
    expect(rrDetail.data.players).toHaveLength(6);
    expect(rrDetail.data.roundRobinRounds).toHaveLength(5);
    expect(rrDetail.data.roundRobinResults).toHaveLength(7); // R1 (3) + R2 (3) + R3 T1 (1)
    expect(rrDetail.data.roundRobinStandings).toHaveLength(6);
    expect(rrDetail.data.roundAdvanceGuard.allowed).toBe(false);
    expect(rrDetail.data.roundAdvanceGuard.pendingCount).toBe(2);
    expect(rrDetail.data.roundAdvanceGuard.pendingTables).toEqual([2, 3]);

    // Assistant judge judge-asst-kt is assigned Tables [1, 2] -> blocked 403 on Table 3!
    const namOrg = await loginViaDemo('nam_mk');
    const r3 = rrDetail.data.roundRobinRounds.find((r) => r.round === 3)!;
    const r3t2 = r3.pairings.find((p) => p.tableNumber === 2)!;
    const r3t3 = r3.pairings.find((p) => p.tableNumber === 3)!;

    const forbiddenT3 = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-kt-rr-6/round-robin/record',
      {
        matchId: r3t3.matchId,
        winnerId: r3t3.p1Id,
        p1Score: 4,
        p2Score: 1,
        judgeId: 'judge-asst-kt',
      },
      namOrg.cookie,
    );
    expect(forbiddenT3.status).toBe(403);
    expect(forbiddenT3.data.error).toBe('JUDGE_TABLE_FORBIDDEN');

    // Allowed on Table 2
    const okT2 = await apiReq<{
      ok: boolean;
      roundAdvanceGuard: { pendingTables: number[] };
    }>(
      'POST',
      '/api/tournaments/hk-kt-rr-6/round-robin/record',
      {
        matchId: r3t2.matchId,
        winnerId: r3t2.p1Id,
        p1Score: 4,
        p2Score: 2,
        judgeId: 'judge-asst-kt',
      },
      namOrg.cookie,
    );
    expect(okT2.status).toBe(200);
    expect(okT2.data.roundAdvanceGuard.pendingTables).toEqual([3]);

    // Undo Table 2 cleanly restores pendingTables [2, 3]
    const undoT2 = await apiReq<{
      ok: boolean;
      undoneMatchId: string;
      roundAdvanceGuard: { pendingTables: number[] };
    }>(
      'POST',
      '/api/tournaments/hk-kt-rr-6/round-robin/undo',
      {
        matchId: r3t2.matchId,
        judgeId: 'judge-asst-kt',
      },
      namOrg.cookie,
    );
    expect(undoT2.status).toBe(200);
    expect(undoT2.data.undoneMatchId).toBe(r3t2.matchId);
    expect(undoT2.data.roundAdvanceGuard.pendingTables).toEqual([2, 3]);

    // 20b. Create fresh 4-player Round-Robin (IMMEDIATE_DEMO), complete all 6 matches -> COMPLETED -> undo reverts!
    const createdRr = await apiReq<{
      id: string;
      tournament: { status: string; entryStage: string };
      roundRobinRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; p1Id: string; p2Id: string }>;
      }>;
    }>(
      'POST',
      '/api/tournaments',
      {
        name: 'QA 4人單循環完賽測試',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3119,
        lng: 114.2259,
        stadiumCount: 2,
        playerCount: 4,
        entryStage: 'ROUND_ROBIN',
        startMode: 'IMMEDIATE_DEMO',
      },
      namOrg.cookie,
    );
    expect(createdRr.status).toBe(201);
    expect(createdRr.data.tournament.entryStage).toBe('ROUND_ROBIN');
    expect(createdRr.data.roundRobinRounds).toHaveLength(3);

    const allPairings = createdRr.data.roundRobinRounds.flatMap((r) => r.pairings);
    expect(allPairings).toHaveLength(6);

    let lastResStatus = '';
    for (const p of allPairings) {
      const rec = await apiReq<{ tournament: { status: string; championId: string | null } }>(
        'POST',
        `/api/tournaments/${createdRr.data.id}/round-robin/record`,
        { matchId: p.matchId, winnerId: p.p1Id, p1Score: 4, p2Score: 1 },
        namOrg.cookie,
      );
      expect(rec.status).toBe(200);
      lastResStatus = rec.data.tournament.status;
    }
    expect(lastResStatus).toBe('COMPLETED');

    // Undo final match reverts status back to SWISS
    const revert = await apiReq<{ tournament: { status: string } }>(
      'POST',
      `/api/tournaments/${createdRr.data.id}/round-robin/undo`,
      { matchId: allPairings[allPairings.length - 1]!.matchId },
      namOrg.cookie,
    );
    expect(revert.status).toBe(200);
    expect(revert.data.tournament.status).toBe('SWISS');
  });

  it('21. supports WeChat/WhatsApp 接龍 bulk paste roster, overflow waitlist, Fisher-Yates lottery draw, and check-in toggle + playerStatus', async () => {
    const benjOrg = await loginViaDemo('benj_hk');
    const created = await apiReq<{ id: string; tournament: { seatCap: number; status: string } }>(
      'POST',
      '/api/tournaments',
      {
        name: '觀塘接龍報名測試賽',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3119,
        lng: 114.2259,
        stadiumCount: 2,
        seatCap: 4,
        entryStage: 'ROUND_ROBIN',
        startMode: 'REGISTRATION_OPEN',
      },
      benjOrg.cookie,
    );
    expect(created.status).toBe(201);
    const tid = created.data.id;

    // Paste 7 unique + 1 duplicate with varied WeChat/WhatsApp 接龍 numbering
    const rawText = [
      '1. 阿軒',
      '2、家樂',
      '3) Benj',
      '4. 粘粘',
      '2. 家樂',
      '5. 火柴',
      '6、Jay',
      '① sam神教教主',
    ].join('\n');

    const paste = await apiReq<{
      ok: boolean;
      addedPlayers: Array<{ playerId: string; name: string; checkedIn: boolean }>;
      waitlistedPlayers: Array<{ waitlistId: string; name: string; position: number }>;
      skippedDuplicates: string[];
      tournament: { playerCount: number; waitlistCount: number; seatCap: number };
    }>(
      'POST',
      `/api/tournaments/${tid}/roster/bulk-paste`,
      {
        rawText,
        autoCheckIn: false,
      },
      benjOrg.cookie,
    );
    expect(paste.status).toBe(200);
    expect(paste.data.addedPlayers.map((p) => p.name)).toEqual(['阿軒', '家樂', 'Benj', '粘粘']);
    expect(paste.data.waitlistedPlayers.map((w) => w.name)).toEqual(['火柴', 'Jay', 'sam神教教主']);
    expect(paste.data.skippedDuplicates).toEqual(['家樂']);
    expect(paste.data.tournament.playerCount).toBe(4);
    expect(paste.data.tournament.waitlistCount).toBe(3);

    // Fisher-Yates lottery draw of 2 players promotes them & expands seatCap to 6
    const draw = await apiReq<{
      ok: boolean;
      drawn: Array<{ playerId: string; name: string }>;
      remainingWaitlistCount: number;
      tournament: { playerCount: number; seatCap: number };
    }>('POST', `/api/tournaments/${tid}/waitlist/draw`, { count: 2 }, benjOrg.cookie);
    expect(draw.status).toBe(200);
    expect(draw.data.drawn).toHaveLength(2);
    expect(draw.data.remainingWaitlistCount).toBe(1);
    expect(draw.data.tournament.playerCount).toBe(6);
    expect(draw.data.tournament.seatCap).toBe(6);

    // Toggle individual player check-in on /check-in (hyphenated alias!) and inspect playerStatus
    const p1Id = paste.data.addedPlayers[0]!.playerId;
    const chkOn = await apiReq<{ ok: boolean; checkedInPlayer: { checkedIn: boolean } }>(
      'POST',
      `/api/tournaments/${tid}/check-in`,
      { playerId: p1Id, toggle: true },
      benjOrg.cookie,
    );
    expect(chkOn.status).toBe(200);
    expect(chkOn.data.checkedInPlayer.checkedIn).toBe(true);

    const detailAfterOn = await apiReq<{
      players: Array<{ playerId: string; playerStatus: string }>;
    }>('GET', `/api/tournaments/${tid}`);
    expect(detailAfterOn.data.players.find((p) => p.playerId === p1Id)?.playerStatus).toBe('CHECKED_IN');
    expect(
      detailAfterOn.data.players.find((p) => p.playerId === paste.data.addedPlayers[1]!.playerId)?.playerStatus,
    ).toBe('REGISTERED');

    // Toggle back off
    const chkOff = await apiReq<{ ok: boolean; checkedInPlayer: { checkedIn: boolean } }>(
      'POST',
      `/api/tournaments/${tid}/check-in`,
      { playerId: p1Id, toggle: true },
      benjOrg.cookie,
    );
    expect(chkOff.status).toBe(200);
    expect(chkOff.data.checkedInPlayer.checkedIn).toBe(false);

    // Start Round-Robin from registration -> generates 5 rounds for 6 players!
    const started = await apiReq<{
      ok: boolean;
      tournament: { status: string; swissRounds: number };
      roundRobinRounds: unknown[];
    }>('POST', `/api/tournaments/${tid}/start-swiss`, {}, benjOrg.cookie);
    expect(started.status).toBe(200);
    expect(started.data.tournament.status).toBe('SWISS');
    expect(started.data.roundRobinRounds).toHaveLength(5);
  });

  it('22. manages mid-tournament Drop & Undo cleanly, preserving scores while excluding dropped players from future Swiss rounds', async () => {
    const benjOrg = await loginViaDemo('benj_hk');
    const created = await apiReq<{
      id: string;
      players: Array<{ playerId: string }>;
      swissRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; p1Id: string; p2Id: string | null }>;
      }>;
    }>(
      'POST',
      '/api/tournaments',
      {
        name: 'QA 退賽管理 6人瑞士輪',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 3,
        playerCount: 6,
        swissRounds: 3,
        startMode: 'IMMEDIATE_DEMO',
      },
      benjOrg.cookie,
    );
    expect(created.status).toBe(201);
    const tid = created.data.id;

    // Complete all 3 R1 matches with autoAdvance: false so we can drop a player before R2 pairs
    for (const p of created.data.swissRounds[0]!.pairings) {
      const rec = await apiReq(
        'POST',
        `/api/tournaments/${tid}/swiss/record`,
        {
          matchId: p.matchId,
          winnerId: p.p1Id,
          p1Score: 4,
          p2Score: 1,
          autoAdvance: false,
        },
        benjOrg.cookie,
      );
      expect(rec.status).toBe(200);
    }

    // Drop player #1 (who WON in R1!) -> verify historical win preserved, playerStatus === 'DROPPED'
    const droppedId = created.data.swissRounds[0]!.pairings[0]!.p1Id;
    const dropRes = await apiReq<{
      ok: boolean;
      player: { playerId: string; droppedAfterRound: number | null; dropReason: string | null };
      players: Array<{ playerId: string; playerStatus: string }>;
      swissStandings: Array<{ playerId: string; wins: number; dropped: boolean; active: boolean }>;
    }>(
      'POST',
      `/api/tournaments/${tid}/players/${droppedId}/drop`,
      {
        reason: '急事提早離開',
      },
      benjOrg.cookie,
    );
    expect(dropRes.status).toBe(200);
    expect(dropRes.data.player.droppedAfterRound).toBe(1);
    expect(dropRes.data.player.dropReason).toBe('急事提早離開');
    expect(dropRes.data.players.find((p) => p.playerId === droppedId)?.playerStatus).toBe('DROPPED');
    const standingRow = dropRes.data.swissStandings.find((s) => s.playerId === droppedId)!;
    expect(standingRow.wins).toBe(1);
    expect(standingRow.dropped).toBe(true);
    expect(standingRow.active).toBe(false);

    // Advance to Round 2 -> 5 active players => 2 real pairings + 1 legal Bye, dropped player NEVER paired!
    const adv = await apiReq<{
      ok: boolean;
      currentSwissRound: number;
      swissRounds: Array<{
        round: number;
        pairings: Array<{ p1Id: string; p2Id: string | null; isBye: boolean }>;
        byePlayerId: string | null;
      }>;
    }>('POST', `/api/tournaments/${tid}/swiss/advance`, {}, benjOrg.cookie);
    expect(adv.status).toBe(200);
    expect(adv.data.currentSwissRound).toBe(2);
    const r2 = adv.data.swissRounds.find((r) => r.round === 2)!;
    expect(r2.byePlayerId).toBeTruthy();
    expect(r2.pairings.some((p) => p.p1Id === droppedId || p.p2Id === droppedId)).toBe(false);

    // Undo drop restores player cleanly
    const undoDrop = await apiReq<{
      ok: boolean;
      player: { droppedAfterRound: number | null };
    }>('POST', `/api/tournaments/${tid}/players/${droppedId}/drop`, { undo: true }, benjOrg.cookie);
    expect(undoDrop.status).toBe(200);
    expect(undoDrop.data.player.droppedAfterRound).toBeNull();
  });

  it('23. enforces Assistant Judge invites/table auth (403), Round-Advance Guard (409), Swiss undo, and Score Correction approval workflow', async () => {
    const benjOrg = await loginViaDemo('benj_hk');
    const asstUser = await loginViaDemo('lamh_hk');
    const created = await apiReq<{
      id: string;
      judges: Array<{ judgeId: string; role: string; assignedTables: number[] | 'ALL' }>;
      swissRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; tableNumber: number; p1Id: string; p2Id: string }>;
      }>;
    }>(
      'POST',
      '/api/tournaments',
      {
        name: 'QA 裁判授權與改分審批賽',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 2,
        playerCount: 4,
        swissRounds: 2,
        startMode: 'IMMEDIATE_DEMO',
      },
      benjOrg.cookie,
    );
    expect(created.status).toBe(201);
    const tid = created.data.id;
    expect(created.data.judges[0]?.judgeId).toBe('judge-head');
    expect(created.data.judges[0]?.assignedTables).toBe('ALL');

    // Cannot delete HEAD_JUDGE
    const delHead = await apiReq<{ error: string }>(
      'DELETE',
      `/api/tournaments/${tid}/judges/judge-head`,
      undefined,
      benjOrg.cookie,
    );
    expect(delHead.status).toBe(403);
    expect(delHead.data.error).toBe('CANNOT_REMOVE_HEAD_JUDGE');

    // Invite assistant judge assigned only to Table [1]
    const inv = await apiReq<{
      ok: boolean;
      judge: { judgeId: string; role: string; assignedTables: number[] };
      inviteCode: string;
      inviteUrl: string;
    }>(
      'POST',
      `/api/tournaments/${tid}/judges/invite`,
      {
        displayName: '桌1副裁判',
        assignedTables: [1],
        isAlsoPlayer: false,
      },
      benjOrg.cookie,
    );
    expect(inv.status).toBe(201);
    expect(inv.data.inviteCode).toMatch(/^JDG-[A-Z0-9]{4}$/);
    const asstId = inv.data.judge.judgeId;

    // Join with invite code (authenticated assistant judge user)
    const joined = await apiReq<{ ok: boolean; judge: { judgeId: string; displayName: string }; tournamentId: string }>(
      'POST',
      `/api/tournaments/${tid}/judges/join`,
      { inviteCode: inv.data.inviteCode, displayName: '桌1副裁判阿Ken' },
      asstUser.cookie,
    );
    expect(joined.status).toBe(200);
    expect(joined.data.judge.judgeId).toBe(asstId);
    expect(joined.data.judge.displayName).toBe('桌1副裁判阿Ken');

    const r1t1 = created.data.swissRounds[0]!.pairings.find((p) => p.tableNumber === 1)!;
    const r1t2 = created.data.swissRounds[0]!.pairings.find((p) => p.tableNumber === 2)!;

    // Assistant judge blocked (403) from scoring unassigned Table 2
    const blockedT2 = await apiReq<{ error: string }>(
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        matchId: r1t2.matchId,
        winnerId: r1t2.p1Id,
        p1Score: 4,
        p2Score: 1,
        judgeId: asstId,
        autoAdvance: false,
      },
      asstUser.cookie,
    );
    expect(blockedT2.status).toBe(403);
    expect(blockedT2.data.error).toBe('JUDGE_TABLE_FORBIDDEN');

    // Assistant judge CAN score Table 1
    const okT1 = await apiReq<{ ok: boolean; roundAdvanceGuard: { allowed: boolean; pendingTables: number[] } }>(
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        matchId: r1t1.matchId,
        winnerId: r1t1.p1Id,
        p1Score: 4,
        p2Score: 0,
        judgeId: asstId,
        autoAdvance: false,
      },
      asstUser.cookie,
    );
    expect(okT1.status).toBe(200);
    expect(okT1.data.roundAdvanceGuard.allowed).toBe(false);
    expect(okT1.data.roundAdvanceGuard.pendingTables).toEqual([2]);

    // Round-Advance Guard blocks advancing Swiss while Table 2 is incomplete -> HTTP 409!
    const blockedAdvance = await apiReq<{
      error: string;
      guard: { allowed: boolean; pendingCount: number; pendingTables: number[] };
    }>('POST', `/api/tournaments/${tid}/swiss/advance`, {}, benjOrg.cookie);
    expect(blockedAdvance.status).toBe(409);
    expect(blockedAdvance.data.error).toBe('ROUND_INCOMPLETE');
    expect(blockedAdvance.data.guard.allowed).toBe(false);
    expect(blockedAdvance.data.guard.pendingTables).toEqual([2]);

    // Undo Swiss score on Table 1 works
    const undoT1 = await apiReq<{ ok: boolean; roundAdvanceGuard: { pendingTables: number[] } }>(
      'POST',
      `/api/tournaments/${tid}/swiss/undo`,
      { matchId: r1t1.matchId, judgeId: asstId },
      asstUser.cookie,
    );
    expect(undoT1.status).toBe(200);
    expect(undoT1.data.roundAdvanceGuard.pendingTables).toEqual([1, 2]);

    // Head Judge updates assistant judge range to [1, 2] -> now Table 1 & Table 2 both record cleanly
    const patched = await apiReq<{ ok: boolean; judge: { assignedTables: number[] } }>(
      'PATCH',
      `/api/tournaments/${tid}/judges/${asstId}`,
      { assignedTables: [1, 2] },
      benjOrg.cookie,
    );
    expect(patched.status).toBe(200);
    expect(patched.data.judge.assignedTables).toEqual([1, 2]);

    await apiReq(
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        matchId: r1t1.matchId,
        winnerId: r1t1.p1Id,
        p1Score: 4,
        p2Score: 1,
        judgeId: asstId,
        autoAdvance: false,
      },
      asstUser.cookie,
    );
    await apiReq(
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        matchId: r1t2.matchId,
        winnerId: r1t2.p1Id,
        p1Score: 4,
        p2Score: 2,
        judgeId: asstId,
        autoAdvance: false,
      },
      asstUser.cookie,
    );

    // Now advance Swiss succeeds (200 -> Round 2)
    const advOk = await apiReq<{ ok: boolean; currentSwissRound: number }>(
      'POST',
      `/api/tournaments/${tid}/swiss/advance`,
      {},
      benjOrg.cookie,
    );
    expect(advOk.status).toBe(200);
    expect(advOk.data.currentSwissRound).toBe(2);

    // Assistant judge submits Score Correction Request to flip R1 Table 1 winner -> PENDING (not overwritten yet!)
    const corr = await apiReq<{
      ok: boolean;
      request: {
        requestId: string;
        status: string;
        previousScoreP1: number;
        previousScoreP2: number;
        proposedWinnerId: string;
      };
    }>(
      'POST',
      `/api/tournaments/${tid}/corrections`,
      {
        matchId: r1t1.matchId,
        requestedByJudgeId: asstId,
        proposedScoreP1: 2,
        proposedScoreP2: 4,
        proposedWinnerId: r1t1.p2Id,
        reason: '錄錯勝方，實際 P2 以 Over +2 逆轉 4-2',
      },
      asstUser.cookie,
    );
    expect(corr.status).toBe(201);
    expect(corr.data.request.status).toBe('PENDING');
    expect(corr.data.request.previousScoreP1).toBe(4);
    expect(corr.data.request.previousScoreP2).toBe(1);

    // Assistant judge CANNOT approve own request -> 403
    const asstApprove = await apiReq<{ error: string }>(
      'POST',
      `/api/tournaments/${tid}/corrections/${corr.data.request.requestId}/review`,
      { action: 'APPROVE', reviewedByJudgeId: asstId },
      asstUser.cookie,
    );
    expect(asstApprove.status).toBe(403);
    expect(asstApprove.data.error).toBe('HEAD_JUDGE_REQUIRED');

    // Head Judge approves -> immediately flips R1 Table 1 score & recalculates standings!
    const headApprove = await apiReq<{
      ok: boolean;
      request: { status: string };
      swissStandings: Array<{ playerId: string; wins: number; losses: number }>;
      matchState: { p1Score: number; p2Score: number; winnerId: string };
    }>(
      'POST',
      `/api/tournaments/${tid}/corrections/${corr.data.request.requestId}/review`,
      {
        action: 'APPROVE',
        reviewedByJudgeId: 'judge-head',
        reviewNote: '核對雙方計分紙無誤，批准更正',
      },
      benjOrg.cookie,
    );
    expect(headApprove.status).toBe(200);
    expect(headApprove.data.request.status).toBe('APPROVED');
    expect(headApprove.data.matchState.p1Score).toBe(2);
    expect(headApprove.data.matchState.p2Score).toBe(4);
    expect(headApprove.data.matchState.winnerId).toBe(r1t1.p2Id);
    expect(headApprove.data.swissStandings.find((s) => s.playerId === r1t1.p2Id)?.wins).toBe(1);
    expect(headApprove.data.swissStandings.find((s) => s.playerId === r1t1.p1Id)?.losses).toBe(1);

    // Delete assistant judge succeeds
    const delAsst = await apiReq<{ ok: boolean; removedJudgeId: string; judges: unknown[] }>(
      'DELETE',
      `/api/tournaments/${tid}/judges/${asstId}`,
      undefined,
      benjOrg.cookie,
    );
    expect(delAsst.status).toBe(200);
    expect(delAsst.data.removedJudgeId).toBe(asstId);
    expect(delAsst.data.judges).toHaveLength(1);
  });

  it('24. operates Live Timed Ranked Queue Pool on seeded hk-mk-ranked-live (queue transitions, matchmake free tables, record & ELO recalc)', async () => {
    const namOrg = await loginViaDemo('nam_mk');
    const initial = await apiReq<{
      tournament: { id: string; name: string; stadiumCount: number };
      players: Array<{ playerId: string; playerStatus: string; activeTableNumber: number | null }>;
      timedRankedQueue: Record<string, { status: string; activeTableNumber?: number | null }>;
      timedRankedActiveMatches: Array<{ matchId: string; tableNumber: number; p1Id: string; p2Id: string }>;
      timedRankedStandings: Array<{ playerId: string; rating: number; matchesPlayed: number }>;
    }>('GET', '/api/tournaments/hk-mk-ranked-live');

    expect(initial.status).toBe(200);
    expect(initial.data.tournament.name).toContain('旺角週五限時排位賽 (LIVE)');
    expect(initial.data.players).toHaveLength(12);
    expect(initial.data.timedRankedActiveMatches).toHaveLength(1);
    expect(initial.data.timedRankedActiveMatches[0]!.tableNumber).toBe(1);

    const queueValues = Object.values(initial.data.timedRankedQueue);
    expect(queueValues.filter((q) => q.status === 'IN_MATCH')).toHaveLength(2);
    expect(queueValues.filter((q) => q.status === 'QUEUED')).toHaveLength(8);
    expect(queueValues.filter((q) => q.status === 'RESTING')).toHaveLength(2);

    // IN_MATCH player cannot change queue status -> 409 PLAYER_IN_MATCH
    const activeMatch = initial.data.timedRankedActiveMatches[0]!;
    const blockInMatch = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/ranked/queue',
      { playerId: activeMatch.p1Id, status: 'RESTING' },
      namOrg.cookie,
    );
    expect(blockInMatch.status).toBe(409);
    expect(blockInMatch.data.error).toBe('PLAYER_IN_MATCH');

    // Move resting p11 -> QUEUED; drop p12 -> blocked from queueing (409)
    const queueP11 = await apiReq<{ ok: boolean; queueEntry: { status: string } }>(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/ranked/queue',
      { playerId: 'hk-mk-ranked-live-p11', status: 'QUEUED' },
      namOrg.cookie,
    );
    expect(queueP11.status).toBe(200);
    expect(queueP11.data.queueEntry.status).toBe('QUEUED');

    await apiReq(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/players/hk-mk-ranked-live-p12/drop',
      { reason: '提早收隊' },
      namOrg.cookie,
    );
    const blockDropped = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/ranked/queue',
      { playerId: 'hk-mk-ranked-live-p12', status: 'QUEUED' },
      namOrg.cookie,
    );
    expect(blockDropped.status).toBe(409);
    expect(blockDropped.data.error).toBe('PLAYER_DROPPED');

    // Auto-matchmake across 3 free tables (Tables 2, 3, 4) -> assigns 6 of 9 queued players, 3 waiting!
    const mm = await apiReq<{
      ok: boolean;
      assignments: Array<{ matchId: string; tableNumber: number; p1Id: string; p2Id: string }>;
      waitingPlayerIds: string[];
      detail: {
        timedRankedActiveMatches: Array<{ tableNumber: number }>;
      };
    }>(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/ranked/matchmake',
      { allowRematches: false },
      namOrg.cookie,
    );
    expect(mm.status).toBe(200);
    expect(mm.data.assignments).toHaveLength(3);
    expect(mm.data.assignments.map((a) => a.tableNumber)).toEqual([2, 3, 4]);
    expect(mm.data.waitingPlayerIds).toHaveLength(3);
    expect(mm.data.detail.timedRankedActiveMatches).toHaveLength(4);
    expect(mm.data.assignments.every((a) => a.p1Id !== 'hk-mk-ranked-live-p12' && a.p2Id !== 'hk-mk-ranked-live-p12')).toBe(
      true,
    );

    // Record Table 1 match -> updates ELO standings & returns p01/p02 to IDLE!
    const beforeRatingP1 = initial.data.timedRankedStandings.find((s) => s.playerId === activeMatch.p1Id)!.rating;
    const rec = await apiReq<{
      ok: boolean;
      timedRankedStandings: Array<{ playerId: string; rating: number; matchesPlayed: number }>;
      timedRankedQueue: Record<string, { status: string }>;
      timedRankedActiveMatches: Array<{ matchId: string }>;
    }>(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/ranked/record',
      {
        matchId: activeMatch.matchId,
        winnerId: activeMatch.p1Id,
        p1Score: 4,
        p2Score: 2,
        judgeId: 'judge-asst-mk',
      },
      namOrg.cookie,
    );
    expect(rec.status).toBe(200);
    const afterRatingP1 = rec.data.timedRankedStandings.find((s) => s.playerId === activeMatch.p1Id)!.rating;
    expect(afterRatingP1).toBeGreaterThan(beforeRatingP1);
    expect(rec.data.timedRankedQueue[activeMatch.p1Id]?.status).toBe('IDLE');
    expect(rec.data.timedRankedQueue[activeMatch.p2Id]?.status).toBe('IDLE');
    expect(rec.data.timedRankedActiveMatches.some((m) => m.matchId === activeMatch.matchId)).toBe(false);
  });

  it('25. serves Regional Community Leaderboard (18 HK/TW/JP/SEA/CN bladers, tier points, filters) & accepts result submissions', async () => {
    const lb = await apiReq<{
      isUnofficialCommunityRanking: boolean;
      disclaimer: string;
      tierPointsTable: Record<string, Record<string, number>>;
      total: number;
      entries: Array<{
        rank: number;
        playerName: string;
        handle: string;
        region: string;
        totalPoints: number;
        validEventsCount: number;
        verified: boolean;
        recentResults: Array<{ eventName: string; tier: string; placement: number; points: number }>;
      }>;
    }>('GET', '/api/leaderboard');

    expect(lb.status).toBe(200);
    expect(lb.data.isUnofficialCommunityRanking).toBe(true);
    expect(lb.data.disclaimer).toBeTruthy();
    expect(lb.data.tierPointsTable['GP']!['1']).toBe(100);
    expect(lb.data.tierPointsTable['S1']!['2']).toBe(7);
    expect(lb.data.total).toBe(18);
    expect(lb.data.entries.every((e) => e.verified === true)).toBe(true);

    // Check required HK community legends seeded
    const names = lb.data.entries.map((e) => e.playerName);
    for (const mustHave of ['Benj', '粘粘', 'sam神教教主', 'Jay', '火柴']) {
      expect(names).toContain(mustHave);
    }
    const benj = lb.data.entries.find((e) => e.playerName === 'Benj')!;
    expect(benj.recentResults.some((r) => r.eventName.includes('MOMO') && r.tier === 'S1' && r.placement === 2 && r.points === 7)).toBe(
      true,
    );

    // Filter by region=HK & tier=GP & q=Benj
    const hkOnly = await apiReq<{ entries: Array<{ region: string }>; total: number }>(
      'GET',
      '/api/leaderboard?region=HK',
    );
    expect(hkOnly.status).toBe(200);
    expect(hkOnly.data.total).toBeGreaterThanOrEqual(5);
    expect(hkOnly.data.entries.every((e) => e.region === 'HK')).toBe(true);

    const gpOnly = await apiReq<{
      entries: Array<{ recentResults: Array<{ tier: string }> }>;
      total: number;
    }>('GET', '/api/leaderboard?tier=GP');
    expect(gpOnly.status).toBe(200);
    expect(gpOnly.data.total).toBeGreaterThanOrEqual(4);
    expect(gpOnly.data.entries.every((e) => e.recentResults.every((r) => r.tier === 'GP'))).toBe(true);

    const qBenj = await apiReq<{ entries: Array<{ playerName: string }>; total: number }>(
      'GET',
      '/api/leaderboard?q=Benj',
    );
    expect(qBenj.status).toBe(200);
    expect(qBenj.data.total).toBe(1);
    expect(qBenj.data.entries[0]!.playerName).toBe('Benj');

    // Submit a new community result for verification (authenticated user)
    const benjSession = await loginViaDemo('benj_hk');
    const submit = await apiReq<{
      ok: boolean;
      submission: { submissionId: string; estimatedPoints: number; status: string };
      pendingSubmissionsCount: number;
    }>(
      'POST',
      '/api/leaderboard/submit',
      {
        playerName: '旺角新星 Neo',
        handle: 'mk_neo_x',
        region: 'HK',
        district: '旺角 Mong Kok',
        eventName: '旺角信和週末 G3 交流賽',
        tier: 'G3',
        placement: 1,
        date: '2026-04-01',
      },
      benjSession.cookie,
    );
    expect(submit.status).toBe(201);
    expect(submit.data.ok).toBe(true);
    expect(submit.data.submission.estimatedPoints).toBe(20);
    expect(submit.data.submission.status).toBe('PENDING_VERIFICATION');
    expect(submit.data.pendingSubmissionsCount).toBe(1);
  });
});
