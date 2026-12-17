import { z } from 'zod';
import type { RoundRobinStandingRow } from './round-robin.js';
import type { TimedRankedStandingRow } from './timed-ranked.js';
import type { BracketState, ForfeitSide, SwissStandingRow } from './types.js';

export const FinalRankingStageTagSchema = z.enum([
  'TOPCUT',
  'SWISS',
  'TIMED_RANKED',
  'ROUND_ROBIN',
]);
export type FinalRankingStageTag = z.infer<typeof FinalRankingStageTagSchema>;

export const FinalRankingPlacementCodeSchema = z.enum([
  'CHAMPION',
  'RUNNER_UP',
  'THIRD',
  'FOURTH',
  'TOP_CUT_BAND',
  'RANKED',
]);
export type FinalRankingPlacementCode = z.infer<typeof FinalRankingPlacementCodeSchema>;

export interface UnifiedFinalRankingRow {
  finalRank: number;
  rankLabel: string;
  playerId: string;
  stageTag: FinalRankingStageTag;
  placementCode: FinalRankingPlacementCode;
  stageLabelZh: string;
  eliminatedRoundLabel: string | null;
  topCutSeed: number | null;
  prelimRank: number | null;
  prelimRecordLabel: string | null;
  prelimScore: number | null;
}

export interface ComputeUnifiedFinalRankingsInput {
  bracket: BracketState | null;
  swissStandings?: readonly SwissStandingRow[];
  timedRankedStandings?: readonly TimedRankedStandingRow[];
  roundRobinStandings?: readonly RoundRobinStandingRow[];
  prelimStage?: 'SWISS' | 'TIMED_RANKED' | 'ROUND_ROBIN';
}

function stageLabelFor(tag: FinalRankingStageTag): string {
  switch (tag) {
    case 'TOPCUT':
      return '淘汰賽';
    case 'SWISS':
      return '瑞士輪';
    case 'TIMED_RANKED':
      return '排位賽';
    case 'ROUND_ROBIN':
      return '循環賽';
  }
}

function bandLabelForPlacement(minRank: number, maxRank: number): string {
  if (minRank === 1 && maxRank === 1) return '冠軍';
  if (minRank === 2 && maxRank === 2) return '亞軍';
  if (minRank === 3 && maxRank === 3) return '季軍';
  if (minRank === 4 && maxRank === 4) return '殿軍';
  if (maxRank <= 4) return '四強止步';
  if (maxRank <= 6) return '六強止步';
  if (maxRank <= 8) return '八強止步';
  if (maxRank <= 12) return '十二強止步';
  if (maxRank <= 16) return '十六強止步';
  if (maxRank <= 32) return '三十二強止步';
  return `Top ${maxRank} 止步`;
}

function placementCodeForBand(minRank: number, maxRank: number): FinalRankingPlacementCode {
  if (minRank === 1 && maxRank === 1) return 'CHAMPION';
  if (minRank === 2 && maxRank === 2) return 'RUNNER_UP';
  if (minRank === 3 && maxRank === 3) return 'THIRD';
  if (minRank === 4 && maxRank === 4) return 'FOURTH';
  return 'TOP_CUT_BAND';
}

/**
 * Produces a unified full-field final ranking combining:
 * - Top Cut placements (1st / 2nd / 3rd / 4th / 5-8th / 9-16th) tagged `淘汰賽` (`TOPCUT`)
 * - Remaining non-qualifying players from the frozen Swiss / Timed Ranked / Round Robin table
 *   tagged `瑞士輪` / `排位賽` / `循環賽`.
 */
