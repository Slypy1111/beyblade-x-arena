import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp, type BuiltArenaApp } from '../app.js';

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] ?? '';
}

describe('Beyblade X Arena v5 Community, Clubs, My Events, Honest Pulse & Certified Referees', () => {
  let built: BuiltArenaApp;
  let baseUrl: string;
  let wsBaseUrl: string;
  let tempDir: string;
  let tempStorePath: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-v5-test-'));
    tempStorePath = path.join(tempDir, 'store.json');
    built = await buildApp({ storePath: tempStorePath, logger: false });
    const address = await built.app.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = address;
    wsBaseUrl = address.replace(/^http/, 'ws');
  });

  afterAll(async () => {
    await built.app.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function apiReq<T>(
    method: string,
    urlPath: string,
    options: { body?: unknown; cookie?: string } = {},
  ): Promise<{ status: number; data: T; headers: Headers }> {
    const headers: Record<string, string> = {};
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
    user: { bladerId: string; handle: string; displayName: string; primaryClubId?: string | null };
  }> {
    const res = await apiReq<{
      ok: boolean;
      user: { bladerId: string; handle: string; displayName: string; primaryClubId?: string | null };
      safeReturnTo: string;
    }>('POST', '/api/auth/demo-login', { body: { handle } });
    expect(res.status).toBe(200);
    expect(res.data.ok).toBe(true);
    return {
      cookie: extractCookiePair(res.headers.get('set-cookie')),
      user: res.data.user,
    };
  }

  async function loginViaOtp(email: string, handle: string, displayName: string): Promise<{
    cookie: string;
    user: { bladerId: string; handle: string; displayName: string };
  }> {
    const reqRes = await apiReq<{ devOtpPreview: string }>('POST', '/api/auth/otp/request', {
      body: { email },
    });
    expect(reqRes.status).toBe(200);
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

  it('26. extends auth returnTo allowlist for v5 routes, supports dev demo-login, serves /api/me/tournaments & /api/events/square with per-user archive isolation', async () => {
    // Allowlist permits /events, /clubs, /clubs/:id, /referees, /referees/:sub
    for (const goodPath of ['/events', '/clubs', '/clubs/club-hk-kowloon', '/referees', '/referees/apply']) {
      const r = await apiReq<{ ok: boolean }>('POST', '/api/auth/otp/request', {
        body: { email: 'v5-allowlist@example.com', returnTo: goodPath },
      });
      expect(r.status).toBe(200);
      expect(r.data.ok).toBe(true);
    }

    // Logged-out /api/me/tournaments returns 401 AUTH_REQUIRED
    const unauthEvents = await apiReq<{ error: string }>('GET', '/api/me/tournaments');
    expect(unauthEvents.status).toBe(401);
    expect(unauthEvents.data.error).toBe('AUTH_REQUIRED');

    // Public /api/events/square returns PUBLIC_GLOBE non-completed events immediately for logged-out visitors
    const publicSquare = await apiReq<{
      total: number;
      events: Array<{
        tournament: { id: string; visibility: string; status: string };
        seatsRemaining: number;
        myRegistrationStatus: string;
      }>;
    }>('GET', '/api/events/square');
    expect(publicSquare.status).toBe(200);
    expect(publicSquare.data.total).toBeGreaterThanOrEqual(9);
    expect(publicSquare.data.events.every((e) => e.tournament.visibility === 'PUBLIC_GLOBE')).toBe(true);
    expect(publicSquare.data.events.every((e) => e.tournament.status !== 'COMPLETED')).toBe(true);
    expect(publicSquare.data.events.some((e) => e.tournament.id === 'hk-wc-cx-open')).toBe(true);

    // 1-click demo login defaults to @benj_hk
    const benj = await loginViaDemo();
    expect(benj.user.handle).toBe('benj_hk');
    expect(benj.user.bladerId).toBe('bld_hk_benj');
    expect(benj.user.primaryClubId).toBe('club-hk-kowloon');

    // Create a PRIVATE_INVITE_ONLY tournament + invalid startsAt fallback check
    const privCreated = await apiReq<{
      id: string;
      joinCode: string;
      tournament: { visibility: string; startsAt: string; creationMode: string; registrationMode: string };
    }>('POST', '/api/tournaments', {
      cookie: benj.cookie,
      body: {
        name: '私密球會內測賽 Private Test',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 2,
        seatCap: 2,
        swissRounds: 2,
        startMode: 'REGISTRATION_OPEN',
        visibility: 'PRIVATE_INVITE_ONLY',
        startsAt: 'not-a-valid-date',
        creationMode: 'CUSTOM',
        registrationMode: 'ONSITE_WALKIN',
        clubId: 'club-hk-kowloon',
        eventTier: 'S1',
      },
    });
    expect(privCreated.status).toBe(201);
    expect(Date.parse(privCreated.data.tournament.startsAt)).not.toBeNaN();
    expect(privCreated.data.tournament.creationMode).toBe('CUSTOM');
    expect(privCreated.data.tournament.registrationMode).toBe('ONSITE_WALKIN');

    // GET /api/tournaments?publicOnly=true NEVER leaks PRIVATE_INVITE_ONLY
    const publicOnlyList = await apiReq<{
      tournaments: Array<{ id: string; visibility: string }>;
    }>('GET', '/api/tournaments?publicOnly=true');
    expect(publicOnlyList.status).toBe(200);
    expect(publicOnlyList.data.tournaments.some((t) => t.id === privCreated.data.id)).toBe(false);
    expect(publicOnlyList.data.tournaments.every((t) => t.visibility === 'PUBLIC_GLOBE')).toBe(true);

    // Fill the 2-seat private event and put a 3rd user on the WAITLIST to verify waitlist appears in registered[]
    const pA = await loginViaOtp('wl.a@example.com', 'wl_player_a', '候補測試A');
    const pB = await loginViaOtp('wl.b@example.com', 'wl_player_b', '候補測試B');
    const pWait = await loginViaOtp('wl.c@example.com', 'wl_player_c', '候補測試C');

    await apiReq('POST', `/api/join/${privCreated.data.joinCode}/register`, {
      cookie: pA.cookie,
      body: { reserveSeatWithoutDeck: true },
    });
    await apiReq('POST', `/api/join/${privCreated.data.joinCode}/register`, {
      cookie: pB.cookie,
      body: { reserveSeatWithoutDeck: true },
    });
    const wlReg = await apiReq<{ status: string; waitlistPosition: number }>(
      'POST',
      `/api/join/${privCreated.data.joinCode}/register`,
      {
        cookie: pWait.cookie,
        body: { reserveSeatWithoutDeck: true },
      },
    );
    expect(wlReg.status).toBe(201);
    expect(wlReg.data.status).toBe('WAITLIST');
    expect(wlReg.data.waitlistPosition).toBe(1);

    const waitUserHub = await apiReq<{
      registered: Array<{
        tournament: { id: string };
        isWaitlisted: boolean;
        waitlistPosition: number | null;
        playerOperationalStatus: string;
      }>;
      eventSquare: Array<{ tournament: { id: string; visibility: string } }>;
    }>('GET', '/api/me/tournaments', { cookie: pWait.cookie });
    expect(waitUserHub.status).toBe(200);
    const wlEntry = waitUserHub.data.registered.find((r) => r.tournament.id === privCreated.data.id);
    expect(wlEntry).toBeDefined();
    expect(wlEntry!.isWaitlisted).toBe(true);
    expect(wlEntry!.waitlistPosition).toBe(1);
    expect(wlEntry!.playerOperationalStatus).toBe('WAITLISTED');
    // Private event MUST NOT leak into eventSquare
    expect(waitUserHub.data.eventSquare.some((e) => e.tournament.id === privCreated.data.id)).toBe(false);

    // Check @benj_hk rich pre-seeded hub: registered + managed (HEAD_JUDGE + ASSISTANT_JUDGE) + eventSquare
    const benjHub = await apiReq<{
      registered: Array<{ tournament: { id: string }; lifecycleBucket: string }>;
      managed: Array<{ tournament: { id: string }; managementRole: string; lifecycleBucket: string }>;
      eventSquare: Array<{ tournament: { id: string; visibility: string }; myRegistrationStatus: string }>;
      counts: { registered: number; managed: number; eventSquare: number; archivedCount: number };
    }>('GET', '/api/me/tournaments', { cookie: benj.cookie });
    expect(benjHub.status).toBe(200);

    const regIds = benjHub.data.registered.map((r) => r.tournament.id);
    expect(regIds).toEqual(
      expect.arrayContaining(['hk-mk-ranked-live', 'hk-wc-cx-open', 'hk-momo-s1-18', 'hk-ux10-ranked-19']),
    );
    const mgdById = new Map(benjHub.data.managed.map((m) => [m.tournament.id, m.managementRole]));
    expect(mgdById.get('hk-wc-cx-open')).toBe('HEAD_JUDGE');
    expect(mgdById.get('hk-mk-gp-35')).toBe('ASSISTANT_JUDGE');
    expect(mgdById.get('hk-kt-rr-6')).toBe('ASSISTANT_JUDGE');
    expect(benjHub.data.eventSquare.every((e) => e.tournament.visibility === 'PUBLIC_GLOBE')).toBe(true);
    expect(benjHub.data.eventSquare.some((e) => e.tournament.id === privCreated.data.id)).toBe(false);

    // Per-user soft archive isolation: archive hk-momo-s1-18 for Benj ONLY -> never mutates tournament or affects others
    const archRes = await apiReq<{ ok: boolean; archivedCount: number }>(
      'POST',
      '/api/me/tournaments/archive',
      {
        cookie: benj.cookie,
        body: { tournamentIds: ['hk-momo-s1-18'], scope: 'REGISTERED' },
      },
    );
    expect(archRes.status).toBe(200);
    expect(archRes.data.archivedCount).toBe(1);

    const benjAfterArch = await apiReq<{
      registered: Array<{ tournament: { id: string } }>;
      counts: { archivedCount: number };
    }>('GET', '/api/me/tournaments', { cookie: benj.cookie });
    expect(benjAfterArch.data.registered.some((r) => r.tournament.id === 'hk-momo-s1-18')).toBe(false);
    expect(benjAfterArch.data.counts.archivedCount).toBe(1);

    // Tournament still exists intact globally!
    const momoStillExists = await apiReq<{ tournament: { id: string } }>('GET', '/api/tournaments/hk-momo-s1-18');
    expect(momoStillExists.status).toBe(200);
    expect(momoStillExists.data.tournament.id).toBe('hk-momo-s1-18');

    // Undo archive restores hk-momo-s1-18 cleanly
    const undoArch = await apiReq<{ ok: boolean; archivedCount: number }>(
      'POST',
      '/api/me/tournaments/archive',
      {
        cookie: benj.cookie,
        body: { tournamentIds: ['hk-momo-s1-18'], scope: 'REGISTERED', undo: true },
      },
    );
    expect(undoArch.status).toBe(200);
    expect(undoArch.data.archivedCount).toBe(0);
  });

  it('27. serves honest DB-backed /api/pulse with zero RNG and live WebSocket connection tracking', async () => {
    const pulse1 = await apiReq<{
      generatedAt: string;
      liveConcurrentSessions: number;
      liveHeadcountThreshold: number;
      showLiveHeadcount: boolean;
      verifiedStoresCount: number;
      activeTournamentsCount: number;
      totalTournamentsCount: number;
      verifiedLeaderboardBladersCount: number;
      activeClubsCount: number;
      certifiedRefereesCount: number;
      totalRecordedMatchesCount: number;
      openSeatsUpcomingCount: number;
      recentActivities: Array<{ id: string; type: string; title: string; linkPath: string }>;
    }>('GET', '/api/pulse');

    expect(pulse1.status).toBe(200);
    expect(pulse1.data.liveConcurrentSessions).toBe(0);
    expect(pulse1.data.liveHeadcountThreshold).toBe(25);
    expect(pulse1.data.showLiveHeadcount).toBe(false);
    expect(pulse1.data.verifiedStoresCount).toBeGreaterThan(50);
    expect(pulse1.data.activeTournamentsCount).toBeGreaterThanOrEqual(10);
    expect(pulse1.data.totalTournamentsCount).toBeGreaterThanOrEqual(12);
    expect(pulse1.data.verifiedLeaderboardBladersCount).toBe(18);
    expect(pulse1.data.activeClubsCount).toBe(6);
    expect(pulse1.data.certifiedRefereesCount).toBe(6);
    expect(pulse1.data.totalRecordedMatchesCount).toBeGreaterThan(200);
    expect(pulse1.data.openSeatsUpcomingCount).toBeGreaterThanOrEqual(20);
    expect(pulse1.data.recentActivities.length).toBeGreaterThan(0);

    // Open a real WebSocket client and confirm liveConcurrentSessions increments accurately from 0 -> 1
    const ws = new WebSocket(`${wsBaseUrl}/ws?tournamentId=hk-mk-gp-35&surface=WEB`);
    await new Promise<void>((resolve, reject) => {
      ws.once('message', () => resolve());
      ws.once('error', reject);
    });

    const pulseWithWs = await apiReq<{
      liveConcurrentSessions: number;
      showLiveHeadcount: boolean;
    }>('GET', '/api/pulse');
    expect(pulseWithWs.data.liveConcurrentSessions).toBe(1);
    expect(pulseWithWs.data.showLiveHeadcount).toBe(false);

    ws.close();
    await new Promise<void>((resolve) => ws.once('close', () => resolve()));
  });

  it('28. enforces Club RBAC (403), social allowlist hygiene (400), last-founder leave guard (409), primary-club lock, and Anti-Zerg Club Leaderboard', async () => {
    const benj = await loginViaDemo('benj_hk'); // FOUNDER of club-hk-kowloon
    const lamh = await loginViaDemo('lamh_hk'); // FOUNDER of club-hk-island-spin (NOT officer of KLN)
    const outsider = await loginViaOtp('club.rookie@example.com', 'club_rookie_v5', '球會新血');

    // Public Club Square returns all 6 seeded clubs
    const clubList = await apiReq<{
      total: number;
      clubs: Array<{ clubId: string; tag: string; weightedScore: number; memberCount: number }>;
    }>('GET', '/api/clubs');
    expect(clubList.status).toBe(200);
    expect(clubList.data.total).toBe(6);
    const seededClubIds = clubList.data.clubs.map((c) => c.clubId);
    expect(seededClubIds).toEqual(
      expect.arrayContaining([
        'club-hk-kowloon',
        'club-hk-kt-xtreme',
        'club-hk-island-spin',
        'club-hk-ssp-casual',
        'club-tw-tpe-metal',
        'club-jp-akiba-x',
      ]),
    );

    // Anti-Zerg Club Leaderboard: smaller elite HK clubs MUST outrank 12-member casual club-hk-ssp-casual!
    const hkClubLb = await apiReq<{
      activeQuorumMin: number;
      disclaimer: string;
      weightingExplanation: string;
      clubs: Array<{
        rank: number;
        clubId: string;
        weightedScore: number;
        primaryMemberCount: number;
        qualified: boolean;
      }>;
    }>('GET', '/api/leaderboard/clubs?region=HK');
    expect(hkClubLb.status).toBe(200);
    expect(hkClubLb.data.activeQuorumMin).toBe(3);
    expect(hkClubLb.data.clubs).toHaveLength(4);

    const klnRow = hkClubLb.data.clubs.find((c) => c.clubId === 'club-hk-kowloon')!;
    const ktxRow = hkClubLb.data.clubs.find((c) => c.clubId === 'club-hk-kt-xtreme')!;
    const hkiRow = hkClubLb.data.clubs.find((c) => c.clubId === 'club-hk-island-spin')!;
    const sspRow = hkClubLb.data.clubs.find((c) => c.clubId === 'club-hk-ssp-casual')!;
    expect(sspRow.primaryMemberCount).toBe(12);
    expect(klnRow.primaryMemberCount).toBe(6);
    expect(klnRow.qualified).toBe(true);
    expect(sspRow.qualified).toBe(true);
    expect(klnRow.rank).toBeLessThan(sspRow.rank);
    expect(ktxRow.rank).toBeLessThan(sspRow.rank);
    expect(hkiRow.rank).toBeLessThan(sspRow.rank);
    expect(klnRow.weightedScore).toBeGreaterThan(sspRow.weightedScore);

    // Non-officer (lamh) blocked 403 on KLN settings & announcement creation
    const patchForbidden = await apiReq<{ error: string }>('PATCH', '/api/clubs/club-hk-kowloon', {
      cookie: lamh.cookie,
      body: { bio: 'Unauthorized edit' },
    });
    expect(patchForbidden.status).toBe(403);
    expect(patchForbidden.data.error).toBe('CLUB_FORBIDDEN');

    const annForbidden = await apiReq<{ error: string }>(
      'POST',
      '/api/clubs/club-hk-kowloon/announcements',
      {
        cookie: lamh.cookie,
        body: { title: 'Spam', body: 'Should fail' },
      },
    );
    expect(annForbidden.status).toBe(403);
    expect(annForbidden.data.error).toBe('CLUB_FORBIDDEN');

    // Social link hygiene: javascript: and bit.ly rejected with HTTP 400!
    const badJsClub = await apiReq<{ error: string }>('POST', '/api/clubs', {
      cookie: outsider.cookie,
      body: {
        name: '釣魚測試會',
        tag: 'BAD',
        region: 'HK',
        city: 'Hong Kong',
        district: '旺角 Mong Kok',
        socialChannels: [
          { platform: 'WHATSAPP', kind: 'URL', value: 'javascript:alert(1)' },
        ],
      },
    });
    expect(badJsClub.status).toBe(400);
    expect(badJsClub.data.error).toBe('INVALID_SOCIAL_CHANNEL');

    const badShortener = await apiReq<{ error: string }>('POST', '/api/clubs', {
      cookie: outsider.cookie,
      body: {
        name: '短網址測試會',
        tag: 'SHT',
        region: 'HK',
        city: 'Hong Kong',
        district: '旺角 Mong Kok',
        socialChannels: [
          { platform: 'WHATSAPP', kind: 'URL', value: 'https://bit.ly/fake-whatsapp' },
        ],
      },
    });
    expect(badShortener.status).toBe(400);
    expect(badShortener.data.error).toBe('INVALID_SOCIAL_CHANNEL');

    // Valid club creation succeeds with allowlisted WhatsApp URL
    const createdClub = await apiReq<{
      ok: boolean;
      club: { clubId: string; tag: string };
      membership: { role: string; isPrimaryClub: boolean };
    }>('POST', '/api/clubs', {
      cookie: outsider.cookie,
      body: {
        name: '沙田極速陀螺社',
        tag: 'STX',
        region: 'HK',
        city: 'Hong Kong',
        district: '沙田 Sha Tin',
        bio: '沙田新城市週末實戰聚會',
        socialChannels: [
          { platform: 'WHATSAPP', kind: 'URL', value: 'https://chat.whatsapp.com/ShaTinXtreme2026' },
        ],
      },
    });
    expect(createdClub.status).toBe(201);
    expect(createdClub.data.membership.role).toBe('FOUNDER');
    expect(createdClub.data.membership.isPrimaryClub).toBe(true);
    const stxClubId = createdClub.data.club.clubId;

    // Last Founder cannot leave -> HTTP 409 LAST_FOUNDER_TRANSFER_REQUIRED!
    const lastFounderLeave = await apiReq<{ error: string }>(
      'POST',
      `/api/clubs/${stxClubId}/leave`,
      { cookie: outsider.cookie },
    );
    expect(lastFounderLeave.status).toBe(409);
    expect(lastFounderLeave.data.error).toBe('LAST_FOUNDER_TRANSFER_REQUIRED');

    // Outsider applies to join club-hk-kowloon -> Benj approves -> outsider switches Primary Club to KLN (0 double-counting!)
    const joinReq = await apiReq<{ ok: boolean; request: { requestId: string; status: string } }>(
      'POST',
      '/api/clubs/club-hk-kowloon/join-requests',
      {
        cookie: outsider.cookie,
        body: { message: '每週五可出席旺角團練！' },
      },
    );
    expect(joinReq.status).toBe(201);
    expect(joinReq.data.request.status).toBe('PENDING');

    const approved = await apiReq<{
      ok: boolean;
      request: { status: string };
      membership: { clubId: string; isPrimaryClub: boolean };
    }>(
      'POST',
      `/api/clubs/club-hk-kowloon/join-requests/${joinReq.data.request.requestId}/review`,
      {
        cookie: benj.cookie,
        body: { action: 'APPROVE' },
      },
    );
    expect(approved.status).toBe(200);
    expect(approved.data.request.status).toBe('APPROVED');
    // Still keeps STX as primary until explicitly switched -> 0 double-counting!
    expect(approved.data.membership.isPrimaryClub).toBe(false);

    // Switch primary club to club-hk-kowloon
    const switched = await apiReq<{ ok: boolean; primaryClubId: string }>(
      'POST',
      '/api/clubs/club-hk-kowloon/primary',
      { cookie: outsider.cookie },
    );
    expect(switched.status).toBe(200);
    expect(switched.data.primaryClubId).toBe('club-hk-kowloon');

    const myClubsAfterSwitch = await apiReq<{
      primaryClubId: string;
      myClubs: Array<{ clubId: string; myIsPrimaryClub: boolean }>;
    }>('GET', '/api/me/clubs', { cookie: outsider.cookie });
    expect(myClubsAfterSwitch.status).toBe(200);
    expect(myClubsAfterSwitch.data.primaryClubId).toBe('club-hk-kowloon');
    // Strictly ONE primary club across all memberships!
    expect(myClubsAfterSwitch.data.myClubs.filter((c) => c.myIsPrimaryClub)).toHaveLength(1);
    expect(
      myClubsAfterSwitch.data.myClubs.find((c) => c.clubId === 'club-hk-kowloon')?.myIsPrimaryClub,
    ).toBe(true);
    expect(
      myClubsAfterSwitch.data.myClubs.find((c) => c.clubId === stxClubId)?.myIsPrimaryClub,
    ).toBe(false);

    // Benj creates & deletes an announcement cleanly
    const newAnn = await apiReq<{
      ok: boolean;
      announcement: { announcementId: string; pinned: boolean };
    }>('POST', '/api/clubs/club-hk-kowloon/announcements', {
      cookie: benj.cookie,
      body: { title: '測試公告', body: '本週五信和見！', pinned: true },
    });
    expect(newAnn.status).toBe(201);
    const delAnn = await apiReq<{ ok: boolean }>(
      'DELETE',
      `/api/clubs/club-hk-kowloon/announcements/${newAnn.data.announcement.announcementId}`,
      { cookie: benj.cookie },
    );
    expect(delAnn.status).toBe(200);
  });

  it('29. runs free Referee quiz certification (ignoring forged certLevel), enforces self-match 403 COI, witness booking 409 COI, clean witness ACCEPT -> managed[] -> COMPLETE_SETTLED, and unwitnessed GP/G1 cap', async () => {
    // 29a. Quiz hides correctIndex & explanationZh
    const quiz = await apiReq<{
      passThresholdPct: number;
      certificationFeeHkd: number;
      questions: Array<Record<string, unknown>>;
    }>('GET', '/api/referees/quiz');
    expect(quiz.status).toBe(200);
    expect(quiz.data.certificationFeeHkd).toBe(0);
    expect(quiz.data.questions).toHaveLength(5);
    for (const q of quiz.data.questions) {
      expect('correctIndex' in q).toBe(false);
      expect('explanationZh' in q).toBe(false);
    }

    // 29b. Fresh user submits perfect quiz + FORGED certLevel: 'L3_WITNESS' -> server MUST return L1_TABLE!
    const rookieRef = await loginViaOtp('new.referee@example.com', 'rookie_ref_v5', '新晉裁判阿迪');
    const applyRes = await apiReq<{
      ok: boolean;
      feeHkd: number;
      quizResult: { scorePct: number; passed: boolean };
      profile: {
        certLevel: string;
        officiatedMatches: number;
        rateCard: { settlementMode: string; amountHkd: number | null };
      };
    }>('POST', '/api/referees/apply', {
      cookie: rookieRef.cookie,
      body: {
        certLevel: 'L3_WITNESS', // Forged client field — MUST be ignored!
        quizAnswers: [0, 1, 1, 2, 2],
        districts: ['旺角 Mong Kok'],
        languages: ['zh-HK', 'en'],
        bio: '熱愛公平競技的新晉桌裁',
        rateCard: {
          billingUnit: 'HOURLY',
          amountHkd: 100,
          travelNote: '旺角線免車馬費',
          availableForWitness: true,
        },
      },
    });
    expect(applyRes.status).toBe(201);
    expect(applyRes.data.feeHkd).toBe(0);
    expect(applyRes.data.quizResult.scorePct).toBe(100);
    expect(applyRes.data.quizResult.passed).toBe(true);
    expect(applyRes.data.profile.certLevel).toBe('L1_TABLE');
    expect(applyRes.data.profile.rateCard.settlementMode).toBe('OFFLINE_DIRECT_NON_CUSTODIAL');

    // Update rate card
    const patchRate = await apiReq<{
      ok: boolean;
      profile: { rateCard: { amountHkd: number; settlementMode: string } };
    }>('PATCH', '/api/referees/me/rate-card', {
      cookie: rookieRef.cookie,
      body: { amountHkd: 120 },
    });
    expect(patchRate.status).toBe(200);
    expect(patchRate.data.profile.rateCard.amountHkd).toBe(120);
    expect(patchRate.data.profile.rateCard.settlementMode).toBe('OFFLINE_DIRECT_NON_CUSTODIAL');

    // 29c. Self-match scoring COI -> HTTP 403 REFEREE_CONFLICT_SELF_MATCH!
    const benj = await loginViaDemo('benj_hk');
    const nam = await loginViaDemo('nam_mk');

    // Benj is player p01 in hk-mk-ranked-live Table 1 active match (Benj vs 粘粘) -> scoring it as Benj MUST throw 403!
    const rankedDetail = await apiReq<{
      timedRankedActiveMatches: Array<{ matchId: string; p1Id: string; p2Id: string }>;
    }>('GET', '/api/tournaments/hk-mk-ranked-live');
    const benjRankedMatch = rankedDetail.data.timedRankedActiveMatches[0]!;
    const selfRanked = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-mk-ranked-live/ranked/record',
      {
        cookie: benj.cookie,
        body: {
          matchId: benjRankedMatch.matchId,
          winnerId: benjRankedMatch.p1Id,
          p1Score: 4,
          p2Score: 1,
        },
      },
    );
    expect(selfRanked.status).toBe(403);
    expect(selfRanked.data.error).toBe('REFEREE_CONFLICT_SELF_MATCH');

    // Nam is player p10 in hk-mk-gp-35 UF match (卓楠 Nam vs 建邦 Pong) -> submitJudgeCommand as Nam MUST throw 403!
    const selfCmd = await apiReq<{ error: string }>(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        cookie: nam.cookie,
        body: {
          commandId: 'cmd-coi-self-uf-1',
          matchId: 'UF',
          expectedVersion: 1,
          actorId: 'judge-head',
          actorRole: 'HEAD_JUDGE',
          payload: {
            type: 'RECORD_BOUT',
            boutIndex: 2,
            winnerSide: 'P1',
            finishType: 'SPIN',
            p1Slot: 1,
            p2Slot: 1,
          },
        },
      },
    );
    expect(selfCmd.status).toBe(403);
    expect(selfCmd.data.error).toBe('REFEREE_CONFLICT_SELF_MATCH');

    // Create a fresh Swiss tournament where Benj is organizer + registered player, start Swiss, and confirm self-match 403 on swiss/record!
    const coiSwiss = await apiReq<{ id: string; joinCode: string }>('POST', '/api/tournaments', {
      cookie: benj.cookie,
      body: {
        name: 'COI 測試 4人瑞士輪',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 2,
        seatCap: 4,
        swissRounds: 2,
        startMode: 'REGISTRATION_OPEN',
        clubId: 'club-hk-kowloon',
        eventTier: 'G1',
      },
    });
    expect(coiSwiss.status).toBe(201);
    const tid = coiSwiss.data.id;

    // Register 4 players incl. Benj + lamh
    const lamh = await loginViaDemo('lamh_hk');
    const u3 = await loginViaOtp('coi.p3@example.com', 'coi_p3_v5', 'COI選手3');
    const u4 = await loginViaOtp('coi.p4@example.com', 'coi_p4_v5', 'COI選手4');
    for (const c of [benj.cookie, lamh.cookie, u3.cookie, u4.cookie]) {
      const r = await apiReq('POST', `/api/join/${coiSwiss.data.joinCode}/register`, {
        cookie: c,
        body: { reserveSeatWithoutDeck: true },
      });
      expect(r.status).toBe(201);
    }

    // 29d. Witness Booking COI Violations -> HTTP 409 WITNESS_COI_VIOLATION!
    // (1) Referee is organizer (benj booking benj)
    const coiOrg = await apiReq<{ error: string; reason: string }>('POST', '/api/referees/bookings', {
      cookie: benj.cookie,
      body: {
        refereeBladerId: 'bld_hk_benj',
        bookingKind: 'TOURNAMENT_WITNESS',
        tournamentId: tid,
        eventName: 'COI 測試 4人瑞士輪',
        venue: '旺角信和 14/F',
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        feeSplitMode: 'HOST_PAID',
      },
    });
    expect(coiOrg.status).toBe(409);
    expect(coiOrg.data.error).toBe('WITNESS_COI_VIOLATION');
    expect(coiOrg.data.reason).toBe('REFEREE_IS_ORGANIZER');

    // (2) Referee is registered player (benj booking lamh who is registered in tid)
    const coiPlayer = await apiReq<{ error: string; reason: string }>('POST', '/api/referees/bookings', {
      cookie: benj.cookie,
      body: {
        refereeBladerId: 'bld_hk_lamh',
        bookingKind: 'TOURNAMENT_WITNESS',
        tournamentId: tid,
        eventName: 'COI 測試 4人瑞士輪',
        venue: '旺角信和 14/F',
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        feeSplitMode: 'HOST_PAID',
      },
    });
    expect(coiPlayer.status).toBe(409);
    expect(coiPlayer.data.error).toBe('WITNESS_COI_VIOLATION');
    expect(coiPlayer.data.reason).toBe('REFEREE_IS_PLAYER');

    // (3) Same primary club as tournament (benj booking nam_mk, both in club-hk-kowloon)
    const coiClub = await apiReq<{ error: string; reason: string }>('POST', '/api/referees/bookings', {
      cookie: benj.cookie,
      body: {
        refereeBladerId: 'bld_hk_nam_mk',
        bookingKind: 'TOURNAMENT_WITNESS',
        tournamentId: tid,
        eventName: 'COI 測試 4人瑞士輪',
        venue: '旺角信和 14/F',
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        feeSplitMode: 'HOST_PAID',
      },
    });
    expect(coiClub.status).toBe(409);
    expect(coiClub.data.error).toBe('WITNESS_COI_VIOLATION');
    expect(coiClub.data.reason).toBe('SAME_CLUB_AS_TOURNAMENT');

    // 29e. Clean non-COI Witness Booking: book independent L3 referee Miki (`bld_hk_ref_miki`) -> ACCEPT -> managed[] -> COMPLETE_SETTLED!
    const miki = await loginViaDemo('ref_miki_wc');
    const beforeMiki = await apiReq<{
      profile: { officiatedMatches: number; officiatedTournaments: number; certLevel: string };
    }>('GET', '/api/referees/me', { cookie: miki.cookie });
    const prevMatches = beforeMiki.data.profile.officiatedMatches;
    const prevTournaments = beforeMiki.data.profile.officiatedTournaments;

    const cleanBooking = await apiReq<{
      ok: boolean;
      booking: { bookingId: string; status: string; quotedFeeHkd: number; settlementMode: string };
    }>('POST', '/api/referees/bookings', {
      cookie: benj.cookie,
      body: {
        refereeBladerId: 'bld_hk_ref_miki',
        bookingKind: 'TOURNAMENT_WITNESS',
        tournamentId: tid,
        eventName: 'COI 測試 4人瑞士輪',
        venue: '旺角信和 14/F',
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        estimatedHours: 3,
        feeSplitMode: 'HOST_PAID',
        notes: '邀請獨立 L3 見證裁判全程執法',
      },
    });
    expect(cleanBooking.status).toBe(201);
    expect(cleanBooking.data.booking.status).toBe('PENDING');
    expect(cleanBooking.data.booking.quotedFeeHkd).toBe(450); // 150 HKD/h * 3h
    expect(cleanBooking.data.booking.settlementMode).toBe('OFFLINE_DIRECT_NON_CUSTODIAL');
    const bookingId = cleanBooking.data.booking.bookingId;

    // Requester CANNOT accept on referee's behalf -> 403
    const wrongAccept = await apiReq<{ error: string }>(
      'POST',
      `/api/referees/bookings/${bookingId}/respond`,
      { cookie: benj.cookie, body: { action: 'ACCEPT' } },
    );
    expect(wrongAccept.status).toBe(403);
    expect(wrongAccept.data.error).toBe('REFEREE_ONLY_ACTION');

    // Miki accepts -> auto-binds into tid.judges as WITNESS_REFEREE & appears in Miki's managed[]!
    const accepted = await apiReq<{
      ok: boolean;
      booking: { status: string };
      boundJudge: { judgeId: string; role: string; bladerId: string; assignedTables: string };
    }>('POST', `/api/referees/bookings/${bookingId}/respond`, {
      cookie: miki.cookie,
      body: { action: 'ACCEPT', note: '已確認到場執法，現場 PayMe 結算' },
    });
    expect(accepted.status).toBe(200);
    expect(accepted.data.booking.status).toBe('ACCEPTED');
    expect(accepted.data.boundJudge.role).toBe('WITNESS_REFEREE');
    expect(accepted.data.boundJudge.bladerId).toBe('bld_hk_ref_miki');
    expect(accepted.data.boundJudge.assignedTables).toBe('ALL');

    const mikiHub = await apiReq<{
      managed: Array<{ tournament: { id: string }; managementRole: string }>;
    }>('GET', '/api/me/tournaments', { cookie: miki.cookie });
    expect(mikiHub.status).toBe(200);
    const witnessedItem = mikiHub.data.managed.find((m) => m.tournament.id === tid);
    expect(witnessedItem).toBeDefined();
    expect(witnessedItem!.managementRole).toBe('WITNESS_REFEREE');

    // Start Swiss on tid -> verify self-match 403 for Benj AND clean scoring + originalScorerBladerId attribution for Miki!
    const started = await apiReq<{
      swissRounds: Array<{ pairings: Array<{ matchId: string; p1Id: string; p2Id: string }> }>;
      players: Array<{ playerId: string; bladerId?: string }>;
    }>('POST', `/api/tournaments/${tid}/start-swiss`, { cookie: benj.cookie, body: {} });
    expect(started.status).toBe(200);
    const benjPlayerId = started.data.players.find((p) => p.bladerId === 'bld_hk_benj')!.playerId;
    const benjPairing = started.data.swissRounds[0]!.pairings.find(
      (p) => p.p1Id === benjPlayerId || p.p2Id === benjPlayerId,
    )!;

    // Benj tries to score his own Swiss match -> 403 REFEREE_CONFLICT_SELF_MATCH
    const selfSwiss = await apiReq<{ error: string }>(
      'POST',
      `/api/tournaments/${tid}/swiss/record`,
      {
        cookie: benj.cookie,
        body: {
          matchId: benjPairing.matchId,
          winnerId: benjPlayerId,
          p1Score: 4,
          p2Score: 0,
          judgeId: 'judge-head',
        },
      },
    );
    expect(selfSwiss.status).toBe(403);
    expect(selfSwiss.data.error).toBe('REFEREE_CONFLICT_SELF_MATCH');

    // Miki (WITNESS_REFEREE) scores Benj's Swiss match cleanly -> records officiatedByBladerId
    const mikiScored = await apiReq<{
      ok: boolean;
      matchState: { officiatedByBladerId: string | null };
    }>('POST', `/api/tournaments/${tid}/swiss/record`, {
      cookie: miki.cookie,
      body: {
        matchId: benjPairing.matchId,
        winnerId: benjPairing.p1Id,
        p1Score: 4,
        p2Score: 1,
        judgeId: accepted.data.boundJudge.judgeId,
        autoAdvance: false,
      },
    });
    expect(mikiScored.status).toBe(200);
    expect(mikiScored.data.matchState.officiatedByBladerId).toBe('bld_hk_ref_miki');

    // Score correction preserves originalScorerBladerId!
    const corr = await apiReq<{
      request: { requestId: string; originalScorerBladerId: string | null };
    }>('POST', `/api/tournaments/${tid}/corrections`, {
      cookie: miki.cookie,
      body: {
        matchId: benjPairing.matchId,
        requestedByJudgeId: accepted.data.boundJudge.judgeId,
        proposedScoreP1: 4,
        proposedScoreP2: 2,
        proposedWinnerId: benjPairing.p1Id,
        reason: '複核記分紙後補回 P2 一分 Spin',
      },
    });
    expect(corr.status).toBe(201);
    expect(corr.data.request.originalScorerBladerId).toBe('bld_hk_ref_miki');

    const approvedCorr = await apiReq<{
      request: { status: string; originalScorerBladerId: string | null };
    }>('POST', `/api/tournaments/${tid}/corrections/${corr.data.request.requestId}/review`, {
      cookie: benj.cookie,
      body: { action: 'APPROVE', reviewedByJudgeId: 'judge-head' },
    });
    expect(approvedCorr.status).toBe(200);
    expect(approvedCorr.data.request.status).toBe('APPROVED');
    expect(approvedCorr.data.request.originalScorerBladerId).toBe('bld_hk_ref_miki');

    // Mark witness booking COMPLETE_SETTLED -> increments verified officiated stats & re-evaluates certLevel!
    const settled = await apiReq<{
      ok: boolean;
      booking: { status: string };
      refereeProfile: { officiatedMatches: number; officiatedTournaments: number; certLevel: string };
    }>('POST', `/api/referees/bookings/${bookingId}/respond`, {
      cookie: miki.cookie,
      body: { action: 'COMPLETE_SETTLED', note: '已線下 PayMe 結算完畢' },
    });
    expect(settled.status).toBe(200);
    expect(settled.data.booking.status).toBe('COMPLETED_SETTLED');
    expect(settled.data.refereeProfile.officiatedMatches).toBeGreaterThan(prevMatches);
    expect(settled.data.refereeProfile.officiatedTournaments).toBeGreaterThan(prevTournaments);
    expect(settled.data.refereeProfile.certLevel).toBe('L3_WITNESS');

    // 29f. Unwitnessed SELF_REPORTED GP/G1 leaderboard submission cap (never 1.0x!)
    const selfGp = await apiReq<{
      submission: { estimatedPoints: number; basePoints: number; multiplier: number; verificationLevel: string };
    }>('POST', '/api/leaderboard/submit', {
      cookie: benj.cookie,
      body: {
        playerName: '自報測試選手',
        handle: 'self_gp_tester',
        region: 'HK',
        eventName: '民間私約 GP 測試賽',
        tier: 'GP',
        placement: 1,
        verificationLevel: 'SELF_REPORTED',
        fieldSize: 16,
      },
    });
    expect(selfGp.status).toBe(201);
    expect(selfGp.data.submission.basePoints).toBe(100);
    expect(selfGp.data.submission.multiplier).toBe(0.5);
    expect(selfGp.data.submission.estimatedPoints).toBe(50);

    const witnessSmallG1 = await apiReq<{
      submission: { estimatedPoints: number; multiplier: number };
    }>('POST', '/api/leaderboard/submit', {
      cookie: benj.cookie,
      body: {
        playerName: '人數不足 G1 選手',
        handle: 'small_g1_tester',
        region: 'HK',
        eventName: '6人小型 G1 測試',
        tier: 'G1',
        placement: 1,
        verificationLevel: 'WITNESS_CERTIFIED',
        fieldSize: 6,
      },
    });
    expect(witnessSmallG1.status).toBe(201);
    expect(witnessSmallG1.data.submission.multiplier).toBe(0.5);
    expect(witnessSmallG1.data.submission.estimatedPoints).toBe(30);

    const witnessFullGp = await apiReq<{
      submission: { estimatedPoints: number; multiplier: number };
    }>('POST', '/api/leaderboard/submit', {
      cookie: benj.cookie,
      body: {
        playerName: '見證認證 GP 冠軍',
        handle: 'witness_gp_champ',
        region: 'HK',
        eventName: '香港官方見證 GP 公開賽',
        tier: 'GP',
        placement: 1,
        verificationLevel: 'WITNESS_CERTIFIED',
        fieldSize: 32,
      },
    });
    expect(witnessFullGp.status).toBe(201);
    expect(witnessFullGp.data.submission.multiplier).toBe(1.0);
    expect(witnessFullGp.data.submission.estimatedPoints).toBe(100);
  });
});
