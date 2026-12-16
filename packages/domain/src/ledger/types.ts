import { z } from 'zod';
import type { BeyComboInput, Deck3on3Input } from '../parts/types.js';

export const FinishTypeSchema = z.enum(['SPIN', 'OVER', 'BURST', 'XTREME']);
export type FinishType = z.infer<typeof FinishTypeSchema>;

export const FINISH_POINTS: Readonly<Record<FinishType, number>> = {
  SPIN: 1,
  OVER: 2,
  BURST: 2,
  XTREME: 3,
} as const;

export const MatchSideSchema = z.enum(['P1', 'P2']);
export type MatchSide = z.infer<typeof MatchSideSchema>;

export const DeckSlotIndexSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type DeckSlotIndex = z.infer<typeof DeckSlotIndexSchema>;

const BaseMatchEventSchema = z.object({
  eventId: z.string().min(1),
  seq: z.number().int().min(1),
  matchId: z.string().min(1),
  timestamp: z.string().min(1),
  actorId: z.string().min(1),
});

export const BoutRecordedEventSchema = BaseMatchEventSchema.extend({
  type: z.literal('BOUT_RECORDED'),
  winnerSide: MatchSideSchema,
  finishType: FinishTypeSchema,
  p1Slot: DeckSlotIndexSchema,
  p2Slot: DeckSlotIndexSchema,
  p1DeckSnapshotId: z.string().min(1),
  p2DeckSnapshotId: z.string().min(1),
});

export const PenaltyEventSchema = BaseMatchEventSchema.extend({
  type: z.literal('PENALTY'),
  penalizedSide: MatchSideSchema,
  pointsAwardedToOpponent: z.number().int().min(1).max(3).default(1),
  reason: z.string().min(1),
});

export const RelaunchEventSchema = BaseMatchEventSchema.extend({
  type: z.literal('RELAUNCH'),
  p1Slot: DeckSlotIndexSchema,
  p2Slot: DeckSlotIndexSchema,
  reason: z.string().min(1),
});

export const UndoLastEventSchema = BaseMatchEventSchema.extend({
  type: z.literal('UNDO_LAST'),
  targetEventId: z.string().min(1).optional(),
  reason: z.string().optional(),
});

export const MatchConfirmedEventSchema = BaseMatchEventSchema.extend({
  type: z.literal('MATCH_CONFIRMED'),
  confirmedByRole: z.enum(['JUDGE', 'HEAD_JUDGE', 'PLAYER']).default('JUDGE'),
});

export const JudgeOverrideEventSchema = BaseMatchEventSchema.extend({
  type: z.literal('JUDGE_OVERRIDE'),
  p1Score: z.number().int().min(0),
  p2Score: z.number().int().min(0),
  winnerSide: MatchSideSchema.nullable(),
  reason: z.string().min(1),
});

export const MatchEventSchema = z.discriminatedUnion('type', [
  BoutRecordedEventSchema,
  PenaltyEventSchema,
  RelaunchEventSchema,
  UndoLastEventSchema,
  MatchConfirmedEventSchema,
  JudgeOverrideEventSchema,
]);
export type MatchEvent = z.infer<typeof MatchEventSchema>;

export interface MatchLedgerConfig {
  matchId: string;
  p1Id: string;
  p2Id: string;
  p1DeckSnapshotId: string;
  p2DeckSnapshotId: string;
  targetScore?: number; // Default 4 (official Beyblade X 3on3)
  initialAdvantage?: {
    side: MatchSide;
    points: number;
  };
}

export interface ActiveBoutRecord {
  eventId: string;
  seq: number;
  boutNumber: number;
  winnerSide: MatchSide;
  finishType: FinishType;
  pointsAwarded: number;
  p1Slot: DeckSlotIndex;
  p2Slot: DeckSlotIndex;
  p1DeckSnapshotId: string;
  p2DeckSnapshotId: string;
  timestamp: string;
}

export interface MatchAuditEntry {
  eventId: string;
  seq: number;
  type: MatchEvent['type'];
  actorId: string;
  timestamp: string;
  summary: string;
  reverted: boolean;
}

export type ReducedMatchStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'AWAITING_CONFIRMATION'
  | 'COMPLETED';

export interface ReducedMatchState {
  matchId: string;
  p1Id: string;
  p2Id: string;
  p1DeckSnapshotId: string;
  p2DeckSnapshotId: string;
  targetScore: number;
  p1Score: number;
  p2Score: number;
  status: ReducedMatchStatus;
  confirmed: boolean;
  overridden: boolean;
  winnerSide: MatchSide | null;
  winnerId: string | null;
  loserId: string | null;
  relaunchCount: number;
  penaltyCount: number;
  undoCount: number;
  activeBouts: ActiveBoutRecord[];
  auditLog: MatchAuditEntry[];
  lastEventSeq: number;
  stateHash: string;
}

export const DeckLifecycleStatusSchema = z.enum([
  'DRAFT',
  'PHASE_1_LOCKED',
  'PHASE_2_UNLOCK_WINDOW',
  'PHASE_2_LOCKED',
]);
export type DeckLifecycleStatus = z.infer<typeof DeckLifecycleStatusSchema>;

export const DeckVisibilityPolicySchema = z.enum([
  'CLOSED_SWISS_OPEN_TOPCUT',
  'OPEN_ALL_PHASES',
  'CLOSED_ALL_PHASES',
]);
export type DeckVisibilityPolicy = z.infer<typeof DeckVisibilityPolicySchema>;

export type DeckPhase = 'PHASE_1_SWISS' | 'PHASE_2_TOPCUT';

export interface DeckSnapshot {
  snapshotId: string;
  registrationId: string;
  playerId: string;
  phase: DeckPhase;
  version: number;
  clonedFromSnapshotId: string | null;
  contentHash: string;
  lockedAt: string;
  slots: readonly [BeyComboInput, BeyComboInput, BeyComboInput];
  canonicalSignatures: readonly [string, string, string];
}

export interface PlayerDeckRegistration {
  registrationId: string;
  tournamentId: string;
  playerId: string;
  status: DeckLifecycleStatus;
  visibilityPolicy: DeckVisibilityPolicy;
  draftSlots: Deck3on3Input['slots'] | null;
  phase1Snapshot: DeckSnapshot | null;
  phase2DraftSlots: Deck3on3Input['slots'] | null;
  phase2Snapshot: DeckSnapshot | null;
  phase2UnlockOpenedAt: string | null;
  phase2UnlockDeadlineAt: string | null;
  autoDroppedForMissingDeck: boolean;
}