export function computeUnifiedFinalRankings(
  input: ComputeUnifiedFinalRankingsInput,
): UnifiedFinalRankingRow[] {
  const { bracket, swissStandings, timedRankedStandings, roundRobinStandings } = input;
  const prelimStage: 'SWISS' | 'TIMED_RANKED' | 'ROUND_ROBIN' =
    input.prelimStage ??
    (timedRankedStandings && timedRankedStandings.length > 0
      ? 'TIMED_RANKED'
      : roundRobinStandings && roundRobinStandings.length > 0
        ? 'ROUND_ROBIN'
        : 'SWISS');

  const prelimLookup = new Map<
    string,
    { rank: number; recordLabel: string; score: number }
  >();

  if (swissStandings) {
    for (const row of swissStandings) {
      prelimLookup.set(row.playerId, {
        rank: row.rank,
        recordLabel: `${row.wins}-${row.losses}`,
        score: row.swissCompositeScore,
      });
    }
  }
  if (timedRankedStandings) {
    for (const row of timedRankedStandings) {
      prelimLookup.set(row.playerId, {
        rank: row.rank,
        recordLabel: `${row.wins}-${row.losses}`,
        score: row.rating,
      });
    }
  }
  if (roundRobinStandings) {
    for (const row of roundRobinStandings) {
      prelimLookup.set(row.playerId, {
        rank: row.rank,
        recordLabel: `${row.wins}-${row.losses}`,
        score: row.matchPoints,
      });
    }
  }

  const rows: UnifiedFinalRankingRow[] = [];
  const placedIds = new Set<string>();

  if (bracket && bracket.seededPlayerIds.length > 0) {
    const seedIndexMap = new Map<string, number>();
    bracket.seededPlayerIds.forEach((pid, idx) => {
      seedIndexMap.set(pid, idx + 1);
    });

    // Classify every bracket entrant into ordered placement tiers
    interface BracketPlacementEntry {
      playerId: string;
      tierKey: string;
      tierPriority: number; // lower = better placement
      seed: number;
      explicitLabel?: string;
      explicitPlacementCode?: FinalRankingPlacementCode;
    }

    const eliminatedByPlayer = new Map<string, { round: number; matchId: string }>();
    const highestRoundSeen = new Map<string, number>();

    for (const matchId of bracket.matchOrder) {
      const m = bracket.matches[matchId]!;
      if (m.p1Id) {
        highestRoundSeen.set(m.p1Id, Math.max(highestRoundSeen.get(m.p1Id) ?? 0, m.round));
      }
      if (m.p2Id) {
        highestRoundSeen.set(m.p2Id, Math.max(highestRoundSeen.get(m.p2Id) ?? 0, m.round));
      }
      // Terminal elimination occurs when a player loses a match with no loserNextMatchId
      if (
        m.status === 'COMPLETED' &&
        m.loserId &&
        m.loserNextMatchId === null &&
        m.matchId !== 'GF' &&
        m.matchId !== 'GF1' &&
        m.matchId !== 'GF_RESET' &&
        m.matchId !== 'THIRD_PLACE'
      ) {
        eliminatedByPlayer.set(m.loserId, { round: m.round, matchId: m.matchId });
      }
    }

    const entries: BracketPlacementEntry[] = [];

    for (const pid of bracket.seededPlayerIds) {
      const seed = seedIndexMap.get(pid) ?? 999;
      if (bracket.championId === pid) {
        entries.push({
          playerId: pid,
          tierKey: 'RANK_1',
          tierPriority: 1,
          seed,
          explicitLabel: '冠軍',
          explicitPlacementCode: 'CHAMPION',
        });
      } else if (bracket.runnerUpId === pid) {
        entries.push({
          playerId: pid,
          tierKey: 'RANK_2',
          tierPriority: 2,
          seed,
          explicitLabel: '亞軍',
          explicitPlacementCode: 'RUNNER_UP',
        });
      } else if (bracket.thirdPlaceId === pid) {
        entries.push({
          playerId: pid,
          tierKey: 'RANK_3',
          tierPriority: 3,
          seed,
          explicitLabel: '季軍',
          explicitPlacementCode: 'THIRD',
        });
      } else if (bracket.fourthPlaceId === pid) {
        entries.push({
          playerId: pid,
          tierKey: 'RANK_4',
          tierPriority: 4,
          seed,
          explicitLabel: '殿軍',
          explicitPlacementCode: 'FOURTH',
        });
      } else {
        const elim = eliminatedByPlayer.get(pid);
        if (elim) {
          // Higher elimination round = better final placement
          entries.push({
            playerId: pid,
            tierKey: `ELIM_R${elim.round}`,
            tierPriority: 100 - elim.round,
            seed,
          });
        } else {
          // Still active in an in-progress bracket
          const furthest = highestRoundSeen.get(pid) ?? 0;
          entries.push({
            playerId: pid,
            tierKey: `ACTIVE_R${furthest}`,
            tierPriority: 20 - furthest * 0.1,
            seed,
            explicitLabel: '淘汰賽進行中',
            explicitPlacementCode: 'TOP_CUT_BAND',
          });
        }
      }
    }

    entries.sort((a, b) => {
      if (a.tierPriority !== b.tierPriority) return a.tierPriority - b.tierPriority;
      return a.seed - b.seed;
    });

    // Compute tied rank bands (e.g. '1', '2', '3', '4', '5-8', '9-16')
    let idx = 0;
    while (idx < entries.length) {
      const tierKey = entries[idx]!.tierKey;
      let end = idx + 1;
      while (end < entries.length && entries[end]!.tierKey === tierKey) {
        end++;
      }

      const startRank = idx + 1;
      const endRank = end;
      const rankLabel = startRank === endRank ? String(startRank) : `${startRank}-${endRank}`;
      const defaultRoundLabel = bandLabelForPlacement(startRank, endRank);
      const defaultPlacementCode = placementCodeForBand(startRank, endRank);

      for (let k = idx; k < end; k++) {
        const ent = entries[k]!;
        const prelim = prelimLookup.get(ent.playerId);
        placedIds.add(ent.playerId);
        rows.push({
          finalRank: k + 1,
          rankLabel,
          playerId: ent.playerId,
          stageTag: 'TOPCUT',
          placementCode: ent.explicitPlacementCode ?? defaultPlacementCode,
          stageLabelZh: stageLabelFor('TOPCUT'),
          eliminatedRoundLabel: ent.explicitLabel ?? defaultRoundLabel,
          topCutSeed: ent.seed,
          prelimRank: prelim?.rank ?? null,
          prelimRecordLabel: prelim?.recordLabel ?? null,
          prelimScore: prelim?.score ?? null,
        });
      }

      idx = end;
    }
  }

  // Append remaining non-Top-Cut players in exact frozen prelim order
  if (swissStandings && swissStandings.length > 0 && prelimStage !== 'TIMED_RANKED') {
    for (const row of swissStandings) {
      if (placedIds.has(row.playerId)) continue;
      placedIds.add(row.playerId);
      const finalRank = rows.length + 1;
      rows.push({
        finalRank,
        rankLabel: String(finalRank),
        playerId: row.playerId,
        stageTag: prelimStage,
        placementCode: 'RANKED',
        stageLabelZh: stageLabelFor(prelimStage),
        eliminatedRoundLabel: prelimStage === 'ROUND_ROBIN' ? '循環賽完結' : '瑞士輪止步',
        topCutSeed: null,
        prelimRank: row.rank,
        prelimRecordLabel: `${row.wins}-${row.losses}`,
        prelimScore: row.swissCompositeScore,
      });
    }
  } else if (timedRankedStandings && timedRankedStandings.length > 0) {
    for (const row of timedRankedStandings) {
      if (placedIds.has(row.playerId)) continue;
      placedIds.add(row.playerId);
      const finalRank = rows.length + 1;
      rows.push({
        finalRank,
        rankLabel: String(finalRank),
        playerId: row.playerId,
        stageTag: 'TIMED_RANKED',
        placementCode: 'RANKED',
        stageLabelZh: stageLabelFor('TIMED_RANKED'),
        eliminatedRoundLabel: row.qualified ? '排位賽止步' : '未滿有效場次',
        topCutSeed: null,
        prelimRank: row.rank,
        prelimRecordLabel: `${row.wins}-${row.losses}`,
        prelimScore: row.rating,
      });
    }
  } else if (roundRobinStandings && roundRobinStandings.length > 0) {
    for (const row of roundRobinStandings) {
      if (placedIds.has(row.playerId)) continue;
      placedIds.add(row.playerId);
      const finalRank = rows.length + 1;
      rows.push({
        finalRank,
        rankLabel: String(finalRank),
        playerId: row.playerId,
        stageTag: 'ROUND_ROBIN',
        placementCode: 'RANKED',
        stageLabelZh: stageLabelFor('ROUND_ROBIN'),
        eliminatedRoundLabel: '循環賽完結',
        topCutSeed: null,
        prelimRank: row.rank,
        prelimRecordLabel: `${row.wins}-${row.losses}`,
        prelimScore: row.matchPoints,
      });
    }
  }

  return rows;
}

