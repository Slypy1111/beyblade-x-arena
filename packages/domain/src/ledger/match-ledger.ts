import { hashCanonical } from '../utils/hash.js';
import {
  FINISH_POINTS,
  MatchEventSchema,
  type ActiveBoutRecord,
  type FinishType,
  type MatchAuditEntry,
  type MatchEvent,
  type MatchLedgerConfig,
  type MatchSide,
  type ReducedMatchState,
  type ReducedMatchStatus,
} from './types.js';

export function getFinishPoints(finishType: FinishType): number {
  return FINISH_POINTS[finishType];
}

export function appendMatchEvent(
  events: readonly MatchEvent[],
  nextEvent: MatchEvent,
): MatchEvent[] {
  const parsed = MatchEventSchema.parse(nextEvent);
  if (events.some((e) => e.eventId === parsed.eventId)) {
    throw new Error(`Duplicate eventId "${parsed.eventId}" in match "${parsed.matchId}"`);
  }
  const maxSeq = events.reduce((acc, e) => Math.max(acc, e.seq), 0);
  if (parsed.seq <= maxSeq) {
    throw new Error(
      `Event seq (${parsed.seq}) must be strictly greater than current max seq (${maxSeq})`,
    );
  }
  return [...events, parsed];
}

interface ScoringMutation {
  eventId: string;
  auditIndex: number;
  kind: 'BOUT_RECORDED' | 'PENALTY';
  p1Delta: number;
  p2Delta: number;
  bout?: Omit<ActiveBoutRecord, 'boutNumber'>;
  reverted: boolean;
}

/**
 * Pure deterministic event-sourced match reducer.
 * Replays an append-only stream of match events (sorted by seq) to derive exact score,
 * winner, active telemetry bouts, full audit trail, and deterministic stateHash.
 */
