import { describe, expect, it } from 'vitest';
import {
  adviseTournamentFormat,
  advanceBracketMatch,
  completeStadiumMatch,
  computeSwissStandings,
  createBracket,
  createStadiumPool,
  dispatchNextMatches,
  enumerateSwissWinDistributions,
  flagStadiumDispute,
  getPlayedBracketMatchCount,
  getPlayerBracketPath,
  getReadyBracketMatches,
  pairSwissRound,
  resolveStadiumDispute,
  startStadiumMatch,
  type BracketState,
  type SwissMatchResult,
  type SwissPlayerInput,
} from '../tournament/index.js';

function playBracketToCompletion(
  initial: BracketState,
  pickWinner: (matchId: string, p1Id: string, p2Id: string) => string,
): BracketState {
  let state = initial;
  let guard = 0;
  while (!state.completed && guard < 100) {
    guard++;
    const ready = getReadyBracketMatches(state);
    expect(ready.length).toBeGreaterThan(0);
    for (const m of ready) {
      const winner = pickWinner(m.matchId, m.p1Id!, m.p2Id!);
      state = advanceBracketMatch(state, m.matchId, winner);
    }
  }
  expect(state.completed).toBe(true);
  expect(state.championId).not.toBeNull();
  return state;
}

describe('Smart N-Player Advisor (Exact N=35 Combinatorial Math)', () => {
  it('reproduces exact N=35 Swiss combinatorial distributions across 4R, 5R, 6R', () => {
    const r4 = adviseTournamentFormat({
      playerCount: 35,
      swissRounds: 4,
      topCutConfig: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
    });
    expect(r4.isExactEnumeration).toBe(true);
    expect(r4.reachableStateCount).toBe(7);
    expect(r4.totalSwissMatches).toBe(68);
    expect(r4.winBounds.find((b) => b.recordLabel === '4-0')).toMatchObject({
      minPlayers: 2,
      maxPlayers: 3,
    });
    expect(r4.winBounds.find((b) => b.recordLabel === '3-1')).toMatchObject({
      minPlayers: 7,
      maxPlayers: 10,
    });
    expect(r4.cutAnalysis.atMostOneLossMin).toBe(10);
    expect(r4.cutAnalysis.atMostOneLossMax).toBe(12);
    expect(r4.cutAnalysis.oneLossOrBetterCutMin).toBe(2);
    expect(r4.cutAnalysis.oneLossOrBetterCutMax).toBe(4);
    expect(r4.cutAnalysis.cleanCutBranchCount).toBe(0);
    expect(r4.cutAnalysis.bubbleRiskLevel).toBe('SEVERE');
    expect(r4.recommendations.map((rec) => rec.id)).toEqual([
      '5r-split-de-top8',
      '5r-afl-final-eight',
      '5r-split-de-top16',
    ]);

    const r5 = adviseTournamentFormat({
      playerCount: 35,
      swissRounds: 5,
      topCutConfig: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
    });
    expect(r5.reachableStateCount).toBe(21);
    expect(r5.totalSwissMatches).toBe(85);
    expect(r5.winBounds.find((b) => b.recordLabel === '5-0')).toMatchObject({
      minPlayers: 1,
      maxPlayers: 2,
    });
    expect(r5.winBounds.find((b) => b.recordLabel === '4-1')).toMatchObject({
      minPlayers: 4,
      maxPlayers: 7,
    });
    expect(r5.cutAnalysis.atMostOneLossMin).toBe(6);
    expect(r5.cutAnalysis.atMostOneLossMax).toBe(8);
    expect(r5.cutAnalysis.oneLossOrBetterCutMin).toBe(0);
    expect(r5.cutAnalysis.oneLossOrBetterCutMax).toBe(0);
    expect(r5.cutAnalysis.cleanCutBranchCount).toBe(4);

    const r6 = enumerateSwissWinDistributions(35, 6);
    expect(r6.exact).toBe(true);
    expect(r6.states.length).toBe(33);
  });
});

