export type CommandStatus = 'PENDING' | 'SYNCED' | 'CONFLICT' | 'REJECTED';

export type ActorRole =
  | 'HEAD_JUDGE'
  | 'TABLE_JUDGE'
  | 'ORGANIZER'
  | 'PLAYER'
  | 'SYSTEM';

export type SurfaceKind =
  | 'WEB'
  | 'APK_CAPACITOR'
  | 'IOS_CAPACITOR'
  | 'WECHAT_MP';

export type BoutFinishType = 'SPIN' | 'OVER' | 'BURST' | 'XTREME';

export type MatchSide = 'P1' | 'P2';

export type DeckSlotIndex = 0 | 1 | 2;

export const FINISH_POINTS: Readonly<Record<BoutFinishType, 1 | 2 | 3>> = {
  SPIN: 1,
  OVER: 2,
  BURST: 2,
  XTREME: 3
};

export type MatchCommandPayload =
  | {
      type: 'RECORD_BOUT';
      boutIndex: number;
      winnerSide: MatchSide;
      finishType: BoutFinishType;
      p1Slot: DeckSlotIndex;
      p2Slot: DeckSlotIndex;
      p1DeckSnapshotId?: string;
      p2DeckSnapshotId?: string;
    }
  | {
      type: 'PENALTY';
      targetSide: MatchSide;
      pointsAwardedToOpponent: 1;
      reason: string;
    }
  | {
      type: 'RELAUNCH';
      reason: string;
    }
  | {
      type: 'UNDO_LAST';
      targetCommandId: string;
    }
  | {
      type: 'CONFIRM_MATCH';
      winnerSide: MatchSide;
      finalScoreP1: number;
      finalScoreP2: number;
    }
  | {
      type: 'JUDGE_OVERRIDE';
      resolvesConflictId?: string;
      overrideScoreP1: number;
      overrideScoreP2: number;
      winnerSide?: MatchSide;
      reason: string;
    };

export interface ConflictRecord {
  conflictId: string;
  commandId: string;
  tournamentId: string;
  matchId: string;
  expectedVersion: number;
  actualVersion: number;
  conflictingActorId: string;
  conflictingActorRole: ActorRole;
  payload: MatchCommandPayload;
  serverTs: number;
  status: 'OPEN' | 'RESOLVED_ACCEPTED' | 'RESOLVED_DISCARDED';
  resolvedBy?: string;
  resolvedAt?: number;
}

export interface OutboxCommand {
  commandId: string;
  tournamentId: string;
  matchId: string;
  expectedVersion: number;
  actorId: string;
  actorRole: ActorRole;
  payload: MatchCommandPayload;
  clientTs: number;
  status: CommandStatus;
  attemptCount: number;
  serverEventSeq?: number;
  conflictInfo?: ConflictRecord;
  rejectionReason?: string;
}

export interface MatchEvent {
  eventSeq: number;
  commandId: string;
  tournamentId: string;
  matchId: string;
  matchVersion: number;
  actorId: string;
  actorRole: ActorRole;
  payload: MatchCommandPayload;
  clientTs: number;
  serverTs: number;
}

export interface MatchProjection {
  matchId: string;
  version: number;
  scoreP1: number;
  scoreP2: number;
  boutsRecorded: number;
  confirmed: boolean;
  winnerSide: MatchSide | null;
  appliedCommandIds: string[];
  hasPendingLocalCommands: boolean;
  hasUnresolvedConflict: boolean;
}

export interface CommandSubmitAck {
  outcome: 'SYNCED' | 'CONFLICT' | 'REJECTED';
  deduplicated: boolean;
  event?: MatchEvent;
  actualVersion: number;
  conflict?: ConflictRecord;
  rejectionReason?: string;
}

export interface EventCatchupResponse {
  tournamentId: string;
  afterSeq: number;
  latestSeq: number;
  events: MatchEvent[];
  hasMore: boolean;
}