export interface MatchHistoryInputRecord {
  matchId: string;
  stage: 'SWISS' | 'TIMED_RANKED' | 'TOPCUT' | 'ROUND_ROBIN';
  round: number;
  roundLabel?: string;
  tableNumber?: number | null;
  p1Id: string;
  p2Id: string | null;
  winnerId: string | null;
  p1Points?: number | null;
  p2Points?: number | null;
  isBye?: boolean;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
  playedAt?: string | null;
  seq?: number;
  p1RatingDelta?: number | null;
  p2RatingDelta?: number | null;
}

export interface PlayerMatchHistoryCard {
  matchId: string;
  stage: 'SWISS' | 'TIMED_RANKED' | 'TOPCUT' | 'ROUND_ROBIN';
  stageLabelZh: string;
  round: number;
  roundLabel: string;
  tableNumber: number | null;
  playerId: string;
  opponentId: string | null;
  isBye: boolean;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
  outcome: 'WIN' | 'LOSS' | 'BYE' | 'PENDING';
  playerPoints: number | null;
  opponentPoints: number | null;
  scoreLabel: string;
  ratingDelta: number | null;
  playedAt: string | null;
}

const STAGE_ORDER: Record<MatchHistoryInputRecord['stage'], number> = {
  SWISS: 1,
  TIMED_RANKED: 1,
  ROUND_ROBIN: 1,
  TOPCUT: 2,
};

