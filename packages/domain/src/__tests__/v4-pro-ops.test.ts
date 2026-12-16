import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_TIER_POINTS,
  CommunityEventTierSchema,
  JudgeAssignmentSchema,
  JudgeRoleSchema,
  MAKESPAN_CONSTANTS,
  ScoreCorrectionRequestSchema,
  ScoreCorrectionStatusSchema,
  TimedRankedQueuePlayerSchema,
  TimedRankedQueueStatusSchema,
  buildWizardRecommendation,
  canJudgeScoreTable,
  computeCommunityLeaderboardPoints,
  computeRoundRobinStandings,
  computeRoundRobinSummary,
  computeSwissStandings,
  computeTimedRankedStandings,
  computeUnifiedFinalRankings,
  estimateTournamentMakespan,
  evaluateRoundAdvanceGuard,
  findNextTimedRankedAssignments,
  generateRoundRobinSchedule,
  getLegalTopCutOptions,
  getPlayerCountChips,
  pairSwissRound,
  type CommunityEventTier,
  type JudgeAssignment,
  type RoundRobinMatchResult,
  type ScoreCorrectionRequest,
  type SwissMatchResult,
  type SwissPlayerInput,
  type TimedRankedQueuePlayer,
} from '../index.js';

describe('v4 Pro Ops — 1. Single Round-Robin Engine (Circle/Berger Method, N=3..16)', () => {
  it.each([3, 4, 5, 6, 8, 16])(
    'generates an exact schedule for N=%i where every pair meets once with zero self-matches',
    (n) => {
      const playerIds = Array.from({ length: n }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);
      const schedule = generateRoundRobinSchedule(playerIds, { targetScore: 4 });

      const expectedRounds = n % 2 === 0 ? n - 1 : n;
      const expectedMatchesPerRound = Math.floor(n / 2);
      const expectedTotalMatches = (n * (n - 1)) / 2;

      expect(schedule).toHaveLength(expectedRounds);

      const seenPairs = new Set<string>();
      const byeCounts = new Map<string, number>();
      let totalMatches = 0;

      for (const round of schedule) {
        expect(round.pairings).toHaveLength(expectedMatchesPerRound);
        const playersInRound = new Set<string>();

        if (n % 2 === 0) {
          expect(round.byePlayerId).toBeNull();
        } else {
          expect(round.byePlayerId).not.toBeNull();
          expect(playerIds).toContain(round.byePlayerId);
          playersInRound.add(round.byePlayerId!);
          byeCounts.set(round.byePlayerId!, (byeCounts.get(round.byePlayerId!) ?? 0) + 1);
        }

        round.pairings.forEach((m, idx) => {
          expect(m.round).toBe(round.round);
          expect(m.tableNumber).toBe(idx + 1);
          expect(m.targetScore).toBe(4);
          expect(m.p1Id).not.toBe(m.p2Id);
          expect(playersInRound.has(m.p1Id)).toBe(false);
          expect(playersInRound.has(m.p2Id)).toBe(false);
          playersInRound.add(m.p1Id);
          playersInRound.add(m.p2Id);

          const key = m.p1Id < m.p2Id ? `${m.p1Id}::${m.p2Id}` : `${m.p2Id}::${m.p1Id}`;
          expect(seenPairs.has(key), `Duplicate pairing ${key} in N=${n}`).toBe(false);
          seenPairs.add(key);
          totalMatches++;
        });

        expect(playersInRound.size).toBe(n);
      }

      expect(totalMatches).toBe(expectedTotalMatches);
      expect(seenPairs.size).toBe(expectedTotalMatches);

      if (n % 2 === 1) {
        // Every player receives exactly 1 rotating Bye across N rounds
        expect(byeCounts.size).toBe(n);
        for (const pid of playerIds) {
          expect(byeCounts.get(pid)).toBe(1);
        }
      }
    },
  );

  it('rejects out-of-range player counts and duplicate player IDs', () => {
    expect(() => generateRoundRobinSchedule(['P1', 'P2'])).toThrow(/3\.\.16/);
    expect(() =>
      generateRoundRobinSchedule(Array.from({ length: 17 }, (_, i) => `P${i + 1}`)),
    ).toThrow(/3\.\.16/);
    expect(() => generateRoundRobinSchedule(['P1', 'P2', 'P1'])).toThrow(/duplicates/i);
  });

  it('ranks by Match Wins -> H2H (2-way ties) -> Point Diff -> Points For -> Seed and preserves dropped history', () => {
    // 4-player Round Robin:
    // P1 beats P2 (4-3), P1 beats P3 (4-3), P4 beats P1 (4-0) -> P1: 2-1, PF=8, PA=10, diff=-2
    // P2 beats P3 (4-0), P2 beats P4 (4-0), lost to P1 (3-4) -> P2: 2-1, PF=11, PA=4, diff=+7
    // P3 beats P4 (4-2), lost to P1 & P2 -> P3: 1-2, PF=7, PA=10, diff=-3
    // P4 beats P1 (4-0), lost to P2 & P3 -> P4: 1-2, PF=6, PA=8, diff=-2 (DROPPED after completing matches)
    //
    // Check 2-way tie #1 (P1 vs P2 both 2-1): P1 beat P2 head-to-head -> P1 MUST rank #1 above P2 despite diff -2 vs +7!
    // Check 2-way tie #2 (P3 vs P4 both 1-2): P3 beat P4 head-to-head -> P3 MUST rank #3 above P4 despite diff -3 vs -2!
    const players = [
      { playerId: 'P1', seed: 1, dropped: false },
      { playerId: 'P2', seed: 2, dropped: false },
      { playerId: 'P3', seed: 3, dropped: false },
      { playerId: 'P4', seed: 4, dropped: true },
    ];
    const results: RoundRobinMatchResult[] = [
      { matchId: 'RR-R1-T1', round: 1, p1Id: 'P1', p2Id: 'P2', winnerId: 'P1', p1Points: 4, p2Points: 3 },
      { matchId: 'RR-R1-T2', round: 1, p1Id: 'P3', p2Id: 'P4', winnerId: 'P3', p1Points: 4, p2Points: 2 },
      { matchId: 'RR-R2-T1', round: 2, p1Id: 'P1', p2Id: 'P3', winnerId: 'P1', p1Points: 4, p2Points: 3 },
      { matchId: 'RR-R2-T2', round: 2, p1Id: 'P2', p2Id: 'P4', winnerId: 'P2', p1Points: 4, p2Points: 0 },
      { matchId: 'RR-R3-T1', round: 3, p1Id: 'P1', p2Id: 'P4', winnerId: 'P4', p1Points: 0, p2Points: 4 },
      { matchId: 'RR-R3-T2', round: 3, p1Id: 'P2', p2Id: 'P3', winnerId: 'P2', p1Points: 4, p2Points: 0 },
    ];

    const standings = computeRoundRobinStandings(players, results);
    expect(standings.map((r) => r.playerId)).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(standings.map((r) => r.rank)).toEqual([1, 2, 3, 4]);

    // Verify 2-way H2H overrides pointDiff
    expect(standings[0]!.pointDiff).toBe(-2);
    expect(standings[1]!.pointDiff).toBe(7);

    // Verify dropped player retains full completed match history and is marked dropped: true
    const p4 = standings[3]!;
    expect(p4.dropped).toBe(true);
    expect(p4.active).toBe(false);
    expect(p4.wins).toBe(1);
    expect(p4.losses).toBe(2);
    expect(p4.matchesPlayed).toBe(3);
    expect(p4.pointsFor).toBe(6);
    expect(p4.pointsAgainst).toBe(8);
    expect(p4.pointDiff).toBe(-2);
    expect(p4.opponents).toEqual(['P3', 'P2', 'P1']);

    // Verify computeUnifiedFinalRankings accepts roundRobinStandings seamlessly
    const unified = computeUnifiedFinalRankings({
      bracket: null,
      roundRobinStandings: standings,
      prelimStage: 'ROUND_ROBIN',
    });
    expect(unified).toHaveLength(4);
    expect(unified[0]!.stageTag).toBe('ROUND_ROBIN');
    expect(unified[0]!.playerId).toBe('P1');
  });

  it('breaks 3-way Match Wins ties by Point Diff -> Points For -> Seed cleanly', () => {
    // Classic 3-way circle: A beat B (4-1), B beat C (4-3), C beat A (5-3)
    // A: 1-1, PF=7, PA=6, diff=+1
    // B: 1-1, PF=5, PA=7, diff=-2
    // C: 1-1, PF=8, PA=7, diff=+1
    // A and C both have diff=+1, C has PF=8 > A PF=7 -> C #1, A #2, B #3!
    const players = [
      { playerId: 'A', seed: 1 },
      { playerId: 'B', seed: 2 },
      { playerId: 'C', seed: 3 },
    ];
    const results: RoundRobinMatchResult[] = [
      { matchId: 'M1', round: 1, p1Id: 'A', p2Id: 'B', winnerId: 'A', p1Points: 4, p2Points: 1 },
      { matchId: 'M2', round: 2, p1Id: 'B', p2Id: 'C', winnerId: 'B', p1Points: 4, p2Points: 3 },
      { matchId: 'M3', round: 3, p1Id: 'C', p2Id: 'A', winnerId: 'C', p1Points: 5, p2Points: 3 },
    ];

    const standings = computeRoundRobinStandings(players, results);
    expect(standings.map((r) => r.playerId)).toEqual(['C', 'A', 'B']);
    expect(standings[0]!.pointDiff).toBe(1);
    expect(standings[0]!.pointsFor).toBe(8);
    expect(standings[1]!.pointDiff).toBe(1);
    expect(standings[1]!.pointsFor).toBe(7);

    // Seed tiebreaker when wins, pointDiff, and pointsFor are identical in a 3-way circle
    const symmetricResults: RoundRobinMatchResult[] = [
      { matchId: 'S1', round: 1, p1Id: 'A', p2Id: 'B', winnerId: 'A', p1Points: 4, p2Points: 2 },
      { matchId: 'S2', round: 2, p1Id: 'B', p2Id: 'C', winnerId: 'B', p1Points: 4, p2Points: 2 },
      { matchId: 'S3', round: 3, p1Id: 'C', p2Id: 'A', winnerId: 'C', p1Points: 4, p2Points: 2 },
    ];
    const symStandings = computeRoundRobinStandings(
      [
        { playerId: 'A', seed: 3 },
        { playerId: 'B', seed: 1 },
        { playerId: 'C', seed: 2 },
      ],
      symmetricResults,
    );
    expect(symStandings.map((r) => r.playerId)).toEqual(['B', 'C', 'A']);
  });
});

