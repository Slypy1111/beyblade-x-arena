import { z } from 'zod';

export const ROUND_ROBIN_MIN_PLAYERS = 3;
export const ROUND_ROBIN_MAX_PLAYERS = 16;

export const RoundRobinPairingSchema = z.object({
  matchId: z.string().min(1),
  round: z.number().int().min(1),
  tableNumber: z.number().int().min(1),
  p1Id: z.string().min(1),
  p2Id: z.string().min(1),
  targetScore: z.number().int().min(1),
});
export type RoundRobinPairing = z.infer<typeof RoundRobinPairingSchema>;

export const RoundRobinMatchResultSchema = z.object({
  matchId: z.string().min(1),
  round: z.number().int().min(1),
  p1Id: z.string().min(1),
  p2Id: z.string().min(1),
  winnerId: z.string().min(1).nullable(),
  p1Points: z.number().int().min(0),
  p2Points: z.number().int().min(0),
  isForfeit: z.boolean().optional(),
  forfeitSide: z.enum(['P1', 'P2', 'BOTH']).optional(),
  forfeitReason: z.string().nullable().optional(),
});
export type RoundRobinMatchResult = z.infer<typeof RoundRobinMatchResultSchema>;

export const RoundRobinRoundSchema = z.object({
  round: z.number().int().min(1),
  roundLabel: z.string().min(1),
  pairings: z.array(RoundRobinPairingSchema),
  byePlayerId: z.string().min(1).nullable(),
});
export type RoundRobinRound = z.infer<typeof RoundRobinRoundSchema>;

export const RoundRobinPlayerInputSchema = z.object({
  playerId: z.string().min(1),
  seed: z.number().int().min(1).optional(),
  dropped: z.boolean().optional(),
});
export type RoundRobinPlayerInput = z.infer<typeof RoundRobinPlayerInputSchema>;

export const RoundRobinStandingRowSchema = z.object({
  rank: z.number().int().min(1),
  playerId: z.string().min(1),
  seed: z.number().int().min(1),
  dropped: z.boolean(),
  active: z.boolean(),
  matchesPlayed: z.number().int().min(0),
  wins: z.number().int().min(0),
  losses: z.number().int().min(0),
  matchPoints: z.number().int().min(0),
  pointsFor: z.number().int().min(0),
  pointsAgainst: z.number().int().min(0),
  pointDiff: z.number().int(),
  winRate: z.number().min(0).max(1),
  opponents: z.array(z.string().min(1)),
});
export type RoundRobinStandingRow = z.infer<typeof RoundRobinStandingRowSchema>;

export interface RoundRobinScheduleOptions {
  targetScore?: number;
  matchIdPrefix?: string;
}

/**
 * Generates a deterministic Single Round-Robin schedule via the Circle (Berger) method
 * for 3..16 players:
 * - Even N: N - 1 rounds, N / 2 matches per round, no Byes.
 * - Odd N: N rounds, (N - 1) / 2 matches per round + 1 rotating Bye (each player gets 1 Bye).
 * Guarantees every unordered pair of distinct players meets exactly once with zero self-matches.
 */
export function generateRoundRobinSchedule(
  playerIds: readonly string[],
  opts: RoundRobinScheduleOptions = {},
): RoundRobinRound[] {
  const n = playerIds.length;
  if (n < ROUND_ROBIN_MIN_PLAYERS || n > ROUND_ROBIN_MAX_PLAYERS) {
    throw new Error(
      `Round-Robin supports ${ROUND_ROBIN_MIN_PLAYERS}..${ROUND_ROBIN_MAX_PLAYERS} players, got ${n}`,
    );
  }

  const unique = new Set(playerIds);
  if (unique.size !== n) {
    throw new Error('Round-Robin playerIds must not contain duplicates');
  }
  for (const id of playerIds) {
    if (!id || id.trim().length === 0) {
      throw new Error('Round-Robin playerIds must be non-empty strings');
    }
  }

  const targetScore = opts.targetScore ?? 4;
  if (!Number.isInteger(targetScore) || targetScore < 1) {
    throw new Error(`Round-Robin targetScore must be an integer >= 1, got ${targetScore}`);
  }
  const matchIdPrefix = opts.matchIdPrefix ?? 'RR';

  const isOdd = n % 2 === 1;
  // Place null sentinel in the fixed anchor slot for odd N so every real player rotates into the Bye slot once.
  const fixedSlot: string | null = isOdd ? null : playerIds[0]!;
  const ring: Array<string | null> = isOdd ? [...playerIds] : playerIds.slice(1);
  const totalSlots = ring.length + 1;
  const totalRounds = totalSlots - 1;
  const half = totalSlots / 2;

  const rounds: RoundRobinRound[] = [];

  for (let r = 1; r <= totalRounds; r++) {
    const slots: Array<string | null> = [fixedSlot, ...ring];
    const pairings: RoundRobinPairing[] = [];
    let byePlayerId: string | null = null;
    let tableNumber = 1;

    for (let i = 0; i < half; i++) {
      const left = slots[i]!;
      const right = slots[totalSlots - 1 - i]!;

      if (left === null || right === null) {
        byePlayerId = left ?? right;
        continue;
      }

      // Alternate P1/P2 polarity for the fixed anchor pairing on even rounds (Berger balancing)
      const flipAnchor = i === 0 && r % 2 === 0;
      const p1Id = flipAnchor ? right : left;
      const p2Id = flipAnchor ? left : right;

      pairings.push({
        matchId: `${matchIdPrefix}-R${r}-T${tableNumber}`,
        round: r,
        tableNumber,
        p1Id,
        p2Id,
        targetScore,
      });
      tableNumber++;
    }

    rounds.push({
      round: r,
      roundLabel: `Round ${r}`,
      pairings,
      byePlayerId,
    });

    // Clockwise cyclic rotation of the N-1 (or N) non-fixed slots
    const last = ring.pop()!;
    ring.unshift(last);
  }

  return rounds;
}