/**
 * Extracts `我的對戰紀錄` newest-first cards for a single player across prelim and Top Cut matches.
 */
export function extractPlayerMatchHistory(params: {
  playerId: string;
  matches: readonly MatchHistoryInputRecord[];
}): PlayerMatchHistoryCard[] {
  const { playerId, matches } = params;

  const relevant = matches
    .map((m, idx) => ({ m, idx }))
    .filter(({ m }) => m.p1Id === playerId || m.p2Id === playerId);

  // Sort newest-first: Top Cut above Prelim -> playedAt DESC -> round DESC -> seq DESC -> idx DESC
  relevant.sort((a, b) => {
    const stageDiff = STAGE_ORDER[b.m.stage] - STAGE_ORDER[a.m.stage];
    if (stageDiff !== 0) return stageDiff;
    if (a.m.playedAt && b.m.playedAt && a.m.playedAt !== b.m.playedAt) {
      return b.m.playedAt.localeCompare(a.m.playedAt);
    }
    if (b.m.round !== a.m.round) return b.m.round - a.m.round;
    if (a.m.seq !== undefined && b.m.seq !== undefined && b.m.seq !== a.m.seq) {
      return b.m.seq - a.m.seq;
    }
    return b.idx - a.idx;
  });

  return relevant.map(({ m }) => {
    const isP1 = m.p1Id === playerId;
    const isBye = Boolean(m.isBye || m.p2Id === null);
    const opponentId = isBye ? null : isP1 ? m.p2Id : m.p1Id;
    const playerPoints = isBye ? null : isP1 ? (m.p1Points ?? null) : (m.p2Points ?? null);
    const opponentPoints = isBye ? null : isP1 ? (m.p2Points ?? null) : (m.p1Points ?? null);
    const ratingDelta = isBye
      ? null
      : isP1
        ? (m.p1RatingDelta ?? null)
        : (m.p2RatingDelta ?? null);

    let outcome: PlayerMatchHistoryCard['outcome'];
    if (isBye) {
      outcome = 'BYE';
    } else if (m.isForfeit && (m.forfeitSide === 'BOTH' || !m.winnerId)) {
      outcome = 'LOSS';
    } else if (!m.winnerId) {
      outcome = 'PENDING';
    } else if (m.winnerId === playerId) {
      outcome = 'WIN';
    } else {
      outcome = 'LOSS';
    }

    let scoreLabel: string;
    if (isBye) {
      scoreLabel = '輪空勝 (BYE)';
    } else if (m.isForfeit && (m.forfeitSide === 'BOTH' || !m.winnerId)) {
      scoreLabel = '0 : 0 (W.O.)';
    } else if (playerPoints !== null && opponentPoints !== null) {
      scoreLabel = `${playerPoints} : ${opponentPoints}`;
    } else if (outcome === 'PENDING') {
      scoreLabel = '待開賽';
    } else {
      scoreLabel = outcome === 'WIN' ? '勝' : '負';
    }

    const defaultRoundLabel =
      m.stage === 'TOPCUT'
        ? `淘汰賽 R${m.round}`
        : m.stage === 'TIMED_RANKED'
          ? `排位賽 #${m.round}`
          : m.stage === 'ROUND_ROBIN'
            ? `循環賽 第 ${m.round} 輪`
            : `瑞士輪 第 ${m.round} 輪`;

    return {
      matchId: m.matchId,
      stage: m.stage,
      stageLabelZh: stageLabelFor(m.stage),
      round: m.round,
      roundLabel: m.roundLabel ?? defaultRoundLabel,
      tableNumber: m.tableNumber ?? null,
      playerId,
      opponentId,
      isBye,
      ...(m.isForfeit
        ? {
            isForfeit: true,
            forfeitSide: m.forfeitSide,
            forfeitReason: m.forfeitReason ?? null,
          }
        : {}),
      outcome,
      playerPoints,
      opponentPoints,
      scoreLabel,
      ratingDelta,
      playedAt: m.playedAt ?? null,
    };
  });
}