describe('v4 Pro Ops — 2. Swiss Mid-Tournament Drop Verification', () => {
  it('preserves dropped player score/OMW%/compositeScore, marks dropped: true, avoids future pairings, and assigns legal odd Bye', () => {
    const players: SwissPlayerInput[] = Array.from({ length: 8 }, (_, i) => ({
      playerId: `S${i + 1}`,
      initialSeed: i + 1,
    }));

    const results: SwissMatchResult[] = [];

    // Round 1 & Round 2 with all 8 players active
    for (let r = 1; r <= 2; r++) {
      const paired = pairSwissRound({ round: r, players, previousResults: results });
      expect(paired.pairings).toHaveLength(4);
      expect(paired.byePlayerId).toBeNull();
      for (const m of paired.pairings) {
        // Higher-numbered seed wins p1Id for deterministic 2-0 player S1
        results.push({
          matchId: m.matchId,
          round: r,
          p1Id: m.p1Id,
          p2Id: m.p2Id,
          winnerId: m.p1Id,
          p1Points: 4,
          p2Points: 1,
          isBye: false,
        });
      }
    }

    const beforeDropStandings = computeSwissStandings(players, results);
    const s1Before = beforeDropStandings.find((row) => row.playerId === 'S1')!;
    expect(s1Before.wins).toBe(2);
    expect(s1Before.dropped).toBe(false);
    expect(s1Before.active).toBe(true);

    // S1 (2-0 leader!) drops after Round 2 -> 7 active players remain (odd!)
    const playersWithDrop: SwissPlayerInput[] = players.map((p) =>
      p.playerId === 'S1' ? { ...p, droppedAfterRound: 2 } : p,
    );

    const standingsAfterDrop = computeSwissStandings(playersWithDrop, results);
    const s1After = standingsAfterDrop.find((row) => row.playerId === 'S1')!;

    // Historical stats & composite score are 100% preserved
    expect(s1After.dropped).toBe(true);
    expect(s1After.active).toBe(false);
    expect(s1After.wins).toBe(s1Before.wins);
    expect(s1After.matchPoints).toBe(s1Before.matchPoints);
    expect(s1After.omwPct).toBeCloseTo(s1Before.omwPct, 10);
    expect(s1After.swissCompositeScore).toBe(s1Before.swissCompositeScore);
    expect(s1After.opponents).toEqual(s1Before.opponents);

    // Every active player still has dropped: false
    for (const row of standingsAfterDrop) {
      if (row.playerId !== 'S1') {
        expect(row.dropped).toBe(false);
        expect(row.active).toBe(true);
      }
    }

    // Round 3 & Round 4 with 7 active players -> S1 NEVER paired, legal rotating Bye assigned each round
    const byesAssigned = new Set<string>();
    for (let r = 3; r <= 4; r++) {
      const paired = pairSwissRound({
        round: r,
        players: playersWithDrop,
        previousResults: results,
      });
      expect(paired.droppedPlayerIds).toEqual(['S1']);
      expect(paired.rematchFallbackUsed).toBe(false);
      expect(paired.byePlayerId).not.toBeNull();
      expect(paired.byePlayerId).not.toBe('S1');
      expect(byesAssigned.has(paired.byePlayerId!)).toBe(false);
      byesAssigned.add(paired.byePlayerId!);

      // 3 real matches + 1 Bye = 4 pairings, covering all 7 active players and NEVER S1
      expect(paired.pairings).toHaveLength(4);
      const seen = new Set<string>();
      for (const m of paired.pairings) {
        expect(m.p1Id).not.toBe('S1');
        expect(m.p2Id).not.toBe('S1');
        seen.add(m.p1Id);
        if (m.p2Id) seen.add(m.p2Id);

        if (m.isBye || m.p2Id === null) {
          results.push({
            matchId: m.matchId,
            round: r,
            p1Id: m.p1Id,
            p2Id: null,
            winnerId: m.p1Id,
            p1Points: 0,
            p2Points: 0,
            isBye: true,
          });
        } else {
          results.push({
            matchId: m.matchId,
            round: r,
            p1Id: m.p1Id,
            p2Id: m.p2Id,
            winnerId: m.p1Id,
            p1Points: 4,
            p2Points: 2,
            isBye: false,
          });
        }
      }
      expect(seen.size).toBe(7);
      expect(seen.has('S1')).toBe(false);
    }

    // Also verify boolean `dropped: true` without droppedAfterRound excludes player cleanly
    const playersBoolDrop: SwissPlayerInput[] = playersWithDrop.map((p) =>
      p.playerId === 'S8' ? { ...p, dropped: true } : p,
    );
    const r5 = pairSwissRound({ round: 5, players: playersBoolDrop, previousResults: results });
    expect(r5.droppedPlayerIds).toEqual(['S1', 'S8']);
    expect(r5.byePlayerId).toBeNull(); // 6 active players -> even -> no Bye
    expect(r5.pairings).toHaveLength(3);
    for (const m of r5.pairings) {
      expect(['S1', 'S8']).not.toContain(m.p1Id);
      expect(['S1', 'S8']).not.toContain(m.p2Id);
    }
    const finalStandings = computeSwissStandings(playersBoolDrop, results);
    expect(finalStandings.find((r) => r.playerId === 'S8')!.dropped).toBe(true);
    expect(finalStandings.find((r) => r.playerId === 'S1')!.wins).toBe(2);
    expect(finalStandings.find((r) => r.playerId === 'S1')!.matchPoints).toBe(6);
  });
});