export function reduceMatchEvents(
  config: MatchLedgerConfig,
  rawEvents: readonly MatchEvent[],
): ReducedMatchState {
  const targetScore = config.targetScore ?? 4;
  if (targetScore < 1) {
    throw new Error(`targetScore must be >= 1, got ${targetScore}`);
  }

  // Validate and deterministically order events by monotonic seq
  const seenIds = new Set<string>();
  const events: MatchEvent[] = [];
  for (const raw of rawEvents) {
    const ev = MatchEventSchema.parse(raw);
    if (ev.matchId !== config.matchId) {
      throw new Error(
        `Event "${ev.eventId}" belongs to match "${ev.matchId}", expected "${config.matchId}"`,
      );
    }
    if (seenIds.has(ev.eventId)) {
      throw new Error(`Duplicate eventId "${ev.eventId}" in match "${config.matchId}"`);
    }
    seenIds.add(ev.eventId);
    events.push(ev);
  }
  events.sort((a, b) => {
    if (a.seq !== b.seq) return a.seq - b.seq;
    return a.eventId.localeCompare(b.eventId);
  });

  const initialP1 = config.initialAdvantage?.side === 'P1' ? config.initialAdvantage.points : 0;
  const initialP2 = config.initialAdvantage?.side === 'P2' ? config.initialAdvantage.points : 0;

  let p1Score = initialP1;
  let p2Score = initialP2;
  let confirmed = false;
  let overridden = false;
  let overrideWinnerSide: MatchSide | null = null;
  let relaunchCount = 0;
  let penaltyCount = 0;
  let undoCount = 0;
  let lastEventSeq = 0;

  const scoringHistory: ScoringMutation[] = [];
  const auditLog: MatchAuditEntry[] = [];

  for (const ev of events) {
    lastEventSeq = Math.max(lastEventSeq, ev.seq);

    switch (ev.type) {
      case 'BOUT_RECORDED': {
        if (
          ev.p1DeckSnapshotId !== config.p1DeckSnapshotId ||
          ev.p2DeckSnapshotId !== config.p2DeckSnapshotId
        ) {
          throw new Error(
            `Bout "${ev.eventId}" snapshot binding mismatch: expected (${config.p1DeckSnapshotId}, ${config.p2DeckSnapshotId}), got (${ev.p1DeckSnapshotId}, ${ev.p2DeckSnapshotId})`,
          );
        }
        const pts = FINISH_POINTS[ev.finishType];
        const p1Delta = ev.winnerSide === 'P1' ? pts : 0;
        const p2Delta = ev.winnerSide === 'P2' ? pts : 0;
        p1Score += p1Delta;
        p2Score += p2Delta;

        const auditIndex = auditLog.length;
        auditLog.push({
          eventId: ev.eventId,
          seq: ev.seq,
          type: ev.type,
          actorId: ev.actorId,
          timestamp: ev.timestamp,
          summary: `${ev.winnerSide} won by ${ev.finishType} (+${pts}) [Slot #${ev.p1Slot} vs #${ev.p2Slot}]`,
          reverted: false,
        });

        scoringHistory.push({
          eventId: ev.eventId,
          auditIndex,
          kind: 'BOUT_RECORDED',
          p1Delta,
          p2Delta,
          reverted: false,
          bout: {
            eventId: ev.eventId,
            seq: ev.seq,
            winnerSide: ev.winnerSide,
            finishType: ev.finishType,
            pointsAwarded: pts,
            p1Slot: ev.p1Slot,
            p2Slot: ev.p2Slot,
            p1DeckSnapshotId: ev.p1DeckSnapshotId,
            p2DeckSnapshotId: ev.p2DeckSnapshotId,
            timestamp: ev.timestamp,
          },
        });
        break;
      }

      case 'PENALTY': {
        const pts = ev.pointsAwardedToOpponent;
        const p1Delta = ev.penalizedSide === 'P2' ? pts : 0;
        const p2Delta = ev.penalizedSide === 'P1' ? pts : 0;
        p1Score += p1Delta;
        p2Score += p2Delta;
        penaltyCount += 1;

        const auditIndex = auditLog.length;
        auditLog.push({
          eventId: ev.eventId,
          seq: ev.seq,
          type: ev.type,
          actorId: ev.actorId,
          timestamp: ev.timestamp,
          summary: `Penalty on ${ev.penalizedSide} (+${pts} to opponent): ${ev.reason}`,
          reverted: false,
        });

        scoringHistory.push({
          eventId: ev.eventId,
          auditIndex,
          kind: 'PENALTY',
          p1Delta,
          p2Delta,
          reverted: false,
        });
        break;
      }

      case 'RELAUNCH': {
        relaunchCount += 1;
        auditLog.push({
          eventId: ev.eventId,
          seq: ev.seq,
          type: ev.type,
          actorId: ev.actorId,
          timestamp: ev.timestamp,
          summary: `Relaunch [Slot #${ev.p1Slot} vs #${ev.p2Slot}]: ${ev.reason}`,
          reverted: false,
        });
        break;
      }

      case 'UNDO_LAST': {
        let target: ScoringMutation | undefined;
        if (ev.targetEventId) {
          target = scoringHistory.find((m) => m.eventId === ev.targetEventId && !m.reverted);
        } else {
          for (let i = scoringHistory.length - 1; i >= 0; i--) {
            if (!scoringHistory[i]!.reverted) {
              target = scoringHistory[i]!;
              break;
            }
          }
        }

        if (target) {
          target.reverted = true;
          p1Score -= target.p1Delta;
          p2Score -= target.p2Delta;
          if (target.kind === 'PENALTY') {
            penaltyCount = Math.max(0, penaltyCount - 1);
          }
          auditLog[target.auditIndex]!.reverted = true;
          undoCount += 1;
        }

        auditLog.push({
          eventId: ev.eventId,
          seq: ev.seq,
          type: ev.type,
          actorId: ev.actorId,
          timestamp: ev.timestamp,
          summary: target
            ? `Undid ${target.kind} (${target.eventId})${ev.reason ? `: ${ev.reason}` : ''}`
            : `Undo requested with no active scoring event${ev.reason ? `: ${ev.reason}` : ''}`,
          reverted: false,
        });
        break;
      }

      case 'JUDGE_OVERRIDE': {
        overridden = true;
        p1Score = ev.p1Score;
        p2Score = ev.p2Score;
        overrideWinnerSide = ev.winnerSide;
        auditLog.push({
          eventId: ev.eventId,
          seq: ev.seq,
          type: ev.type,
          actorId: ev.actorId,
          timestamp: ev.timestamp,
          summary: `Judge override -> P1:${ev.p1Score} P2:${ev.p2Score} (winner: ${ev.winnerSide ?? 'NONE'}): ${ev.reason}`,
          reverted: false,
        });
        break;
      }

      case 'MATCH_CONFIRMED': {
        confirmed = true;
        auditLog.push({
          eventId: ev.eventId,
          seq: ev.seq,
          type: ev.type,
          actorId: ev.actorId,
          timestamp: ev.timestamp,
          summary: `Match confirmed by ${ev.confirmedByRole} (${ev.actorId})`,
          reverted: false,
        });
        break;
      }
    }
  }

  let winnerSide: MatchSide | null = null;
  if (overridden && overrideWinnerSide !== null) {
    winnerSide = overrideWinnerSide;
  } else if (p1Score >= targetScore && p1Score > p2Score) {
    winnerSide = 'P1';
  } else if (p2Score >= targetScore && p2Score > p1Score) {
    winnerSide = 'P2';
  }

  let status: ReducedMatchStatus;
  if (confirmed && (winnerSide !== null || overridden)) {
    status = 'COMPLETED';
  } else if (winnerSide !== null) {
    status = 'AWAITING_CONFIRMATION';
  } else if (events.length > 0) {
    status = 'IN_PROGRESS';
  } else {
    status = 'PENDING';
  }

  const winnerId =
    winnerSide === 'P1' ? config.p1Id : winnerSide === 'P2' ? config.p2Id : null;
  const loserId =
    winnerSide === 'P1' ? config.p2Id : winnerSide === 'P2' ? config.p1Id : null;

  const activeBouts: ActiveBoutRecord[] = [];
  let boutNum = 1;
  for (const m of scoringHistory) {
    if (!m.reverted && m.bout) {
      activeBouts.push({
        ...m.bout,
        boutNumber: boutNum++,
      });
    }
  }

  const stateHash = hashCanonical({
    matchId: config.matchId,
    p1Id: config.p1Id,
    p2Id: config.p2Id,
    p1DeckSnapshotId: config.p1DeckSnapshotId,
    p2DeckSnapshotId: config.p2DeckSnapshotId,
    p1Score,
    p2Score,
    status,
    confirmed,
    overridden,
    winnerSide,
    relaunchCount,
    penaltyCount,
    undoCount,
    activeBouts,
  });

  return {
    matchId: config.matchId,
    p1Id: config.p1Id,
    p2Id: config.p2Id,
    p1DeckSnapshotId: config.p1DeckSnapshotId,
    p2DeckSnapshotId: config.p2DeckSnapshotId,
    targetScore,
    p1Score,
    p2Score,
    status,
    confirmed,
    overridden,
    winnerSide,
    winnerId,
    loserId,
    relaunchCount,
    penaltyCount,
    undoCount,
    activeBouts,
    auditLog,
    lastEventSeq,
    stateHash,
  };
}