// ---------------------------------------------------------------------------
// Regional Community Leaderboard Points Helper (v4 Pro Ops)
// ---------------------------------------------------------------------------

export const CommunityEventTierSchema = z.enum(['GP', 'G1', 'G2', 'G3', 'S1']);
export type CommunityEventTier = z.infer<typeof CommunityEventTierSchema>;

/**
 * Regional community leaderboard points table by event tier & final placement:
 * - GP / G1 / G2 award points through Top 8 (5th–8th tied equal)
 * - G3 / S1 award points through Top 4
 */
export const COMMUNITY_TIER_POINTS: Readonly<
  Record<CommunityEventTier, Readonly<Record<number, number>>>
> = {
  GP: { 1: 100, 2: 75, 3: 55, 4: 40, 5: 20, 6: 20, 7: 20, 8: 20 },
  G1: { 1: 60, 2: 45, 3: 32, 4: 24, 5: 12, 6: 12, 7: 12, 8: 12 },
  G2: { 1: 35, 2: 25, 3: 18, 4: 12, 5: 6, 6: 6, 7: 6, 8: 6 },
  G3: { 1: 20, 2: 14, 3: 9, 4: 5 },
  S1: { 1: 10, 2: 7, 3: 4, 4: 2 },
};

/**
 * Returns regional community leaderboard points for a given event tier and 1-based final placement.
 * Returns 0 for placements outside the scoring band (9+ for GP/G1/G2, 5+ for G3/S1) or invalid placements.
 */
export function computeCommunityLeaderboardPoints(
  tier: CommunityEventTier,
  placement: number,
): number {
  if (!Number.isInteger(placement) || placement < 1) {
    return 0;
  }
  const tierTable = COMMUNITY_TIER_POINTS[tier];
  if (!tierTable) {
    return 0;
  }
  return tierTable[placement] ?? 0;
}

// ---------------------------------------------------------------------------
// Rating-Pool Partitioning & Verification Weighting (v5 Community & Referees)
// ---------------------------------------------------------------------------

export const LeaderboardVerificationLevelSchema = z.enum([
  'SELF_REPORTED',
  'HOST_VERIFIED',
  'WITNESS_CERTIFIED',
]);
export type LeaderboardVerificationLevel = z.infer<typeof LeaderboardVerificationLevelSchema>;

