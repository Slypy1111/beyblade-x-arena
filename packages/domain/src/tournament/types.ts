import { z } from 'zod';

export const BracketFormatSchema = z.enum([
  'SPLIT_START_DE',
  'AFL_FINAL_EIGHT',
  'SINGLE_ELIM',
  'DOUBLE_ELIM',
]);
export type BracketFormat = z.infer<typeof BracketFormatSchema>;

export const GrandFinalsPolicySchema = z.enum([
  'BRACKET_RESET',
  'SINGLE_SET_ADVANTAGE',
]);
export type GrandFinalsPolicy = z.infer<typeof GrandFinalsPolicySchema>;

export const AdvantageTypeSchema = z.enum(['POINT_PLUS_ONE', 'ORDER_PRIORITY']);
export type AdvantageType = z.infer<typeof AdvantageTypeSchema>;

export const TopCutConfigSchema = z.object({
  format: BracketFormatSchema,
  upperCount: z.number().int().min(0),
  lowerCount: z.number().int().min(0),
  grandFinalsPolicy: GrandFinalsPolicySchema.default('BRACKET_RESET'),
  advantageType: AdvantageTypeSchema.default('POINT_PLUS_ONE'),
  includeThirdPlace: z.boolean().optional(),
});
export type TopCutConfig = z.infer<typeof TopCutConfigSchema>;

export const BracketLaneSchema = z.enum(['UPPER', 'LOWER', 'FINALS']);
export type BracketLane = z.infer<typeof BracketLaneSchema>;

export const ShieldStateSchema = z.enum(['ACTIVE', 'CONSUMED', 'NONE']);
export type ShieldState = z.infer<typeof ShieldStateSchema>;

export const BracketMatchStatusSchema = z.enum([
  'PENDING',
  'READY',
  'IN_PROGRESS',
  'COMPLETED',
  'SKIPPED',
]);
export type BracketMatchStatus = z.infer<typeof BracketMatchStatusSchema>;

export const ForfeitSideSchema = z.enum(['P1', 'P2', 'BOTH']);
export type ForfeitSide = z.infer<typeof ForfeitSideSchema>;

export const OpsAuditEntryTypeSchema = z.enum([
  'MATCH_FORFEIT',
  'SCORE_EDITED',
  'SWISS_ROUND_ROLLED_BACK',
  'TOPCUT_ROLLED_BACK',
  'BRACKET_SLOTS_SWAPPED',
]);
export type OpsAuditEntryType = z.infer<typeof OpsAuditEntryTypeSchema>;

export const OpsAuditEntrySchema = z.object({
  auditId: z.string().min(1),
  type: OpsAuditEntryTypeSchema,
  actorBladerId: z.string().min(1),
  actorHandle: z.string().min(1),
  summary: z.string().min(1),
  matchId: z.string().min(1).nullable().optional(),
  affectedMatchIds: z.array(z.string().min(1)).optional(),
  reason: z.string().nullable().optional(),
  createdAt: z.string().min(1),
});
export type OpsAuditEntry = z.infer<typeof OpsAuditEntrySchema>;

export type SeedSource =
  | { type: 'SEED'; seed: number }
  | { type: 'WINNER_OF'; matchId: string }
  | { type: 'LOSER_OF'; matchId: string };

export interface BracketMatchNode {
  matchId: string;
  round: number;
  roundLabel: string;
  lane: BracketLane;
  isConditionalReset: boolean;
  p1Source: SeedSource;
  p2Source: SeedSource;
  p1Id: string | null;
  p2Id: string | null;
  p1Bye?: boolean;
  p2Bye?: boolean;
  p1ShieldState: ShieldState;
  p2ShieldState: ShieldState;
  winnerNextMatchId: string | null;
  winnerNextSlot: 'p1' | 'p2' | null;
  loserNextMatchId: string | null;
  loserNextSlot: 'p1' | 'p2' | null;
  dropLabel: string | null;
  status: BracketMatchStatus;
  winnerId: string | null;
  loserId: string | null;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
  grandFinalsAdvantage?: {
    playerId: string | null;
    type: AdvantageType;
  };
}

export interface BracketState {
  format: BracketFormat;
  upperCount: number;
  lowerCount: number;
  totalEntrants: number;
  bracketSize?: number;
  r1Byes?: number;
  grandFinalsPolicy: GrandFinalsPolicy;
  advantageType: AdvantageType;
  includeThirdPlace?: boolean;
  expectedBaseMatches: number;
  expectedMaxMatches: number;
  seededPlayerIds: readonly string[];
  matches: Record<string, BracketMatchNode>;
  matchOrder: readonly string[];
  championId: string | null;
  runnerUpId: string | null;
  thirdPlaceId?: string | null;
  fourthPlaceId?: string | null;
  resetTriggered: boolean;
  completed: boolean;
}

export interface SwissPlayerInput {
  playerId: string;
  initialSeed: number;
  dropped?: boolean;
  droppedAfterRound?: number | null;
}

export interface SwissMatchResult {
  matchId: string;
  round: number;
  p1Id: string;
  p2Id: string | null; // null represents a Bye
  winnerId: string | null;
  p1Points: number;
  p2Points: number;
  isBye: boolean;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
}

export interface SwissStandingsOptions {
  maxPointDiffPerMatch?: number;
  omwFloor?: number;
}

export interface SwissStandingRow {
  rank: number;
  playerId: string;
  initialSeed: number;
  active: boolean;
  dropped: boolean;
  wins: number;
  losses: number;
  byes: number;
  matchPoints: number;
  swissCompositeScore: number;
  omwPct: number;
  buchholzCut1: number;
  buchholzFull: number;
  pointsFor: number;
  pointsAgainst: number;
  rawPointDiff: number;
  netPointDiff: number;
  oomwPct: number;
  opponents: readonly string[];
}

export interface SwissPairing {
  matchId: string;
  round: number;
  tableNumber: number;
  p1Id: string;
  p2Id: string | null;
  isBye: boolean;
  scoreDiff: number;
}

export interface SwissRoundPairingResult {
  round: number;
  pairings: SwissPairing[];
  byePlayerId: string | null;
  rematchFallbackUsed: boolean;
  droppedPlayerIds: string[];
}

export const StadiumStatusSchema = z.enum([
  'IDLE',
  'CALLED',
  'IN_PROGRESS',
  'DISPUTED',
]);
export type StadiumStatus = z.infer<typeof StadiumStatusSchema>;

export interface StadiumUnit {
  stadiumId: string;
  name: string;
  status: StadiumStatus;
  currentMatchId: string | null;
  activePlayerIds: readonly string[];
  judgeId: string | null;
  assignedAt: string | null;
  disputeReason: string | null;
}

export interface DispatchableMatch {
  matchId: string;
  p1Id: string;
  p2Id: string;
  priority: number; // higher dispatches first (e.g. FINALS > UPPER > LOWER > SWISS)
  readySinceIso?: string;
}

export interface StadiumDispatchResult {
  stadiums: StadiumUnit[];
  assignments: Array<{
    stadiumId: string;
    matchId: string;
    p1Id: string;
    p2Id: string;
  }>;
  unassignedMatchIds: string[];
}
