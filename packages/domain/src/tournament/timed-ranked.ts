import { z } from 'zod';

export interface TimedRankedPlayerInput {
  playerId: string;
  initialSeed?: number;
  initialRating?: number;
}

export interface TimedRankedMatchInput {
  matchId: string;
  p1Id: string;
  p2Id: string;
  winnerId: string | null;
  p1Points: number;
  p2Points: number;
  playedAt?: string;
  seq?: number;
  isForfeit?: boolean;
  forfeitSide?: 'P1' | 'P2' | 'BOTH';
  forfeitReason?: string | null;
}

export interface TimedRankedOptions {
  initialRating?: number;
  kFactor?: number;
  maxDelta?: number;
  minValidMatches?: number;
  ratingScale?: number;
  roundMode?: 'INTEGER' | 'DECIMAL_2';
}

export interface TimedRankedMatchDelta {
  matchId: string;
  p1Id: string;
  p2Id: string;
  winnerId: string | null;
  p1RatingBefore: number;
  p1RatingAfter: number;
  p1Delta: number;
  p2RatingBefore: number;
  p2RatingAfter: number;
  p2Delta: number;
  isForfeit?: boolean;
}

export interface TimedRankedStandingRow {
  rank: number;
  playerId: string;
  initialSeed: number;
  rating: number;
  ratingDelta: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  qualified: boolean;
  winRate: number;
  pointsFor: number;
  pointsAgainst: number;
  netPointDiff: number;
}

export interface TimedRankedResult {
  standings: TimedRankedStandingRow[];
  matchDeltas: TimedRankedMatchDelta[];
  options: Required<TimedRankedOptions>;
}

export const DEFAULT_TIMED_RANKED_OPTIONS: Required<TimedRankedOptions> = {
  initialRating: 1500,
  kFactor: 32,
  maxDelta: 21,
  minValidMatches: 5,
  ratingScale: 400,
  roundMode: 'INTEGER',
};

/**
 * Computes symmetric ELO delta for a decisive match, bounded by maxDelta (default 21).
 * Winner gains +delta and loser drops -delta, conserving the total rating pool.
 */
export function calculateEloDelta(
  winnerRating: number,
  loserRating: number,
  options: Pick<TimedRankedOptions, 'kFactor' | 'maxDelta' | 'ratingScale' | 'roundMode'> = {},
): number {
  const kFactor = options.kFactor ?? DEFAULT_TIMED_RANKED_OPTIONS.kFactor;
  const maxDelta = options.maxDelta ?? DEFAULT_TIMED_RANKED_OPTIONS.maxDelta;
  const ratingScale = options.ratingScale ?? DEFAULT_TIMED_RANKED_OPTIONS.ratingScale;
  const roundMode = options.roundMode ?? DEFAULT_TIMED_RANKED_OPTIONS.roundMode;

  const expectedWinner = 1 / (1 + Math.pow(10, (loserRating - winnerRating) / ratingScale));
  const rawGain = kFactor * (1 - expectedWinner);

  if (roundMode === 'DECIMAL_2') {
    const clamped = Math.max(0.01, Math.min(maxDelta, rawGain));
    return Number(clamped.toFixed(2));
  }

  return Math.max(1, Math.min(maxDelta, Math.round(rawGain)));
}

/**
 * Live-queue Timed Ranked ELO engine (e.g. UX10 19-player Ranked -> Top 8).
 * - Starts every player at `initialRating` (default 1500).
 * - Applies capped ELO updates (`maxDelta` default 21) sequentially in match order.
 * - Strictly sorts players with `matchesPlayed >= minValidMatches` (default 5)
 *   ABOVE unqualified players (so 0-0 / 1500 sits below all qualified players).
 */