describe('v4 Pro Ops — 3. Live Timed Ranked Queue Matching Engine', () => {
  const NOW = 1_700_000_600_000;

  it('validates queue schemas and excludes IDLE, RESTING, IN_MATCH, DROPPED & maxMatchesPerPlayer', () => {
    expect(TimedRankedQueueStatusSchema.parse('QUEUED')).toBe('QUEUED');
    const players: TimedRankedQueuePlayer[] = [
      { playerId: 'Q1', status: 'QUEUED', queuedAtMs: NOW - 60_000, matchesPlayed: 2, rating: 1520, opponentIds: [] },
      { playerId: 'Q2', status: 'QUEUED', queuedAtMs: NOW - 50_000, matchesPlayed: 2, rating: 1510, opponentIds: [] },
      { playerId: 'CAPPED', status: 'QUEUED', queuedAtMs: NOW - 300_000, matchesPlayed: 5, rating: 1515, opponentIds: [] },
      { playerId: 'IDLE1', status: 'IDLE', queuedAtMs: null, matchesPlayed: 0, rating: 1500, opponentIds: [] },
      { playerId: 'REST1', status: 'RESTING', queuedAtMs: NOW - 200_000, matchesPlayed: 1, rating: 1500, opponentIds: [] },
      { playerId: 'PLAY1', status: 'IN_MATCH', queuedAtMs: NOW - 200_000, matchesPlayed: 1, rating: 1500, opponentIds: [] },
      { playerId: 'DROP1', status: 'DROPPED', queuedAtMs: NOW - 200_000, matchesPlayed: 1, rating: 1500, opponentIds: [] },
    ];
    for (const p of players) {
      expect(() => TimedRankedQueuePlayerSchema.parse(p)).not.toThrow();
    }

    const res = findNextTimedRankedAssignments(players, [3, 1, 2], {
      allowRematches: false,
      maxMatchesPerPlayer: 5,
      nowMs: NOW,
    });

    expect(res.assignments).toHaveLength(1);
    expect(res.assignments[0]).toEqual({
      tableNumber: 1,
      p1Id: 'Q1',
      p2Id: 'Q2',
      ratingGap: 10,
      combinedWaitMs: 110_000,
      isRematch: false,
    });
    expect(res.waitingPlayerIds).toEqual([]);
  });

  it('prefers non-rematch opponents even when rematches are allowed, and blocks rematches when disallowed', () => {
    const players: TimedRankedQueuePlayer[] = [
      { playerId: 'A', status: 'QUEUED', queuedAtMs: NOW - 90_000, matchesPlayed: 2, rating: 1500, opponentIds: ['B'] },
      { playerId: 'B', status: 'QUEUED', queuedAtMs: NOW - 85_000, matchesPlayed: 2, rating: 1500, opponentIds: ['A'] },
      { playerId: 'C', status: 'QUEUED', queuedAtMs: NOW - 40_000, matchesPlayed: 2, rating: 1590, opponentIds: [] },
    ];

    // Even with allowRematches: true, non-rematch (A, C) beats rematch (A, B)
    const preferFresh = findNextTimedRankedAssignments(players, [1], {
      allowRematches: true,
      nowMs: NOW,
    });
    expect(preferFresh.assignments).toHaveLength(1);
    expect(preferFresh.assignments[0]!.isRematch).toBe(false);
    expect([preferFresh.assignments[0]!.p1Id, preferFresh.assignments[0]!.p2Id].sort()).toEqual([
      'A',
      'C',
    ]);
    expect(preferFresh.waitingPlayerIds).toEqual(['B']);

    // When only rematch pair remains: allowRematches: false returns 0 assignments, allowRematches: true allows it
    const rematchOnly = players.slice(0, 2);
    const blocked = findNextTimedRankedAssignments(rematchOnly, [1], {
      allowRematches: false,
      nowMs: NOW,
    });
    expect(blocked.assignments).toHaveLength(0);
    expect(blocked.waitingPlayerIds).toEqual(['A', 'B']);

    const allowed = findNextTimedRankedAssignments(rematchOnly, [1], {
      allowRematches: true,
      nowMs: NOW,
    });
    expect(allowed.assignments).toHaveLength(1);
    expect(allowed.assignments[0]!.isRematch).toBe(true);
    expect(allowed.waitingPlayerIds).toEqual([]);
  });

  it('prioritizes longer wait time & fewer matches played, breaks close ties by ratingGap, and enforces freeTables cap', () => {
    // Wait-time priority: W1 (180s) & W2 (150s) beat NEW (5s) even though NEW has slightly closer rating to W1
    const waitPlayers: TimedRankedQueuePlayer[] = [
      { playerId: 'W1', status: 'QUEUED', queuedAtMs: NOW - 180_000, matchesPlayed: 2, rating: 1500, opponentIds: [] },
      { playerId: 'W2', status: 'QUEUED', queuedAtMs: NOW - 150_000, matchesPlayed: 2, rating: 1530, opponentIds: [] },
      { playerId: 'NEW', status: 'QUEUED', queuedAtMs: NOW - 5_000, matchesPlayed: 2, rating: 1500, opponentIds: [] },
    ];
    const waitRes = findNextTimedRankedAssignments(waitPlayers, [4], {
      allowRematches: false,
      nowMs: NOW,
    });
    expect(waitRes.assignments).toHaveLength(1);
    expect(waitRes.assignments[0]!.tableNumber).toBe(4);
    expect([waitRes.assignments[0]!.p1Id, waitRes.assignments[0]!.p2Id]).toEqual(['W1', 'W2']);
    expect(waitRes.waitingPlayerIds).toEqual(['NEW']);

    // Rating-gap closeness when wait times & matchesPlayed are equal + freeTables cap (6 players, 2 tables)
    const sixPlayers: TimedRankedQueuePlayer[] = [
      { playerId: 'R1', status: 'QUEUED', queuedAtMs: NOW - 60_000, matchesPlayed: 2, rating: 1500, opponentIds: [] },
      { playerId: 'R2', status: 'QUEUED', queuedAtMs: NOW - 60_000, matchesPlayed: 2, rating: 1700, opponentIds: [] },
      { playerId: 'R3', status: 'QUEUED', queuedAtMs: NOW - 60_000, matchesPlayed: 2, rating: 1505, opponentIds: [] },
      { playerId: 'R4', status: 'QUEUED', queuedAtMs: NOW - 60_000, matchesPlayed: 2, rating: 1710, opponentIds: [] },
      { playerId: 'R5', status: 'QUEUED', queuedAtMs: NOW - 60_000, matchesPlayed: 2, rating: 1600, opponentIds: [] },
      { playerId: 'R6', status: 'QUEUED', queuedAtMs: NOW - 60_000, matchesPlayed: 2, rating: 1850, opponentIds: [] },
    ];
    const capped = findNextTimedRankedAssignments(sixPlayers, [2, 5], {
      allowRematches: false,
      nowMs: NOW,
    });
    expect(capped.assignments).toHaveLength(2);
    expect(capped.assignments.map((a) => a.tableNumber)).toEqual([2, 5]);
    expect(capped.assignments[0]!.ratingGap).toBe(5); // (R1, R3)
    expect(capped.assignments[1]!.ratingGap).toBe(10); // (R2, R4)
    expect(capped.waitingPlayerIds).toHaveLength(2);
    const assignedIds = new Set(capped.assignments.flatMap((a) => [a.p1Id, a.p2Id]));
    expect(assignedIds.size).toBe(4);

    // Anti-stranding across 2 free tables when allowRematches: false
    // P1 played P3 & P4 (can only play P2); P2, P3, P4 can all play each other
    const antiStrandPlayers: TimedRankedQueuePlayer[] = [
      { playerId: 'P1', status: 'QUEUED', queuedAtMs: NOW - 40_000, matchesPlayed: 2, rating: 1500, opponentIds: ['P3', 'P4'] },
      { playerId: 'P2', status: 'QUEUED', queuedAtMs: NOW - 90_000, matchesPlayed: 2, rating: 1500, opponentIds: [] },
      { playerId: 'P3', status: 'QUEUED', queuedAtMs: NOW - 85_000, matchesPlayed: 2, rating: 1500, opponentIds: ['P1'] },
      { playerId: 'P4', status: 'QUEUED', queuedAtMs: NOW - 35_000, matchesPlayed: 2, rating: 1500, opponentIds: ['P1'] },
    ];
    const antiStrand = findNextTimedRankedAssignments(antiStrandPlayers, [1, 2], {
      allowRematches: false,
      nowMs: NOW,
    });
    expect(antiStrand.assignments).toHaveLength(2);
    expect(antiStrand.assignments.every((a) => !a.isRematch)).toBe(true);
    expect(antiStrand.waitingPlayerIds).toEqual([]);

    // Confirm existing ELO standings remain intact
    const eloCheck = computeTimedRankedStandings(
      [{ playerId: 'A' }, { playerId: 'B' }],
      [{ matchId: 'M1', p1Id: 'A', p2Id: 'B', winnerId: 'A', p1Points: 4, p2Points: 2 }],
      { minValidMatches: 1 },
    );
    expect(eloCheck.standings[0]!.playerId).toBe('A');
    expect(eloCheck.standings[0]!.rating).toBe(1516);
  });
});