export interface ComputeVerifiedCommunityPointsInput {
  tier: CommunityEventTier;
  placement: number;
  verificationLevel: LeaderboardVerificationLevel;
  fieldSize: number;
}

export interface VerifiedCommunityPointsResult {
  basePoints: number;
  multiplier: number;
  awardedPoints: number;
  verificationLevel: LeaderboardVerificationLevel;
  fieldSize: number;
  reason: string;
}

/**
 * Applies verification weighting and field-size gating on top of `computeCommunityLeaderboardPoints`:
 * - `GP` / `G1`: full `1.0x` requires `WITNESS_CERTIFIED` AND `fieldSize >= 8`; `HOST_VERIFIED`
 *   with `fieldSize >= 8` gets `0.75x`; `SELF_REPORTED` or `< 8` players is capped at `0.5x`.
 * - `G2` / `G3` / `S1`: `WITNESS_CERTIFIED` or `HOST_VERIFIED` gets `1.0x`; `SELF_REPORTED` gets `0.75x`.
 */
export function computeVerifiedCommunityPoints(
  input: ComputeVerifiedCommunityPointsInput,
): VerifiedCommunityPointsResult {
  const { tier, placement, verificationLevel, fieldSize } = input;
  const normalizedFieldSize = Number.isFinite(fieldSize) ? Math.max(0, Math.floor(fieldSize)) : 0;
  const basePoints = computeCommunityLeaderboardPoints(tier, placement);

  let multiplier: number;
  let reason: string;

  if (tier === 'GP' || tier === 'G1') {
    if (normalizedFieldSize < 8) {
      multiplier = 0.5;
      reason = `${tier} events with fewer than 8 players (${normalizedFieldSize}) are capped at 0.5x points.`;
    } else if (verificationLevel === 'WITNESS_CERTIFIED') {
      multiplier = 1.0;
      reason = `Full 1.0x ${tier} points certified by an independent Witness Referee (${normalizedFieldSize} players).`;
    } else if (verificationLevel === 'HOST_VERIFIED') {
      multiplier = 0.75;
      reason = `Unwitnessed ${tier} event (HOST_VERIFIED) weighted at 0.75x; full 1.0x requires WITNESS_CERTIFIED.`;
    } else {
      multiplier = 0.5;
      reason = `Self-reported ${tier} event capped at 0.5x points.`;
    }
  } else {
    if (verificationLevel === 'WITNESS_CERTIFIED' || verificationLevel === 'HOST_VERIFIED') {
      multiplier = 1.0;
      reason = `Full 1.0x ${tier} points (${verificationLevel}).`;
    } else {
      multiplier = 0.75;
      reason = `Self-reported ${tier} event weighted at 0.75x points.`;
    }
  }

  const awardedPoints = basePoints > 0 ? Math.round(basePoints * multiplier) : 0;
  if (basePoints === 0) {
    reason = `Placement ${placement} is outside the scoring band for ${tier}.`;
  }

  return {
    basePoints,
    multiplier,
    awardedPoints,
    verificationLevel,
    fieldSize: normalizedFieldSize,
    reason,
  };
}

export const WITNESSED_CHALLENGE_BASE_CAP_POINTS = 20;
export const WITNESSED_CHALLENGE_MAX_PAIR_MATCHES_14D = 2;

export interface WitnessedChallengeCapInput {
  seasonalTournamentPoints: number;
  seasonalWitnessedChallengePoints: number;
  proposedChallengePoints: number;
  pairMatchesLast14Days: number;
}

export type WitnessedChallengeCapReason =
  | 'OK'
  | 'REPEAT_PAIR_14D_CAP'
  | 'SEASONAL_CHALLENGE_CAP_REACHED'
  | 'SEASONAL_CHALLENGE_CAP_PARTIAL'
  | 'ZERO_PROPOSED_POINTS';

export interface WitnessedChallengeCapResult {
  allowed: boolean;
  awardedPoints: number;
  capped: boolean;
  reason: WitnessedChallengeCapReason;
  maxSeasonalChallengeCap: number;
  remainingCapAfterAward: number;
  effectiveChallengeSharePct: number;
}