/**
 * Computes Single Round-Robin standings ranked by:
 * 1. Match Wins (DESC)
 * 2. Head-to-Head (for 2-way ties on Match Wins when the two players met)
 * 3. Point Diff (PF - PA, DESC)
 * 4. Points For (DESC)
 * 5. Seed (ASC) -> playerId (ASC)
 *
 * Dropped players are marked `dropped: true` (`active: false`) without erasing
 * any completed match history for themselves or their opponents.
 */
export function computeRoundRobinStandings(
  players: readonly RoundRobinPlayerInput[],
  results: readonly RoundRobinMatchResult[],
): RoundRobinStandingRow[] {
  interface MutableStats {
    playerId: string;
    seed: number;
    dropped: boolean;
    wins: number;
    losses: number;
    pointsFor: number;
    pointsAgainst: number;
    opponents: string[];
  }

  const stats = new Map<string, MutableStats>();
  players.forEach((p, idx) => {
    stats.set(p.playerId, {
      playerId: p.playerId,
      seed: p.seed ?? idx + 1,
      dropped: p.dropped === true,
      wins: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      opponents: [],
    });
  });

  // Track head-to-head wins: h2hWins.get(a)?.get(b) = number of times a beat b
  const h2hWins = new Map<string, Map<string, number>>();
  const recordH2HWin = (winnerId: string, loserId: string): void => {
    let map = h2hWins.get(winnerId);
    if (!map) {
      map = new Map();
      h2hWins.set(winnerId, map);
    }
    map.set(loserId, (map.get(loserId) ?? 0) + 1);
  };

  for (const res of results) {
    if (res.p1Id === res.p2Id) {
      throw new Error(
        `Invalid RoundRobinMatchResult ${res.matchId}: self-match for player "${res.p1Id}"`,
      );
    }
    const p1 = stats.get(res.p1Id);
    const p2 = stats.get(res.p2Id);
    if (!p1 || !p2) continue;

    p1.opponents.push(p2.playerId);
    p2.opponents.push(p1.playerId);
    p1.pointsFor += res.p1Points;
    p1.pointsAgainst += res.p2Points;
    p2.pointsFor += res.p2Points;
    p2.pointsAgainst += res.p1Points;

    if (res.isForfeit && (res.forfeitSide === 'BOTH' || res.winnerId === null)) {
      p1.losses += 1;
      p2.losses += 1;
    } else if (res.winnerId === p1.playerId) {
      p1.wins += 1;
      p2.losses += 1;
      recordH2HWin(p1.playerId, p2.playerId);
    } else if (res.winnerId === p2.playerId) {
      p2.wins += 1;
      p1.losses += 1;
      recordH2HWin(p2.playerId, p1.playerId);
    } else {
      throw new Error(
        `Invalid RoundRobinMatchResult ${res.matchId}: winnerId "${res.winnerId}" matches neither "${p1.playerId}" nor "${p2.playerId}"`,
      );
    }
  }

  const rows: RoundRobinStandingRow[] = [...stats.values()].map((s) => {
    const matchesPlayed = s.wins + s.losses;
    return {
      rank: 0,
      playerId: s.playerId,
      seed: s.seed,
      dropped: s.dropped,
      active: !s.dropped,
      matchesPlayed,
      wins: s.wins,
      losses: s.losses,
      matchPoints: s.wins * 3,
      pointsFor: s.pointsFor,
      pointsAgainst: s.pointsAgainst,
      pointDiff: s.pointsFor - s.pointsAgainst,
      winRate: matchesPlayed > 0 ? s.wins / matchesPlayed : 0,
      opponents: s.opponents,
    };
  });

  const compareTiebreakers = (a: RoundRobinStandingRow, b: RoundRobinStandingRow): number => {
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    if (a.seed !== b.seed) return a.seed - b.seed;
    return a.playerId.localeCompare(b.playerId);
  };

  // Primary sort by Match Wins DESC, then fallback tiebreakers
  rows.sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    return compareTiebreakers(a, b);
  });

  // Resolve 2-way ties on Match Wins via direct Head-to-Head before Point Diff
  let idx = 0;
  while (idx < rows.length) {
    let end = idx + 1;
    while (end < rows.length && rows[end]!.wins === rows[idx]!.wins) {
      end++;
    }

    if (end - idx === 2) {
      const a = rows[idx]!;
      const b = rows[idx + 1]!;
      const aBeatB = h2hWins.get(a.playerId)?.get(b.playerId) ?? 0;
      const bBeatA = h2hWins.get(b.playerId)?.get(a.playerId) ?? 0;
      if (bBeatA > aBeatB) {
        rows[idx] = b;
        rows[idx + 1] = a;
      }
    }

    idx = end;
  }

  for (let i = 0; i < rows.length; i++) {
    rows[i]!.rank = i + 1;
  }

  return rows;
}