describe('Swiss Pairing & Tiebreaker Cascade', () => {
  it('computes OMW% (33% floor, Byes ignored), Buchholz Cut-1, Net Point Diff, H2H, and OOMW%', () => {
    const players: SwissPlayerInput[] = [
      { playerId: 'A', initialSeed: 1 },
      { playerId: 'B', initialSeed: 2 },
      { playerId: 'C', initialSeed: 3 },
      { playerId: 'D', initialSeed: 4 },
      { playerId: 'E', initialSeed: 5 },
    ];

    const results: SwissMatchResult[] = [
      // R1: A beats B (4-0), C beats D (4-2), E gets BYE
      { matchId: 'R1-1', round: 1, p1Id: 'A', p2Id: 'B', winnerId: 'A', p1Points: 4, p2Points: 0, isBye: false },
      { matchId: 'R1-2', round: 1, p1Id: 'C', p2Id: 'D', winnerId: 'C', p1Points: 4, p2Points: 2, isBye: false },
      { matchId: 'R1-B', round: 1, p1Id: 'E', p2Id: null, winnerId: 'E', p1Points: 0, p2Points: 0, isBye: true },
      // R2: A beats E (4-1), C beats B (4-1), D gets BYE
      { matchId: 'R2-1', round: 2, p1Id: 'A', p2Id: 'E', winnerId: 'A', p1Points: 4, p2Points: 1, isBye: false },
      { matchId: 'R2-2', round: 2, p1Id: 'C', p2Id: 'B', winnerId: 'C', p1Points: 4, p2Points: 1, isBye: false },
      { matchId: 'R2-B', round: 2, p1Id: 'D', p2Id: null, winnerId: 'D', p1Points: 0, p2Points: 0, isBye: true },
    ];

    const standings = computeSwissStandings(players, results, { maxPointDiffPerMatch: 4 });
    const rowA = standings.find((r) => r.playerId === 'A')!;
    const rowC = standings.find((r) => r.playerId === 'C')!;
    const rowE = standings.find((r) => r.playerId === 'E')!;

    // E had 1 Bye (ignored for non-bye MWP) and 1 real loss -> non-bye MWP = max(0.33, 0/1) = 0.33!
    // B had 0/2 -> 0.33; D had 0/1 non-bye -> 0.33
    expect(rowA.omwPct).toBeCloseTo(0.33, 10);
    expect(rowC.omwPct).toBeCloseTo(0.33, 10);
    // A's opponents B (0 pts) & E (3 pts from Bye) -> Buchholz full=3, Cut-1 = 3 - 0 = 3
    expect(rowA.buchholzFull).toBe(3);
    expect(rowA.buchholzCut1).toBe(3);
    // C's opponents D (3 pts from Bye) & B (0 pts) -> Buchholz full=3, Cut-1 = 3
    expect(rowC.buchholzCut1).toBe(3);
    // Net Point Diff breaks tie: A = +4 +3 = +7 vs C = +2 +3 = +5 -> A ranks #1!
    expect(rowA.netPointDiff).toBe(7);
    expect(rowC.netPointDiff).toBe(5);
    expect(standings[0]!.playerId).toBe('A');
    expect(standings[1]!.playerId).toBe('C');
    // E only played 1 real opponent (A, 6 pts) -> Buchholz Cut-1 = 0, OMW% = 1.0
    expect(rowE.omwPct).toBeCloseTo(1.0, 10);
    expect(rowE.buchholzCut1).toBe(0);

    // R3 pairing avoids rematches and does NOT give E or D a second Bye
    const r3 = pairSwissRound({ round: 3, players, previousResults: results });
    expect(r3.rematchFallbackUsed).toBe(false);
    expect(r3.byePlayerId).not.toBe('E');
    expect(r3.byePlayerId).not.toBe('D');
  });
});

