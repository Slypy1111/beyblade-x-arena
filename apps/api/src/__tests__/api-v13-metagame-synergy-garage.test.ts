import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, type BuiltArenaApp } from '../app.js';

const ORIGINAL_ENV = { ...process.env };

function restoreEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

function cookieFrom(res: Response): string {
  return (res.headers.get('set-cookie') ?? '').split(';')[0]?.trim() ?? '';
}

const DECK_ALPHA = [
  { partIds: ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'], label: 'Wizard Rod 9-60B' },
  { partIds: ['bx23-phoenix-wing', 'ratchet-1-60', 'bit-r'], label: 'Phoenix Wing 1-60R' },
  { partIds: ['ux20-glory-valkyrie', 'bit-e'], label: 'Glory Valkyrie E' },
];

const DECK_BETA = [
  { partIds: ['ux14-shark-scale', 'ratchet-3-60', 'bit-lr'], label: 'Shark Scale 3-60LR' },
  { partIds: ['bx01-dran-sword', 'ratchet-5-60', 'bit-f'], label: 'Dran Sword 5-60F' },
  { partIds: ['ux01-dran-buster', 'ratchet-7-60', 'bit-h'], label: 'Dran Buster 7-60H' },
];

describe('v13 Dual-Track Metagame Lineage, Anti-Leakage, Part Synergy & Garage Combat Stats', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
    restoreEnv();
  });

  async function spawnSqliteApp(): Promise<{ built: BuiltArenaApp; baseUrl: string }> {
    process.env.NODE_ENV = 'test';
    process.env.SEED_MODE = 'production';
    delete process.env.CF_EMAIL_API_TOKEN;
    delete process.env.RESEND_API_KEY;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bxarena-v13-'));
    const dbPath = path.join(tmpDir, 'arena.sqlite');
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
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });
    return { built, baseUrl };
  }

  async function registerUser(baseUrl: string, email: string, displayName: string): Promise<string> {
    const r1 = await fetch(`${baseUrl}/api/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const { devOtpPreview } = (await r1.json()) as { devOtpPreview: string };
    const r2 = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code: devOtpPreview, displayName }),
    });
    expect(r2.status).toBe(200);
    return cookieFrom(r2);
  }

  it('quarantines SCORE_ONLY synthetic splits from verified bout telemetry, enforces anti-leakage, computes synergy & garage combat stats', async () => {
    const { baseUrl } = await spawnSqliteApp();

    const hostCookie = await registerUser(baseUrl, 'host@bxarena.test', 'HK Host');
    const p1Cookie = await registerUser(baseUrl, 'p1@bxarena.test', 'Blader Alpha');
    const p2Cookie = await registerUser(baseUrl, 'p2@bxarena.test', 'Blader Beta');
    const p3Cookie = await registerUser(baseUrl, 'p3@bxarena.test', 'Blader Gamma');
    const p4Cookie = await registerUser(baseUrl, 'p4@bxarena.test', 'Blader Delta');

    // Save DECK_ALPHA in Blader Alpha's Garage
    const saveGarageRes = await fetch(`${baseUrl}/api/me/garage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: p1Cookie },
      body: JSON.stringify({
        name: 'Alpha Main 3on3',
        isPublic: true,
        slots: DECK_ALPHA,
      }),
    });
    expect(saveGarageRes.status).toBe(201);

    // Create a PUBLIC_GLOBE 4-player Swiss tournament (CLOSED_SWISS_OPEN_TOPCUT)
    const createRes = await fetch(`${baseUrl}/api/tournaments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
      body: JSON.stringify({
        name: 'HK Meta Telemetry Cup',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        stadiumCount: 2,
        seatCap: 8,
        swissRounds: 1,
        startMode: 'REGISTRATION_OPEN',
        visibility: 'PUBLIC_GLOBE',
        deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
        topCutFormat: 'SINGLE_ELIM',
        topCutUpperCount: 4,
        topCutLowerCount: 0,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
        includeThirdPlace: false,
      }),
    });
    const createText = await createRes.text();
    expect(createRes.status, `createRes failed: ${createText}`).toBe(201);
    const created = JSON.parse(createText) as {
      tournament: { id: string; joinCode: string };
    };
    const tid = created.tournament.id;
    const joinCode = created.tournament.joinCode;

    // All 4 players register with real 3on3 decks
    for (const [ck, deck] of [
      [p1Cookie, DECK_ALPHA],
      [p2Cookie, DECK_BETA],
      [p3Cookie, DECK_ALPHA],
      [p4Cookie, DECK_BETA],
    ] as const) {
      const jr = await fetch(`${baseUrl}/api/join/${joinCode}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ck },
        body: JSON.stringify({ slots: deck }),
      });
      expect(jr.status).toBe(201);
    }

    // Start Swiss round 1 (locks Phase 1 snapshots)
    const startRes = await fetch(`${baseUrl}/api/tournaments/${tid}/start-swiss`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
      body: JSON.stringify({ requireCheckedIn: false }),
    });
    expect(startRes.status).toBe(200);

    // Anti-Leakage check: while tournament is IN SWISS with CLOSED_SWISS_OPEN_TOPCUT,
    // global /api/meta MUST exclude it and leak 0 snapshots!
    const globalDuringSwiss = (await (await fetch(`${baseUrl}/api/meta`)).json()) as {
      excludedInProgressCount: number;
      includedTournamentCount: number;
      all: { totalSnapshots: number };
    };
    expect(globalDuringSwiss.excludedInProgressCount).toBe(1);
    expect(globalDuringSwiss.includedTournamentCount).toBe(0);
    expect(globalDuringSwiss.all.totalSnapshots).toBe(0);

    // Fetch round 1 pairings
    const detail = (await (
      await fetch(`${baseUrl}/api/tournaments/${tid}`, { headers: { Cookie: hostCookie } })
    ).json()) as {
      swissRounds: Array<{
        pairings: Array<{ matchId: string; p1Id: string; p2Id: string }>;
      }>;
      players: Array<{ playerId: string; name: string }>;
    };
    const pairings = detail.swissRounds[0]!.pairings;
    expect(pairings).toHaveLength(2);
    const alphaPlayer = detail.players.find((p) => p.name === 'Blader Alpha')!;

    // Match 1: Submit WITH real explicit bouts (VERIFIED_BOUTS) where Blader Alpha wins via XTREME + SPIN
    const mAlpha = pairings.find(
      (p) => p.p1Id === alphaPlayer.playerId || p.p2Id === alphaPlayer.playerId,
    )!;
    const mOther = pairings.find((p) => p.matchId !== mAlpha.matchId)!;
    const alphaSide = mAlpha.p1Id === alphaPlayer.playerId ? 'P1' : 'P2';

    const recVerified = await fetch(`${baseUrl}/api/tournaments/${tid}/swiss/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
      body: JSON.stringify({
        matchId: mAlpha.matchId,
        winnerId: alphaPlayer.playerId,
        p1Score: alphaSide === 'P1' ? 4 : 0,
        p2Score: alphaSide === 'P2' ? 4 : 0,
        bouts: [
          { winnerSide: alphaSide, finishType: 'XTREME', p1Slot: 1, p2Slot: 1 },
          { winnerSide: alphaSide, finishType: 'SPIN', p1Slot: 2, p2Slot: 2 },
        ],
      }),
    });
    expect(recVerified.status).toBe(200);

    // Match 2: Submit SCORE_ONLY (NO bouts array -> buildSyntheticBoutsForScore)
    const recScoreOnly = await fetch(`${baseUrl}/api/tournaments/${tid}/swiss/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
      body: JSON.stringify({
        matchId: mOther.matchId,
        winnerId: mOther.p1Id,
        p1Score: 4,
        p2Score: 1,
      }),
    });
    expect(recScoreOnly.status).toBe(200);

    // Single-tournament meta: verify BOTH matches counted in deck match track (2),
    // but ONLY the 1 verified match (2 real bouts) counted in bout track!
    const metaAfter = (await (
      await fetch(`${baseUrl}/api/meta?tournamentId=${tid}&segment=ALL`)
    ).json()) as {
      all: {
        totalMatches: number;
        verifiedBoutMatches: number;
        scoreOnlyMatches: number;
        totalBouts: number;
        globalFinishCounts: { SPIN: number; OVER: number; BURST: number; XTREME: number };
        parts: Array<{ canonicalMoldId: string; totalMatches: number; usageCount: number }>;
      };
      championDeck: { playerName: string; slots: unknown[] } | null;
    };
    expect(metaAfter.all.totalMatches).toBe(2);
    expect(metaAfter.all.verifiedBoutMatches).toBe(1);
    expect(metaAfter.all.scoreOnlyMatches).toBe(1);
    // Exactly 2 real bouts (1 XTREME + 1 SPIN), ZERO synthetic bouts leaked from Match 2!
    expect(metaAfter.all.totalBouts).toBe(2);
    expect(metaAfter.all.globalFinishCounts.XTREME).toBe(1);
    expect(metaAfter.all.globalFinishCounts.SPIN).toBe(1);
    expect(metaAfter.all.globalFinishCounts.OVER).toBe(0);
    expect(metaAfter.all.globalFinishCounts.BURST).toBe(0);

    // Part Synergy endpoint returns live + baseline golden partners for Wizard Rod
    const synRes = (await (
      await fetch(`${baseUrl}/api/meta/synergy?anchorPartId=ux03-wizard-rod`)
    ).json()) as {
      anchorPartId: string;
      anchorMoldId: string;
      recommendations: Array<{
        partnerMoldId: string;
        partnerPartId: string;
        source: string;
      }>;
    };
    expect(synRes.anchorPartId).toBe('ux03-wizard-rod');
    expect(synRes.anchorMoldId).toBe('blade:wizard-rod');
    expect(synRes.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(synRes.recommendations.every((r) => typeof r.partnerPartId === 'string' && r.partnerPartId.length > 0)).toBe(true);

    // Garage combat stats automatically reflect Blader Alpha's real tournament performance!
    const garageRes = (await (
      await fetch(`${baseUrl}/api/me/garage`, { headers: { Cookie: p1Cookie } })
    ).json()) as {
      loadouts: Array<{
        name: string;
        combatStats?: {
          tournamentsEntered: number;
          matchesPlayed: number;
          matchWins: number;
          matchWinRate: number;
          verifiedBoutWins: number;
          topFinishType: string | null;
          matchMode: string;
        };
      }>;
    };
    const alphaDeck = garageRes.loadouts.find((l) => l.name === 'Alpha Main 3on3');
    expect(alphaDeck?.combatStats).toBeDefined();
    expect(alphaDeck!.combatStats!.tournamentsEntered).toBe(1);
    expect(alphaDeck!.combatStats!.matchesPlayed).toBe(1);
    expect(alphaDeck!.combatStats!.matchWins).toBe(1);
    expect(alphaDeck!.combatStats!.matchWinRate).toBe(1);
    expect(alphaDeck!.combatStats!.verifiedBoutWins).toBe(2);
    expect(alphaDeck!.combatStats!.topFinishType).toBe('XTREME');
    expect(alphaDeck!.combatStats!.matchMode).toBe('EXACT_DECK');
  });
});