export function computeTimedRankedStandings(
  players: readonly TimedRankedPlayerInput[],
  matches: readonly TimedRankedMatchInput[],
  options: TimedRankedOptions = {},
): TimedRankedResult {
  const resolved: Required<TimedRankedOptions> = {
    initialRating: options.initialRating ?? DEFAULT_TIMED_RANKED_OPTIONS.initialRating,
    kFactor: options.kFactor ?? DEFAULT_TIMED_RANKED_OPTIONS.kFactor,
    maxDelta: options.maxDelta ?? DEFAULT_TIMED_RANKED_OPTIONS.maxDelta,
    minValidMatches: options.minValidMatches ?? DEFAULT_TIMED_RANKED_OPTIONS.minValidMatches,
    ratingScale: options.ratingScale ?? DEFAULT_TIMED_RANKED_OPTIONS.ratingScale,
    roundMode: options.roundMode ?? DEFAULT_TIMED_RANKED_OPTIONS.roundMode,
  };

  interface MutablePlayer {
    playerId: string;
    initialSeed: number;
    initialRating: number;
    rating: number;
    wins: number;
    losses: number;
    pointsFor: number;
    pointsAgainst: number;
  }

  const state = new Map<string, MutablePlayer>();
  players.forEach((p, idx) => {
    const startRating = p.initialRating ?? resolved.initialRating;
    state.set(p.playerId, {
      playerId: p.playerId,
      initialSeed: p.initialSeed ?? idx + 1,
      initialRating: startRating,
      rating: startRating,
      wins: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    });
  });

  // Order matches deterministically by seq -> playedAt -> original index
  const orderedMatches = matches
    .map((m, idx) => ({ m, idx }))
    .sort((a, b) => {
      if (a.m.seq !== undefined && b.m.seq !== undefined && a.m.seq !== b.m.seq) {
        return a.m.seq - b.m.seq;
      }
      if (a.m.playedAt && b.m.playedAt && a.m.playedAt !== b.m.playedAt) {
        return a.m.playedAt.localeCompare(b.m.playedAt);
      }
      return a.idx - b.idx;
    });

  const matchDeltas: TimedRankedMatchDelta[] = [];

  for (const { m } of orderedMatches) {
    if (!state.has(m.p1Id)) {
      state.set(m.p1Id, {
        playerId: m.p1Id,
        initialSeed: state.size + 1,
        initialRating: resolved.initialRating,
        rating: resolved.initialRating,
        wins: 0,
        losses: 0,
        pointsFor: 0,
        pointsAgainst: 0,
      });
    }
    if (!state.has(m.p2Id)) {
      state.set(m.p2Id, {
        playerId: m.p2Id,
        initialSeed: state.size + 1,
        initialRating: resolved.initialRating,
        rating: resolved.initialRating,
        wins: 0,
        losses: 0,
        pointsFor: 0,
        pointsAgainst: 0,
      });
    }

    const p1 = state.get(m.p1Id)!;
    const p2 = state.get(m.p2Id)!;

    const isDoubleForfeit =
      m.isForfeit === true && (m.forfeitSide === 'BOTH' || m.winnerId === null);

    if (!isDoubleForfeit && m.winnerId !== p1.playerId && m.winnerId !== p2.playerId) {
      throw new Error(
        `Invalid TimedRankedMatchInput ${m.matchId}: winnerId "${m.winnerId}" matches neither "${p1.playerId}" nor "${p2.playerId}"`,
      );
    }

    const p1Before = p1.rating;
    const p2Before = p2.rating;

    if (isDoubleForfeit) {
      p1.pointsFor += m.p1Points;
      p1.pointsAgainst += m.p2Points;
      p2.pointsFor += m.p2Points;
      p2.pointsAgainst += m.p1Points;
      p1.losses += 1;
      p2.losses += 1;

      matchDeltas.push({
        matchId: m.matchId,
        p1Id: p1.playerId,
        p2Id: p2.playerId,
        winnerId: null,
        p1RatingBefore: p1Before,
        p1RatingAfter: p1.rating,
        p1Delta: 0,
        p2RatingBefore: p2Before,
        p2RatingAfter: p2.rating,
        p2Delta: 0,
        isForfeit: true,
      });
      continue;
    }

    const p1Won = m.winnerId === p1.playerId;

    const delta = calculateEloDelta(
      p1Won ? p1Before : p2Before,
      p1Won ? p2Before : p1Before,
      resolved,
    );

    const p1Delta = p1Won ? delta : -delta;
    const p2Delta = p1Won ? -delta : delta;

    p1.rating =
      resolved.roundMode === 'DECIMAL_2'
        ? Number((p1Before + p1Delta).toFixed(2))
        : Math.round(p1Before + p1Delta);
    p2.rating =
      resolved.roundMode === 'DECIMAL_2'
        ? Number((p2Before + p2Delta).toFixed(2))
        : Math.round(p2Before + p2Delta);

    p1.pointsFor += m.p1Points;
    p1.pointsAgainst += m.p2Points;
    p2.pointsFor += m.p2Points;
    p2.pointsAgainst += m.p1Points;

    if (p1Won) {
      p1.wins += 1;
      p2.losses += 1;
    } else {
      p2.wins += 1;
      p1.losses += 1;
    }

    matchDeltas.push({
      matchId: m.matchId,
      p1Id: p1.playerId,
      p2Id: p2.playerId,
      winnerId: m.winnerId,
      p1RatingBefore: p1Before,
      p1RatingAfter: p1.rating,
      p1Delta,
      p2RatingBefore: p2Before,
      p2RatingAfter: p2.rating,
      p2Delta,
      ...(m.isForfeit ? { isForfeit: true } : {}),
    });
  }

  const standings: TimedRankedStandingRow[] = [...state.values()].map((p) => {
    const matchesPlayed = p.wins + p.losses;
    const ratingDelta =
      resolved.roundMode === 'DECIMAL_2'
        ? Number((p.rating - p.initialRating).toFixed(2))
        : Math.round(p.rating - p.initialRating);
    return {
      rank: 0,
      playerId: p.playerId,
      initialSeed: p.initialSeed,
      rating: p.rating,
      ratingDelta,
      wins: p.wins,
      losses: p.losses,
      matchesPlayed,
      qualified: matchesPlayed >= resolved.minValidMatches,
      winRate: matchesPlayed > 0 ? p.wins / matchesPlayed : 0,
      pointsFor: p.pointsFor,
      pointsAgainst: p.pointsAgainst,
      netPointDiff: p.pointsFor - p.pointsAgainst,
    };
  });

  standings.sort((a, b) => {
    if (a.qualified !== b.qualified) return a.qualified ? -1 : 1;
    if (b.rating !== a.rating) return b.rating - a.rating;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.netPointDiff !== a.netPointDiff) return b.netPointDiff - a.netPointDiff;
    if (b.matchesPlayed !== a.matchesPlayed) return b.matchesPlayed - a.matchesPlayed;
    if (a.initialSeed !== b.initialSeed) return a.initialSeed - b.initialSeed;
    return a.playerId.localeCompare(b.playerId);
  });

  for (let i = 0; i < standings.length; i++) {
    standings[i]!.rank = i + 1;
  }

  return {
    standings,
    matchDeltas,
    options: resolved,
  };
}