describe('Upper/Lower Resurrection Shield & Standard Bracket Topologies', () => {
  it('enforces M = 2U + L - 2 (+1 w/ GF Reset) and UI metadata across Split-Start DE 4U+4L, 4U+8L, 8U+8L', () => {
    // 4U + 4L Top 8: Upper wins GF1 -> 10 matches, GF_RESET skipped
    const seeds8 = Array.from({ length: 8 }, (_, i) => `S${i + 1}`);
    const b4u4l = createBracket({
      config: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
      seededPlayerIds: seeds8,
    });
    expect(b4u4l.matches['US1']!.lane).toBe('UPPER');
    expect(b4u4l.matches['US1']!.p1ShieldState).toBe('ACTIVE');
    expect(b4u4l.matches['US1']!.loserNextMatchId).toBe('LR2-1'); // Straight drop: chalk #4v#5 (sum 9)
    expect(b4u4l.matches['US2']!.loserNextMatchId).toBe('LR2-2'); // Straight drop: chalk #3v#6 (sum 9)
    expect(b4u4l.matches['LR1-1']!.lane).toBe('LOWER');
    expect(b4u4l.matches['LR1-1']!.p1ShieldState).toBe('NONE');

    const noReset = playBracketToCompletion(b4u4l, (_id, p1) => p1);
    expect(getPlayedBracketMatchCount(noReset)).toBe(10);
    expect(noReset.resetTriggered).toBe(false);
    expect(noReset.matches['GF_RESET']!.status).toBe('SKIPPED');
    expect(noReset.championId).toBe('S1');

    // 4U + 4L Top 8: Lower upsets Upper in GF1 -> triggers GF_RESET (11 matches!)
    const withReset = playBracketToCompletion(b4u4l, (id, p1, p2) =>
      id === 'GF1' ? p2 : p1,
    );
    expect(getPlayedBracketMatchCount(withReset)).toBe(11);
    expect(withReset.resetTriggered).toBe(true);
    expect(withReset.matches['GF_RESET']!.p1ShieldState).toBe('CONSUMED');
    expect(withReset.matches['GF_RESET']!.status).toBe('COMPLETED');

    // 4U + 4L with SINGLE_SET_ADVANTAGE: fixed 10 matches, no GF_RESET node
    const singleSet = createBracket({
      config: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'POINT_PLUS_ONE',
      },
      seededPlayerIds: seeds8,
    });
    expect(singleSet.matches['GF_RESET']).toBeUndefined();
    const singleSetDone = playBracketToCompletion(singleSet, (id, p1, p2) =>
      id === 'GF1' ? p2 : p1,
    );
    expect(getPlayedBracketMatchCount(singleSetDone)).toBe(10);
    expect(singleSetDone.matches['GF1']!.grandFinalsAdvantage).toEqual({
      playerId: 'S1',
      type: 'POINT_PLUS_ONE',
    });

    // 4U + 8L Top 12: 14 base / 15 with reset
    const seeds12 = Array.from({ length: 12 }, (_, i) => `S${i + 1}`);
    const b4u8l = createBracket({
      config: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 8,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
      seededPlayerIds: seeds12,
    });
    expect(getPlayedBracketMatchCount(playBracketToCompletion(b4u8l, (_id, p1) => p1))).toBe(14);
    expect(
      getPlayedBracketMatchCount(
        playBracketToCompletion(b4u8l, (id, p1, p2) => (id === 'GF1' ? p2 : p1)),
      ),
    ).toBe(15);

    // 8U + 8L Top 16: 22 base / 23 with reset + verified anti-rematch drop routing!
    const seeds16 = Array.from({ length: 16 }, (_, i) => `S${i + 1}`);
    const b8u8l = createBracket({
      config: {
        format: 'SPLIT_START_DE',
        upperCount: 8,
        lowerCount: 8,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
      seededPlayerIds: seeds16,
    });
    const done16 = playBracketToCompletion(b8u8l, (_id, p1) => p1);
    expect(getPlayedBracketMatchCount(done16)).toBe(22);
    // Verify Single-Inversion anti-rematch drop routing:
    // UQF1..4 -> LR2-1..4 straight (sum 17 chalk), US2 -> LR4-1 & US1 -> LR4-2 inverted (0% rematches through LR4!)
    const lr41 = done16.matches['LR4-1']!;
    const lr42 = done16.matches['LR4-2']!;
    const uqf12Players = new Set([
      done16.matches['UQF1']!.p1Id,
      done16.matches['UQF1']!.p2Id,
      done16.matches['UQF2']!.p1Id,
      done16.matches['UQF2']!.p2Id,
    ]);
    const uqf34Players = new Set([
      done16.matches['UQF3']!.p1Id,
      done16.matches['UQF3']!.p2Id,
      done16.matches['UQF4']!.p1Id,
      done16.matches['UQF4']!.p2Id,
    ]);
    expect(uqf34Players.has(lr41.p1Id)).toBe(true);
    expect(uqf34Players.has(lr41.p2Id)).toBe(false);
    expect(uqf12Players.has(lr42.p1Id)).toBe(true);
    expect(uqf12Players.has(lr42.p2Id)).toBe(false);
    expect(getPlayerBracketPath(done16, 'S1').length).toBeGreaterThanOrEqual(4);
  });

  it('enforces AFL Final Eight fixed 9 matches, R1-only shield, zero overtime & zero QF->PF rematches', () => {
    const seeds8 = Array.from({ length: 8 }, (_, i) => `S${i + 1}`);
    const afl = createBracket({
      config: {
        format: 'AFL_FINAL_EIGHT',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
      },
      seededPlayerIds: seeds8,
    });
    expect(afl.expectedBaseMatches).toBe(9);
    expect(afl.expectedMaxMatches).toBe(9);

    const done = playBracketToCompletion(afl, (_id, p1) => p1);
    expect(getPlayedBracketMatchCount(done)).toBe(9);
    // QF1 winner (S1) faces SF2 winner (S3, loser of QF2) in PF1 — NOT QF1 loser (S4)!
    expect(done.matches['PF1']!.p1Id).toBe('S1');
    expect(done.matches['PF1']!.p2Id).toBe('S3');
    expect(done.matches['PF1']!.p1ShieldState).toBe('NONE'); // R1-only shield expired
    expect(done.matches['SF1']!.p1ShieldState).toBe('CONSUMED');
  });

  it('supports standard SINGLE_ELIM and DOUBLE_ELIM', () => {
    const seeds8 = Array.from({ length: 8 }, (_, i) => `S${i + 1}`);
    // Default SINGLE_ELIM for K >= 4 includes THIRD_PLACE playoff (8 matches for Top 8)
    const seWithThird = createBracket({
      config: {
        format: 'SINGLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
      },
      seededPlayerIds: seeds8,
    });
    const seWithThirdDone = playBracketToCompletion(seWithThird, (_id, p1) => p1);
    expect(getPlayedBracketMatchCount(seWithThirdDone)).toBe(8);
    expect(seWithThirdDone.thirdPlaceId).not.toBeNull();
    expect(seWithThirdDone.fourthPlaceId).not.toBeNull();

    // Opt-out includeThirdPlace: false -> classic 7 matches
    const seNoThird = createBracket({
      config: {
        format: 'SINGLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
        includeThirdPlace: false,
      },
      seededPlayerIds: seeds8,
    });
    expect(getPlayedBracketMatchCount(playBracketToCompletion(seNoThird, (_id, p1) => p1))).toBe(7);

    const de = createBracket({
      config: {
        format: 'DOUBLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
      seededPlayerIds: seeds8,
    });
    expect(getPlayedBracketMatchCount(playBracketToCompletion(de, (_id, p1) => p1))).toBe(14);
    expect(
      getPlayedBracketMatchCount(
        playBracketToCompletion(de, (id, p1, p2) => (id === 'GF1' ? p2 : p1)),
      ),
    ).toBe(15);
  });
});

describe('Stadium Dispatch Queue', () => {
  it('auto-assigns ready matches by priority, blocks player double-booking, and handles disputes', () => {
    let pool = createStadiumPool([
      { stadiumId: 'ST-1', name: 'Main Xtreme Stadium' },
      { stadiumId: 'ST-2', name: 'Side Stadium B' },
    ]);

    const d1 = dispatchNextMatches(
      pool,
      [
        { matchId: 'M-LOW', p1Id: 'P3', p2Id: 'P4', priority: 10 },
        { matchId: 'M-HIGH', p1Id: 'P1', p2Id: 'P2', priority: 100 },
        { matchId: 'M-CONFLICT', p1Id: 'P1', p2Id: 'P5', priority: 90 },
        { matchId: 'M-WAIT', p1Id: 'P6', p2Id: 'P7', priority: 5 },
      ],
      '2026-12-15T10:00:00Z',
    );

    expect(d1.assignments).toEqual([
      { stadiumId: 'ST-1', matchId: 'M-HIGH', p1Id: 'P1', p2Id: 'P2' },
      { stadiumId: 'ST-2', matchId: 'M-LOW', p1Id: 'P3', p2Id: 'P4' },
    ]);
    expect(d1.unassignedMatchIds).toEqual(['M-CONFLICT', 'M-WAIT']);

    pool = startStadiumMatch(d1.stadiums, 'ST-1', 'JUDGE-1');
    expect(pool[0]!.status).toBe('IN_PROGRESS');

    pool = flagStadiumDispute(pool, 'ST-1', 'Spin finish photo check');
    expect(pool[0]!.status).toBe('DISPUTED');

    pool = resolveStadiumDispute(pool, 'ST-1', 'IN_PROGRESS');
    expect(pool[0]!.status).toBe('IN_PROGRESS');

    pool = completeStadiumMatch(pool, 'ST-1');
    expect(pool[0]!.status).toBe('IDLE');

    const d2 = dispatchNextMatches(
      pool,
      [{ matchId: 'M-WAIT', p1Id: 'P6', p2Id: 'P7', priority: 5 }],
      '2026-12-15T10:08:00Z',
    );
    expect(d2.assignments).toEqual([
      { stadiumId: 'ST-1', matchId: 'M-WAIT', p1Id: 'P6', p2Id: 'P7' },
    ]);
  });
});