describe('v4 Pro Ops — 4. Judge Authorization, Score Correction Requests & Round-Advance Guard', () => {
  it('validates JudgeAssignment & ScoreCorrectionRequest schemas and enforces table authorization', () => {
    expect(JudgeRoleSchema.parse('HEAD_JUDGE')).toBe('HEAD_JUDGE');
    expect(ScoreCorrectionStatusSchema.parse('PENDING')).toBe('PENDING');

    const headJudge: JudgeAssignment = JudgeAssignmentSchema.parse({
      judgeId: 'judge-head-1',
      displayName: '阿明主審',
      role: 'HEAD_JUDGE',
      assignedTables: 'ALL',
      joinedAt: '2026-12-16T01:00:00Z',
    });

    const tableAssistant: JudgeAssignment = JudgeAssignmentSchema.parse({
      judgeId: 'judge-asst-1',
      displayName: '副審小陳',
      role: 'ASSISTANT_JUDGE',
      assignedTables: [1, 2],
      inviteCode: 'JDG-4K9M',
      joinedAt: '2026-12-16T01:05:00Z',
      isAlsoPlayer: true,
    });

    const rovingAssistant: JudgeAssignment = JudgeAssignmentSchema.parse({
      judgeId: 'judge-asst-2',
      displayName: '機動副審',
      role: 'ASSISTANT_JUDGE',
      assignedTables: 'ALL',
      joinedAt: '2026-12-16T01:06:00Z',
    });

    const restrictedHead: JudgeAssignment = JudgeAssignmentSchema.parse({
      judgeId: 'judge-head-2',
      displayName: '總裁判',
      role: 'HEAD_JUDGE',
      assignedTables: [1],
      joinedAt: '2026-12-16T01:00:00Z',
    });

    // HEAD_JUDGE can score any valid table
    expect(canJudgeScoreTable(headJudge, 1)).toBe(true);
    expect(canJudgeScoreTable(headJudge, 8)).toBe(true);
    expect(canJudgeScoreTable(restrictedHead, 5)).toBe(true);
    expect(canJudgeScoreTable(headJudge, 0)).toBe(false);
    expect(canJudgeScoreTable(headJudge, -2)).toBe(false);
    expect(canJudgeScoreTable(headJudge, 1.5)).toBe(false);

    // ASSISTANT_JUDGE with explicit tables only authorized on assigned tables
    expect(canJudgeScoreTable(tableAssistant, 1)).toBe(true);
    expect(canJudgeScoreTable(tableAssistant, 2)).toBe(true);
    expect(canJudgeScoreTable(tableAssistant, 3)).toBe(false);

    // ASSISTANT_JUDGE with 'ALL' authorized on any valid table
    expect(canJudgeScoreTable(rovingAssistant, 4)).toBe(true);
    expect(canJudgeScoreTable(rovingAssistant, 0)).toBe(false);

    // ScoreCorrectionRequest schema round-trip
    const correction: ScoreCorrectionRequest = ScoreCorrectionRequestSchema.parse({
      requestId: 'scr-001',
      tournamentId: 'hk-mk-gp-35',
      matchId: 'SW-R3-T2',
      tableNumber: 2,
      roundLabel: 'Swiss Round 3',
      requestedByJudgeId: 'judge-asst-1',
      requestedByName: '副審小陳',
      previousScoreP1: 4,
      previousScoreP2: 2,
      proposedScoreP1: 2,
      proposedScoreP2: 4,
      proposedWinnerId: 'P12',
      reason: 'Accidental P1/P2 side swap during rapid entry',
      status: 'PENDING',
      createdAt: '2026-12-16T02:00:00Z',
      reviewedByJudgeId: null,
      reviewedAt: null,
      reviewNote: null,
    });
    expect(correction.status).toBe('PENDING');
    expect(correction.tableNumber).toBe(2);
  });

  it('blocks round advance when any match is incomplete and allows once all complete', () => {
    const blocked = evaluateRoundAdvanceGuard([
      { matchId: 'SW-R2-T1', tableNumber: 1, completed: true },
      { matchId: 'SW-R2-T2', tableNumber: 4, completed: false },
      { matchId: 'SW-R2-T3', tableNumber: 2, completed: false },
      { matchId: 'SW-R2-T4', tableNumber: 3, completed: true },
    ]);

    expect(blocked.allowed).toBe(false);
    expect(blocked.pendingCount).toBe(2);
    expect(blocked.pendingMatchIds).toEqual(['SW-R2-T2', 'SW-R2-T3']);
    expect(blocked.pendingTables).toEqual([2, 4]);
    expect(blocked.message).toContain('2 incomplete matches');
    expect(blocked.message).toContain('#2');
    expect(blocked.message).toContain('#4');

    const ready = evaluateRoundAdvanceGuard([
      { matchId: 'SW-R2-T1', tableNumber: 1, completed: true },
      { matchId: 'SW-R2-T2', tableNumber: 2, completed: true },
    ]);
    expect(ready.allowed).toBe(true);
    expect(ready.pendingCount).toBe(0);
    expect(ready.pendingMatchIds).toEqual([]);
    expect(ready.pendingTables).toEqual([]);
  });
});