/**
 * Evaluates anti-collusion caps for witnessed 1v1/private challenges:
 * - Repeat-pair limit: rejects (`0` points, `'REPEAT_PAIR_14D_CAP'`) once `pairMatchesLast14Days >= 2`.
 * - Seasonal challenge ceiling: witnessed challenge points cannot exceed 20% of total seasonal points
 *   (i.e. `floor(seasonalTournamentPoints / 4)` when `seasonalTournamentPoints > 0`), or the base cap
 *   of `20` points when a player has `0` tournament points yet.
 */
export function evaluateWitnessedChallengeCap(
  input: WitnessedChallengeCapInput,
): WitnessedChallengeCapResult {
  const tournamentPoints = Number.isFinite(input.seasonalTournamentPoints)
    ? Math.max(0, input.seasonalTournamentPoints)
    : 0;
  const currentChallengePoints = Number.isFinite(input.seasonalWitnessedChallengePoints)
    ? Math.max(0, input.seasonalWitnessedChallengePoints)
    : 0;
  const proposedPoints = Number.isFinite(input.proposedChallengePoints)
    ? Math.max(0, Math.floor(input.proposedChallengePoints))
    : 0;
  const pairMatches = Number.isFinite(input.pairMatchesLast14Days)
    ? Math.max(0, Math.floor(input.pairMatchesLast14Days))
    : 0;

  // C / (T + C) <= 0.20  <=>  C <= T / 4 for T > 0; base cap 20 pts when T === 0
  const maxSeasonalChallengeCap =
    tournamentPoints > 0
      ? Math.floor(tournamentPoints * 0.25)
      : WITNESSED_CHALLENGE_BASE_CAP_POINTS;

  const computeSharePct = (challengeTotal: number): number => {
    const seasonalTotal = tournamentPoints + challengeTotal;
    if (seasonalTotal <= 0) return 0;
    return Math.round((challengeTotal / seasonalTotal) * 1000) / 10;
  };

  if (pairMatches >= WITNESSED_CHALLENGE_MAX_PAIR_MATCHES_14D) {
    return {
      allowed: false,
      awardedPoints: 0,
      capped: true,
      reason: 'REPEAT_PAIR_14D_CAP',
      maxSeasonalChallengeCap,
      remainingCapAfterAward: Math.max(0, maxSeasonalChallengeCap - currentChallengePoints),
      effectiveChallengeSharePct: computeSharePct(currentChallengePoints),
    };
  }

  const remainingBefore = Math.max(0, maxSeasonalChallengeCap - currentChallengePoints);

  if (proposedPoints <= 0) {
    return {
      allowed: true,
      awardedPoints: 0,
      capped: false,
      reason: 'ZERO_PROPOSED_POINTS',
      maxSeasonalChallengeCap,
      remainingCapAfterAward: remainingBefore,
      effectiveChallengeSharePct: computeSharePct(currentChallengePoints),
    };
  }

  if (remainingBefore <= 0) {
    return {
      allowed: false,
      awardedPoints: 0,
      capped: true,
      reason: 'SEASONAL_CHALLENGE_CAP_REACHED',
      maxSeasonalChallengeCap,
      remainingCapAfterAward: 0,
      effectiveChallengeSharePct: computeSharePct(currentChallengePoints),
    };
  }

  if (proposedPoints > remainingBefore) {
    const newChallengeTotal = currentChallengePoints + remainingBefore;
    return {
      allowed: true,
      awardedPoints: remainingBefore,
      capped: true,
      reason: 'SEASONAL_CHALLENGE_CAP_PARTIAL',
      maxSeasonalChallengeCap,
      remainingCapAfterAward: 0,
      effectiveChallengeSharePct: computeSharePct(newChallengeTotal),
    };
  }

  const newChallengeTotal = currentChallengePoints + proposedPoints;
  return {
    allowed: true,
    awardedPoints: proposedPoints,
    capped: false,
    reason: 'OK',
    maxSeasonalChallengeCap,
    remainingCapAfterAward: remainingBefore - proposedPoints,
    effectiveChallengeSharePct: computeSharePct(newChallengeTotal),
  };
}