// ---------------------------------------------------------------------------
// Live Timed Ranked Queue Matching Engine (v4 Pro Ops)
// ---------------------------------------------------------------------------

export const TimedRankedQueueStatusSchema = z.enum([
  'IDLE',
  'QUEUED',
  'IN_MATCH',
  'RESTING',
  'DROPPED',
]);
export type TimedRankedQueueStatus = z.infer<typeof TimedRankedQueueStatusSchema>;

export const TimedRankedQueuePlayerSchema = z.object({
  playerId: z.string().min(1),
  status: TimedRankedQueueStatusSchema,
  queuedAtMs: z.number().finite().nullable(),
  matchesPlayed: z.number().int().min(0),
  rating: z.number().finite(),
  opponentIds: z.array(z.string().min(1)),
});
export type TimedRankedQueuePlayer = z.infer<typeof TimedRankedQueuePlayerSchema>;

export const TimedRankedAssignmentSchema = z.object({
  tableNumber: z.number().int().positive(),
  p1Id: z.string().min(1),
  p2Id: z.string().min(1),
  ratingGap: z.number().min(0),
  combinedWaitMs: z.number().min(0),
  isRematch: z.boolean(),
});
export type TimedRankedAssignment = z.infer<typeof TimedRankedAssignmentSchema>;

export interface FindNextTimedRankedAssignmentsOptions {
  allowRematches: boolean;
  maxMatchesPerPlayer?: number;
  nowMs: number;
}