describe('v4 Pro Ops — 5. Wizard v4 Round-Robin Support (N=3..16 & 3..8 Store Recommendation)', () => {
  it.each([
    { n: 4, s: 2, rounds: 3, totalMatches: 6, perRound: 2, wavesPerRound: 1, hasBye: false },
    { n: 5, s: 2, rounds: 5, totalMatches: 10, perRound: 2, wavesPerRound: 1, hasBye: true },
    { n: 8, s: 2, rounds: 7, totalMatches: 28, perRound: 4, wavesPerRound: 2, hasBye: false },
    { n: 16, s: 4, rounds: 15, totalMatches: 120, perRound: 8, wavesPerRound: 2, hasBye: false },
  ])(
    'computes exact Round-Robin rounds, total matches & parallel-machine C_max for N=$n @ S=$s',
    ({ n, s, rounds, totalMatches, perRound, wavesPerRound, hasBye }) => {
      const summary = computeRoundRobinSummary(n);
      expect(summary.rounds).toBe(rounds);
      expect(summary.totalMatches).toBe(totalMatches);
      expect(summary.matchesPerRound).toBe(perRound);
      expect(summary.hasRotatingBye).toBe(hasBye);
      expect(summary.supported).toBe(true);
      expect(summary.recommendedForStoreTournament).toBe(n <= 8);

      const est = estimateTournamentMakespan({
        entryStage: 'ROUND_ROBIN',
        playerCount: n,
        topCutSize: 0,
        topCutFormat: 'NONE',
        matchFormat: '3ON3_4_4',
        stadiumCount: s,
      });

      const expectedSlots = rounds * wavesPerRound;
      const expectedOverhead = rounds * MAKESPAN_CONSTANTS.pairingOverheadPerRoundMinutes;
      const expectedMin = Math.round(
        expectedSlots * MAKESPAN_CONSTANTS.matchMinutes.THREE_ON_THREE_4PT.min + expectedOverhead,
      );
      const expectedMax = Math.round(
        expectedSlots * MAKESPAN_CONSTANTS.matchMinutes.THREE_ON_THREE_4PT.max + expectedOverhead,
      );

      expect(est.breakdown.prelim.matchesMin).toBe(totalMatches);
      expect(est.breakdown.prelim.matchesMax).toBe(totalMatches);
      expect(est.breakdown.prelim.waves).toHaveLength(rounds);
      expect(est.breakdown.prelim.waves!.every((w) => w === perRound)).toBe(true);
      expect(est.breakdown.prelim.waveSlotsMin).toBe(expectedSlots);
      expect(est.minMinutes).toBe(expectedMin);
      expect(est.maxMinutes).toBe(expectedMax);

      // Supported cleanly through N=16 without forced switch away from ROUND_ROBIN
      const rec = buildWizardRecommendation({
        entryStage: 'ROUND_ROBIN',
        playerCount: n,
        topCutSize: 0,
        stadiumCount: s,
      });
      expect(rec.recommendedAnswers.entryStage).toBe('ROUND_ROBIN');
      expect(rec.roundRobinSummary).toEqual(summary);
      expect(getLegalTopCutOptions('ROUND_ROBIN', n).warning).toBeUndefined();
    },
  );

  it('recommends ROUND_ROBIN as an option for 3..8 store tournaments while preserving Swiss/Timed/Direct behavior', () => {
    expect(getPlayerCountChips('ROUND_ROBIN')).toEqual([4, 6, 8, 12, 16]);

    for (let n = 3; n <= 8; n++) {
      const rec = buildWizardRecommendation({
        entryStage: n >= 6 ? 'SWISS_TO_TOPCUT' : 'ROUND_ROBIN',
        playerCount: n,
        stadiumCount: 2,
      });
      expect(rec.recommendedEntryStageOptions).toContain('ROUND_ROBIN');
      expect(rec.roundRobinSummary?.recommendedForStoreTournament).toBe(true);

      if (n >= 6) {
        // SWISS_TO_TOPCUT remains completely intact for 6..8 while surfacing ROUND_ROBIN option
        const swissOpts = getLegalTopCutOptions('SWISS_TO_TOPCUT', n);
        expect(swissOpts.requiresEntryStageReroute).toBe(false);
        expect(swissOpts.defaultCutSize).toBe(4);
        expect(swissOpts.suggestedEntryStages).toContain('ROUND_ROBIN');
        expect(rec.normalizedAnswers.entryStage).toBe('SWISS_TO_TOPCUT');
      }
    }

    // N=17+ Round Robin still warns and recommends SWISS_TO_TOPCUT
    const rr20 = buildWizardRecommendation({
      entryStage: 'ROUND_ROBIN',
      playerCount: 20,
      stadiumCount: 4,
    });
    expect(getLegalTopCutOptions('ROUND_ROBIN', 20).warning).toBeDefined();
    expect(rr20.recommendedAnswers.entryStage).toBe('SWISS_TO_TOPCUT');
  });
});