export interface TimedRankedQueueMatchResult {
  assignments: TimedRankedAssignment[];
  waitingPlayerIds: string[];
}

const WAIT_SECONDS_PRIORITY_WEIGHT = 2;
const MATCHES_PLAYED_PENALTY_WEIGHT = 90;

/**
 * Pure live-queue matcher for Timed Ranked sessions.
 *
 * Priority cascade:
 * 1. Eligible players only: `status === 'QUEUED'` and strictly below `maxMatchesPerPlayer` (if set).
 *    Never assigns IDLE / RESTING / IN_MATCH / DROPPED players or double-books any player.
 * 2. Prefer non-rematch pairings strictly ahead of rematches (forbids rematches when `allowRematches === false`).
 * 3. Prioritize longer wait time & fewer matches played, then smallest ratingGap.
 */
export function findNextTimedRankedAssignments(
  players: readonly TimedRankedQueuePlayer[],
  freeTables: readonly number[],
  opts: FindNextTimedRankedAssignmentsOptions,
): TimedRankedQueueMatchResult {
  const uniqueTables = [
    ...new Set(freeTables.filter((t) => Number.isInteger(t) && t > 0)),
  ].sort((a, b) => a - b);

  interface EligibleEntry {
    player: TimedRankedQueuePlayer;
    waitMs: number;
    opponentSet: ReadonlySet<string>;
  }

  const seenIds = new Set<string>();
  const eligible: EligibleEntry[] = [];

  for (const p of players) {
    if (seenIds.has(p.playerId)) continue;
    seenIds.add(p.playerId);

    if (p.status !== 'QUEUED') continue;
    if (
      opts.maxMatchesPerPlayer !== undefined &&
      p.matchesPlayed >= opts.maxMatchesPerPlayer
    ) {
      continue;
    }

    const waitMs =
      p.queuedAtMs !== null && Number.isFinite(p.queuedAtMs)
        ? Math.max(0, opts.nowMs - p.queuedAtMs)
        : 0;

    eligible.push({
      player: p,
      waitMs,
      opponentSet: new Set(p.opponentIds),
    });
  }

  const comparePlayersByUrgency = (a: EligibleEntry, b: EligibleEntry): number => {
    if (b.waitMs !== a.waitMs) return b.waitMs - a.waitMs;
    if (a.player.matchesPlayed !== b.player.matchesPlayed) {
      return a.player.matchesPlayed - b.player.matchesPlayed;
    }
    if (b.player.rating !== a.player.rating) return b.player.rating - a.player.rating;
    return a.player.playerId.localeCompare(b.player.playerId);
  };

  eligible.sort(comparePlayersByUrgency);

  if (uniqueTables.length === 0 || eligible.length < 2) {
    return {
      assignments: [],
      waitingPlayerIds: eligible.map((e) => e.player.playerId),
    };
  }

  interface CandidatePair {
    i: number;
    j: number;
    p1Id: string;
    p2Id: string;
    ratingGap: number;
    combinedWaitMs: number;
    combinedMatches: number;
    isRematch: boolean;
    score: number;
  }

  const makePair = (i: number, j: number): CandidatePair => {
    const a = eligible[i]!;
    const b = eligible[j]!;
    // eligible is already sorted by urgency, so i < j means a has >= urgency than b
    const first = i < j ? a : b;
    const second = i < j ? b : a;
    const isRematch =
      first.opponentSet.has(second.player.playerId) ||
      second.opponentSet.has(first.player.playerId);
    const ratingGap = Math.abs(first.player.rating - second.player.rating);
    const combinedWaitMs = first.waitMs + second.waitMs;
    const combinedMatches = first.player.matchesPlayed + second.player.matchesPlayed;
    const score =
      (combinedWaitMs / 1000) * WAIT_SECONDS_PRIORITY_WEIGHT -
      combinedMatches * MATCHES_PLAYED_PENALTY_WEIGHT -
      ratingGap;

    return {
      i: Math.min(i, j),
      j: Math.max(i, j),
      p1Id: first.player.playerId,
      p2Id: second.player.playerId,
      ratingGap,
      combinedWaitMs,
      combinedMatches,
      isRematch,
      score,
    };
  };

  const candidates: CandidatePair[] = [];
  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      const pair = makePair(i, j);
      if (!opts.allowRematches && pair.isRematch) continue;
      candidates.push(pair);
    }
  }

  const comparePairs = (a: CandidatePair, b: CandidatePair): number => {
    if (a.isRematch !== b.isRematch) return a.isRematch ? 1 : -1;
    if (Math.abs(b.score - a.score) > 1e-9) return b.score - a.score;
    if (b.combinedWaitMs !== a.combinedWaitMs) return b.combinedWaitMs - a.combinedWaitMs;
    if (a.combinedMatches !== b.combinedMatches) return a.combinedMatches - b.combinedMatches;
    if (a.ratingGap !== b.ratingGap) return a.ratingGap - b.ratingGap;
    const p1Cmp = a.p1Id.localeCompare(b.p1Id);
    if (p1Cmp !== 0) return p1Cmp;
    return a.p2Id.localeCompare(b.p2Id);
  };

  candidates.sort(comparePairs);

  const maxAssignments = Math.min(uniqueTables.length, Math.floor(eligible.length / 2));
  const used = new Set<number>();
  const chosen: CandidatePair[] = [];

  // Pass 1: greedy priority selection among non-rematch pairs first
  for (const cand of candidates) {
    if (chosen.length >= maxAssignments) break;
    if (cand.isRematch) break;
    if (used.has(cand.i) || used.has(cand.j)) continue;
    used.add(cand.i);
    used.add(cand.j);
    chosen.push(cand);
  }

  // Augmenting 1-swap check: if free tables remain and >=2 unused players are blocked only by
  // greedy stranding, swap one chosen non-rematch pair (u, v) -> (u, x) + (v, y) to fill more tables cleanly.
  let improved = true;
  while (improved && chosen.length < maxAssignments) {
    improved = false;
    const freeIndices: number[] = [];
    for (let idx = 0; idx < eligible.length; idx++) {
      if (!used.has(idx)) freeIndices.push(idx);
    }
    if (freeIndices.length < 2) break;

    outer: for (let cIdx = 0; cIdx < chosen.length; cIdx++) {
      const existing = chosen[cIdx]!;
      for (let aPos = 0; aPos < freeIndices.length; aPos++) {
        for (let bPos = aPos + 1; bPos < freeIndices.length; bPos++) {
          const x = freeIndices[aPos]!;
          const y = freeIndices[bPos]!;
          const opt1A = makePair(existing.i, x);
          const opt1B = makePair(existing.j, y);
          if (!opt1A.isRematch && !opt1B.isRematch) {
            chosen.splice(cIdx, 1, opt1A, opt1B);
            used.add(x);
            used.add(y);
            improved = true;
            break outer;
          }
          const opt2A = makePair(existing.i, y);
          const opt2B = makePair(existing.j, x);
          if (!opt2A.isRematch && !opt2B.isRematch) {
            chosen.splice(cIdx, 1, opt2A, opt2B);
            used.add(x);
            used.add(y);
            improved = true;
            break outer;
          }
        }
      }
    }
  }

  // Pass 2: if rematches are allowed and tables remain free, fill remaining slots with best rematches
  if (opts.allowRematches && chosen.length < maxAssignments) {
    for (const cand of candidates) {
      if (chosen.length >= maxAssignments) break;
      if (!cand.isRematch) continue;
      if (used.has(cand.i) || used.has(cand.j)) continue;
      used.add(cand.i);
      used.add(cand.j);
      chosen.push(cand);
    }
  }

  chosen.sort(comparePairs);

  const assignments: TimedRankedAssignment[] = chosen.map((pair, idx) => ({
    tableNumber: uniqueTables[idx]!,
    p1Id: pair.p1Id,
    p2Id: pair.p2Id,
    ratingGap: pair.ratingGap,
    combinedWaitMs: pair.combinedWaitMs,
    isRematch: pair.isRematch,
  }));

  const waitingPlayerIds: string[] = [];
  for (let idx = 0; idx < eligible.length; idx++) {
    if (!used.has(idx)) {
      waitingPlayerIds.push(eligible[idx]!.player.playerId);
    }
  }

  return {
    assignments,
    waitingPlayerIds,
  };
}