describe('v4 Pro Ops — 6. Regional Community Leaderboard Points Helper', () => {
  it('awards Top 8 points for GP/G1/G2, Top 4 points for G3/S1, and strictly ranks tiers', () => {
    const tiers: CommunityEventTier[] = ['GP', 'G1', 'G2', 'G3', 'S1'];
    for (const tier of tiers) {
      expect(CommunityEventTierSchema.parse(tier)).toBe(tier);
      expect(COMMUNITY_TIER_POINTS[tier]).toBeDefined();
    }

    // Top 8 tiers: GP, G1, G2
    for (const tier of ['GP', 'G1', 'G2'] as const) {
      let prev = Infinity;
      for (let place = 1; place <= 8; place++) {
        const pts = computeCommunityLeaderboardPoints(tier, place);
        expect(pts).toBeGreaterThan(0);
        expect(pts).toBeLessThanOrEqual(prev);
        expect(pts).toBe(COMMUNITY_TIER_POINTS[tier][place]);
        prev = pts;
      }
      expect(computeCommunityLeaderboardPoints(tier, 9)).toBe(0);
      expect(computeCommunityLeaderboardPoints(tier, 16)).toBe(0);
    }

    // Top 4 tiers: G3, S1
    for (const tier of ['G3', 'S1'] as const) {
      let prev = Infinity;
      for (let place = 1; place <= 4; place++) {
        const pts = computeCommunityLeaderboardPoints(tier, place);
        expect(pts).toBeGreaterThan(0);
        expect(pts).toBeLessThanOrEqual(prev);
        expect(pts).toBe(COMMUNITY_TIER_POINTS[tier][place]);
        prev = pts;
      }
      expect(computeCommunityLeaderboardPoints(tier, 5)).toBe(0);
      expect(computeCommunityLeaderboardPoints(tier, 8)).toBe(0);
    }

    // Strict tier ordering for every podium/top-4 placement: GP > G1 > G2 > G3 > S1
    for (let place = 1; place <= 4; place++) {
      expect(computeCommunityLeaderboardPoints('GP', place)).toBeGreaterThan(
        computeCommunityLeaderboardPoints('G1', place),
      );
      expect(computeCommunityLeaderboardPoints('G1', place)).toBeGreaterThan(
        computeCommunityLeaderboardPoints('G2', place),
      );
      expect(computeCommunityLeaderboardPoints('G2', place)).toBeGreaterThan(
        computeCommunityLeaderboardPoints('G3', place),
      );
      expect(computeCommunityLeaderboardPoints('G3', place)).toBeGreaterThan(
        computeCommunityLeaderboardPoints('S1', place),
      );
    }

    // Strict tier ordering for 5th-8th: GP > G1 > G2 > 0
    for (let place = 5; place <= 8; place++) {
      expect(computeCommunityLeaderboardPoints('GP', place)).toBeGreaterThan(
        computeCommunityLeaderboardPoints('G1', place),
      );
      expect(computeCommunityLeaderboardPoints('G1', place)).toBeGreaterThan(
        computeCommunityLeaderboardPoints('G2', place),
      );
      expect(computeCommunityLeaderboardPoints('G2', place)).toBeGreaterThan(0);
    }

    // Invalid placements cleanly return 0
    expect(computeCommunityLeaderboardPoints('GP', 0)).toBe(0);
    expect(computeCommunityLeaderboardPoints('GP', -1)).toBe(0);
    expect(computeCommunityLeaderboardPoints('GP', 1.5)).toBe(0);
    expect(computeCommunityLeaderboardPoints('G3', Number.NaN)).toBe(0);
  });
});
