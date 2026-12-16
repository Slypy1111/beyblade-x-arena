import {
  FINISH_POINTS,
  type ActorRole,
  type CommandSubmitAck,
  type ConflictRecord,
  type EventCatchupResponse,
  type MatchCommandPayload,
  type MatchEvent,
  type MatchProjection,
  type MatchSide,
  type OutboxCommand,
  type SurfaceKind
} from './types.js';
import { MemoryStorageAdapter, type OutboxStorageAdapter } from './storage.js';
import { delayMs, highResNowMs } from './runtime.js';

export const WECHAT_BACKGROUND_CUTOFF_MS = 5000;
export const WECHAT_MAX_CONCURRENT_SOCKETS = 5;

export type TransportErrorCode =
  | 'NETWORK_OFFLINE'
  | 'WECHAT_BACKGROUND_INTERRUPTED'
  | 'WECHAT_SOCKET_LIMIT_EXCEEDED'
  | 'ACK_LOST_AFTER_COMMIT';

export class SyncTransportError extends Error {
  readonly code: TransportErrorCode;
  readonly retryable: boolean;

  constructor(message: string, code: TransportErrorCode, retryable = true) {
    super(message);
    this.name = 'SyncTransportError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function computeReconnectBackoffMs(
  attempt: number,
  baseMs = 50,
  maxMs = 5000,
  jitterRatio = 0
): number {
  const clampedAttempt = Math.max(0, attempt);
  const exponential = Math.min(maxMs, baseMs * Math.pow(2, clampedAttempt));
  const jitter = exponential * Math.max(0, Math.min(1, jitterRatio));
  return Math.round(exponential + jitter);
}

interface ScorableEntry {
  commandId: string;
  payload: MatchCommandPayload;
}

export function projectMatchState(
  matchId: string,
  committedEvents: readonly MatchEvent[],
  pendingLocalCommands: readonly OutboxCommand[] = []
): MatchProjection {
  const applied: ScorableEntry[] = [];
  const appliedIds = new Set<string>();
  let version = 0;

  for (const ev of committedEvents) {
    if (ev.matchId !== matchId) continue;
    if (appliedIds.has(ev.commandId)) continue;
    appliedIds.add(ev.commandId);
    applied.push({ commandId: ev.commandId, payload: ev.payload });
    version = Math.max(version, ev.matchVersion);
  }

  let hasPendingLocalCommands = false;
  let hasUnresolvedConflict = false;

  for (const cmd of pendingLocalCommands) {
    if (cmd.matchId !== matchId) continue;
    if (cmd.status === 'CONFLICT') {
      hasUnresolvedConflict = true;
      continue;
    }
    if (cmd.status !== 'PENDING') continue;
    if (appliedIds.has(cmd.commandId)) continue;
    hasPendingLocalCommands = true;
    appliedIds.add(cmd.commandId);
    applied.push({ commandId: cmd.commandId, payload: cmd.payload });
    version += 1;
  }

  const undoneIds = new Set<string>();
  for (const entry of applied) {
    if (entry.payload.type === 'UNDO_LAST') {
      undoneIds.add(entry.payload.targetCommandId);
    }
  }

  let scoreP1 = 0;
  let scoreP2 = 0;
  let boutsRecorded = 0;
  let confirmed = false;
  let winnerSide: MatchSide | null = null;

  for (const entry of applied) {
    if (undoneIds.has(entry.commandId)) continue;
    const p = entry.payload;
    switch (p.type) {
      case 'RECORD_BOUT': {
        const pts = FINISH_POINTS[p.finishType];
        if (p.winnerSide === 'P1') {
          scoreP1 += pts;
        } else {
          scoreP2 += pts;
        }
        boutsRecorded += 1;
        break;
      }
      case 'PENALTY': {
        if (p.targetSide === 'P1') {
          scoreP2 += p.pointsAwardedToOpponent;
        } else {
          scoreP1 += p.pointsAwardedToOpponent;
        }
        break;
      }
      case 'RELAUNCH':
      case 'UNDO_LAST':
        break;
      case 'CONFIRM_MATCH': {
        confirmed = true;
        winnerSide = p.winnerSide;
        scoreP1 = p.finalScoreP1;
        scoreP2 = p.finalScoreP2;
        break;
      }
      case 'JUDGE_OVERRIDE': {
        scoreP1 = p.overrideScoreP1;
        scoreP2 = p.overrideScoreP2;
        if (p.winnerSide !== undefined) {
          winnerSide = p.winnerSide;
        }
        break;
      }
    }
  }

  return {
    matchId,
    version,
    scoreP1,
    scoreP2,
    boutsRecorded,
    confirmed,
    winnerSide,
    appliedCommandIds: Array.from(appliedIds),
    hasPendingLocalCommands,
    hasUnresolvedConflict
  };
}

export interface FanoutDeliveryRecord {
  subscriberId: string;
  surface: SurfaceKind;
  eventSeq: number;
  commandId: string;
  dispatchedAtMs: number;
  receivedAtMs: number;
  latencyMs: number;
}

export interface ServerSubscriber {
  id: string;
  surface: SurfaceKind;
  tournamentId: string;
  simulatedDeliveryDelayMs?: number;
  onEvent: (event: MatchEvent, delivery: FanoutDeliveryRecord) => void;
  onConflict?: (conflict: ConflictRecord) => void;
}

export interface SubmitCommandRequest {
  commandId: string;
  tournamentId: string;
  matchId: string;
  expectedVersion: number;
  actorId: string;
  actorRole: ActorRole;
  payload: MatchCommandPayload;
  clientTs: number;
}

function canMutateMatch(role: ActorRole, payload: MatchCommandPayload): boolean {
  if (payload.type === 'JUDGE_OVERRIDE') {
    return role === 'HEAD_JUDGE' || role === 'ORGANIZER';
  }
  return (
    role === 'HEAD_JUDGE' ||
    role === 'TABLE_JUDGE' ||
    role === 'ORGANIZER' ||
    role === 'SYSTEM'
  );
}

export class IdempotentServerProcessor {
  private nextEventSeq = 0;
  private conflictCounter = 0;
  private readonly eventLog: MatchEvent[] = [];
  private readonly commandResults = new Map<string, CommandSubmitAck>();
  private readonly matchVersions = new Map<string, number>();
  private readonly conflicts: ConflictRecord[] = [];
  private readonly subscribers = new Map<string, ServerSubscriber>();
  private readonly fanoutLog: FanoutDeliveryRecord[] = [];
  private readonly clockFn: () => number;

  constructor(clockFn: () => number = () => Date.now()) {
    this.clockFn = clockFn;
  }

  private matchKey(tournamentId: string, matchId: string): string {
    return `${tournamentId}::${matchId}`;
  }

  subscribe(sub: ServerSubscriber): () => void {
    this.subscribers.set(sub.id, sub);
    return () => {
      this.subscribers.delete(sub.id);
    };
  }

  getLatestSeq(tournamentId?: string): number {
    if (!tournamentId) return this.nextEventSeq;
    let maxSeq = 0;
    for (const ev of this.eventLog) {
      if (ev.tournamentId === tournamentId && ev.eventSeq > maxSeq) {
        maxSeq = ev.eventSeq;
      }
    }
    return maxSeq;
  }

  getMatchVersion(tournamentId: string, matchId: string): number {
    return this.matchVersions.get(this.matchKey(tournamentId, matchId)) ?? 0;
  }

  getMatchEvents(tournamentId: string, matchId: string): MatchEvent[] {
    return this.eventLog.filter(
      (ev) => ev.tournamentId === tournamentId && ev.matchId === matchId
    );
  }

  getMatchProjection(tournamentId: string, matchId: string): MatchProjection {
    return projectMatchState(matchId, this.getMatchEvents(tournamentId, matchId));
  }

  getOpenConflicts(tournamentId?: string): ConflictRecord[] {
    return this.conflicts.filter(
      (c) => c.status === 'OPEN' && (!tournamentId || c.tournamentId === tournamentId)
    );
  }

  getAllConflicts(tournamentId?: string): ConflictRecord[] {
    return this.conflicts.filter(
      (c) => !tournamentId || c.tournamentId === tournamentId
    );
  }

  getFanoutDeliveries(): readonly FanoutDeliveryRecord[] {
    return this.fanoutLog;
  }

  submitCommand(req: SubmitCommandRequest): CommandSubmitAck {
    const existing = this.commandResults.get(req.commandId);
    if (existing) {
      return {
        ...existing,
        deduplicated: true
      };
    }

    const key = this.matchKey(req.tournamentId, req.matchId);
    const actualVersion = this.matchVersions.get(key) ?? 0;

    if (!canMutateMatch(req.actorRole, req.payload)) {
      const ack: CommandSubmitAck = {
        outcome: 'REJECTED',
        deduplicated: false,
        actualVersion,
        rejectionReason: `Role ${req.actorRole} is not permitted to submit ${req.payload.type}`
      };
      this.commandResults.set(req.commandId, ack);
      return ack;
    }

    if (req.expectedVersion !== actualVersion) {
      this.conflictCounter += 1;
      const conflict: ConflictRecord = {
        conflictId: `conflict-${this.conflictCounter}`,
        commandId: req.commandId,
        tournamentId: req.tournamentId,
        matchId: req.matchId,
        expectedVersion: req.expectedVersion,
        actualVersion,
        conflictingActorId: req.actorId,
        conflictingActorRole: req.actorRole,
        payload: req.payload,
        serverTs: this.clockFn(),
        status: 'OPEN'
      };
      this.conflicts.push(conflict);
      const ack: CommandSubmitAck = {
        outcome: 'CONFLICT',
        deduplicated: false,
        actualVersion,
        conflict
      };
      this.commandResults.set(req.commandId, ack);
      for (const sub of this.subscribers.values()) {
        if (sub.tournamentId === req.tournamentId && sub.onConflict) {
          sub.onConflict(conflict);
        }
      }
      return ack;
    }

    const newVersion = actualVersion + 1;
    this.nextEventSeq += 1;
    const serverTs = this.clockFn();
    const event: MatchEvent = {
      eventSeq: this.nextEventSeq,
      commandId: req.commandId,
      tournamentId: req.tournamentId,
      matchId: req.matchId,
      matchVersion: newVersion,
      actorId: req.actorId,
      actorRole: req.actorRole,
      payload: req.payload,
      clientTs: req.clientTs,
      serverTs
    };

    this.matchVersions.set(key, newVersion);
    this.eventLog.push(event);

    if (req.payload.type === 'JUDGE_OVERRIDE' && req.payload.resolvesConflictId) {
      const targetConflictId = req.payload.resolvesConflictId;
      const target = this.conflicts.find(
        (c) => c.conflictId === targetConflictId
      );
      if (target && target.status === 'OPEN') {
        target.status = 'RESOLVED_ACCEPTED';
        target.resolvedBy = req.actorId;
        target.resolvedAt = serverTs;
      }
    }

    const ack: CommandSubmitAck = {
      outcome: 'SYNCED',
      deduplicated: false,
      event,
      actualVersion: newVersion
    };
    this.commandResults.set(req.commandId, ack);
    this.fanOutEvent(event);
    return ack;
  }

  resolveConflictDiscard(conflictId: string, headJudgeId: string): ConflictRecord {
    const target = this.conflicts.find((c) => c.conflictId === conflictId);
    if (!target) {
      throw new Error(`Conflict ${conflictId} not found`);
    }
    target.status = 'RESOLVED_DISCARDED';
    target.resolvedBy = headJudgeId;
    target.resolvedAt = this.clockFn();
    return target;
  }

  getEventsAfter(
    tournamentId: string,
    afterSeq: number,
    limit = 500
  ): EventCatchupResponse {
    const matching = this.eventLog.filter(
      (ev) => ev.tournamentId === tournamentId && ev.eventSeq > afterSeq
    );
    const sliced = matching.slice(0, limit);
    return {
      tournamentId,
      afterSeq,
      latestSeq: this.getLatestSeq(tournamentId),
      events: sliced,
      hasMore: matching.length > sliced.length
    };
  }

  private fanOutEvent(event: MatchEvent): void {
    const dispatchedAtMs = highResNowMs();
    for (const sub of this.subscribers.values()) {
      if (sub.tournamentId !== event.tournamentId) continue;
      const delay = sub.simulatedDeliveryDelayMs ?? 0;
      const deliver = (): void => {
        const receivedAtMs = highResNowMs();
        const record: FanoutDeliveryRecord = {
          subscriberId: sub.id,
          surface: sub.surface,
          eventSeq: event.eventSeq,
          commandId: event.commandId,
          dispatchedAtMs,
          receivedAtMs,
          latencyMs: Number((receivedAtMs - dispatchedAtMs).toFixed(3))
        };
        this.fanoutLog.push(record);
        sub.onEvent(event, record);
      };
      if (delay > 0) {
        void delayMs(delay).then(deliver);
      } else {
        deliver();
      }
    }
  }
}

export interface StreamHandle {
  readonly socketId: string;
  close(): void;
}

export interface SyncTransport {
  submitCommand(req: SubmitCommandRequest): Promise<CommandSubmitAck>;
  fetchEventsAfter(
    tournamentId: string,
    afterSeq: number,
    limit?: number
  ): Promise<EventCatchupResponse>;
  connectStream(
    tournamentId: string,
    onEvent: (event: MatchEvent) => void,
    onDisconnect: (err: SyncTransportError) => void
  ): StreamHandle;
  isAvailable(): boolean;
}

export interface WeChatTransportOptions {
  surface?: SurfaceKind;
  baseLatencyMs?: number;
  initialClockMs?: number;
}

/**
 * Simulates real WeChat Mini Program networking constraints:
 * - Hard 5-second background socket/request cutoff (`fail interrupted`)
 * - Max 5 concurrent `wx.connectSocket` connections
 * - Airplane mode offline toggling and post-commit ACK drop injection for duplicate-retry drills
 */
export class WeChatBackgroundCutoffTransport implements SyncTransport {
  readonly surface: SurfaceKind;
  private readonly server: IdempotentServerProcessor;
  private readonly baseLatencyMs: number;
  private offline = false;
  private inBackground = false;
  private backgroundEnteredAtMs: number | null = null;
  private clockMs: number;
  private socketSeq = 0;
  private readonly dropAckOnceCommandIds = new Set<string>();
  private readonly activeStreams = new Map<
    string,
    {
      unsubscribe: () => void;
      onDisconnect: (err: SyncTransportError) => void;
    }
  >();

  public interruptedFailureCount = 0;
  public offlineFailureCount = 0;
  public droppedAckCount = 0;

  constructor(
    server: IdempotentServerProcessor,
    options: WeChatTransportOptions = {}
  ) {
    this.server = server;
    this.surface = options.surface ?? 'WECHAT_MP';
    this.baseLatencyMs = options.baseLatencyMs ?? 0;
    this.clockMs = options.initialClockMs ?? 1_700_000_000_000;
  }

  now(): number {
    return this.clockMs;
  }

  getActiveSocketCount(): number {
    return this.activeStreams.size;
  }

  setOffline(offline: boolean): void {
    this.offline = offline;
    if (offline) {
      this.abortAllStreams(
        new SyncTransportError(
          'connectSocket:fail network offline',
          'NETWORK_OFFLINE',
          true
        )
      );
    }
  }

  enterBackground(): void {
    if (!this.inBackground) {
      this.inBackground = true;
      this.backgroundEnteredAtMs = this.clockMs;
    }
  }

  advanceClock(deltaMs: number): void {
    this.clockMs += Math.max(0, deltaMs);
    if (this.isBackgroundCutoffActive() && this.activeStreams.size > 0) {
      this.interruptedFailureCount += this.activeStreams.size;
      this.abortAllStreams(
        new SyncTransportError(
          'connectSocket:fail interrupted (WeChat 5s background cutoff)',
          'WECHAT_BACKGROUND_INTERRUPTED',
          true
        )
      );
    }
  }

  enterForeground(): void {
    this.inBackground = false;
    this.backgroundEnteredAtMs = null;
  }

  isBackgroundCutoffActive(): boolean {
    if (!this.inBackground || this.backgroundEnteredAtMs === null) {
      return false;
    }
    return this.clockMs - this.backgroundEnteredAtMs >= WECHAT_BACKGROUND_CUTOFF_MS;
  }

  isAvailable(): boolean {
    return !this.offline && !this.isBackgroundCutoffActive();
  }

  /**
   * Fault injection: lets the server commit `commandId`, then drops the response ACK once,
   * forcing the outbox to retry the exact same `commandId` on the next flush.
   */
  injectDropAckOnce(commandId: string): void {
    this.dropAckOnceCommandIds.add(commandId);
  }

  private assertNetworkAvailable(apiName: string): void {
    if (this.offline) {
      this.offlineFailureCount += 1;
      throw new SyncTransportError(
        `${apiName}:fail net::ERR_INTERNET_DISCONNECTED`,
        'NETWORK_OFFLINE',
        true
      );
    }
    if (this.isBackgroundCutoffActive()) {
      this.interruptedFailureCount += 1;
      throw new SyncTransportError(
        `${apiName}:fail interrupted`,
        'WECHAT_BACKGROUND_INTERRUPTED',
        true
      );
    }
  }

  private async maybeDelay(): Promise<void> {
    if (this.baseLatencyMs > 0) {
      await delayMs(this.baseLatencyMs);
    }
  }

  private abortAllStreams(err: SyncTransportError): void {
    const entries = Array.from(this.activeStreams.entries());
    this.activeStreams.clear();
    for (const [, entry] of entries) {
      entry.unsubscribe();
      entry.onDisconnect(err);
    }
  }

  async submitCommand(req: SubmitCommandRequest): Promise<CommandSubmitAck> {
    this.assertNetworkAvailable('request');
    await this.maybeDelay();
    this.assertNetworkAvailable('request');

    const ack = this.server.submitCommand(req);
    if (this.dropAckOnceCommandIds.has(req.commandId)) {
      this.dropAckOnceCommandIds.delete(req.commandId);
      this.droppedAckCount += 1;
      this.interruptedFailureCount += 1;
      throw new SyncTransportError(
        'request:fail interrupted (ACK lost after server commit)',
        'ACK_LOST_AFTER_COMMIT',
        true
      );
    }
    return ack;
  }

  async fetchEventsAfter(
    tournamentId: string,
    afterSeq: number,
    limit = 500
  ): Promise<EventCatchupResponse> {
    this.assertNetworkAvailable('request');
    await this.maybeDelay();
    this.assertNetworkAvailable('request');
    return this.server.getEventsAfter(tournamentId, afterSeq, limit);
  }

  connectStream(
    tournamentId: string,
    onEvent: (event: MatchEvent) => void,
    onDisconnect: (err: SyncTransportError) => void
  ): StreamHandle {
    this.assertNetworkAvailable('connectSocket');
    if (
      this.surface === 'WECHAT_MP' &&
      this.activeStreams.size >= WECHAT_MAX_CONCURRENT_SOCKETS
    ) {
      throw new SyncTransportError(
        `connectSocket:fail exceed max socket count (${WECHAT_MAX_CONCURRENT_SOCKETS})`,
        'WECHAT_SOCKET_LIMIT_EXCEEDED',
        false
      );
    }

    this.socketSeq += 1;
    const socketId = `${this.surface.toLowerCase()}-ws-${this.socketSeq}`;
    const unsubscribe = this.server.subscribe({
      id: socketId,
      surface: this.surface,
      tournamentId,
      onEvent: (event) => {
        if (!this.isAvailable()) return;
        onEvent(event);
      }
    });

    this.activeStreams.set(socketId, { unsubscribe, onDisconnect });
    return {
      socketId,
      close: () => {
        const entry = this.activeStreams.get(socketId);
        if (entry) {
          entry.unsubscribe();
          this.activeStreams.delete(socketId);
        }
      }
    };
  }
}

export interface EnqueueCommandInput {
  commandId?: string;
  matchId: string;
  expectedVersion?: number;
  payload: MatchCommandPayload;
  clientTs?: number;
}

export interface FlushReport {
  attempted: number;
  synced: number;
  deduplicated: number;
  conflicts: number;
  rejected: number;
  remainingPending: number;
  interrupted: boolean;
  lastErrorCode?: TransportErrorCode;
  nextBackoffMs?: number;
}

export interface OutboxTelemetry {
  optimisticWriteLatenciesMs: number[];
  flushAttempts: number;
  interruptedRetries: number;
  deduplicatedAcks: number;
  conflictCount: number;
  catchupCalls: number;
  lastEventSeq: number;
}

export interface LocalFirstOutboxOptions {
  tournamentId: string;
  actorId: string;
  actorRole: ActorRole;
  transport: SyncTransport;
  storage?: OutboxStorageAdapter;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  clockFn?: () => number;
}

let outboxInstanceCounter = 0;

function createSessionNonce(clockFn: () => number): string {
  outboxInstanceCounter += 1;
  const tsPart = Math.max(0, Math.floor(clockFn())).toString(36);
  const randPart = Math.floor(Math.random() * 0x1000000)
    .toString(36)
    .padStart(5, '0');
  return `${tsPart}-${outboxInstanceCounter.toString(36)}-${randPart}`;
}

function extractTrailingSeq(commandId: string): number {
  const match = /-(\d+)$/.exec(commandId);
  if (!match || !match[1]) return 0;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

export class LocalFirstCommandOutbox {
  readonly tournamentId: string;
  readonly actorId: string;
  readonly actorRole: ActorRole;
  private readonly transport: SyncTransport;
  private readonly storage: OutboxStorageAdapter;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly clockFn: () => number;
  private readonly sessionNonce: string;

  private commands: OutboxCommand[] = [];
  private readonly committedEventsBySeq = new Map<number, MatchEvent>();
  private lastEventSeq = 0;
  private localCommandSeq = 0;
  private consecutiveFailures = 0;
  private activeStream: StreamHandle | null = null;
  private initialized = false;

  readonly telemetry: OutboxTelemetry = {
    optimisticWriteLatenciesMs: [],
    flushAttempts: 0,
    interruptedRetries: 0,
    deduplicatedAcks: 0,
    conflictCount: 0,
    catchupCalls: 0,
    lastEventSeq: 0
  };

  constructor(options: LocalFirstOutboxOptions) {
    this.tournamentId = options.tournamentId;
    this.actorId = options.actorId;
    this.actorRole = options.actorRole;
    this.transport = options.transport;
    this.storage = options.storage ?? new MemoryStorageAdapter();
    this.baseBackoffMs = options.baseBackoffMs ?? 25;
    this.maxBackoffMs = options.maxBackoffMs ?? 2000;
    this.clockFn = options.clockFn ?? (() => Date.now());
    this.sessionNonce = createSessionNonce(this.clockFn);
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    const storedCommands = await this.storage.loadCommands();
    if (this.commands.length === 0) {
      this.commands = storedCommands;
    } else {
      const seen = new Set(storedCommands.map((c) => c.commandId));
      this.commands = [
        ...storedCommands,
        ...this.commands.filter((c) => !seen.has(c.commandId))
      ];
    }

    let maxSeenSeq = Math.max(this.localCommandSeq, this.commands.length);
    for (const cmd of this.commands) {
      maxSeenSeq = Math.max(maxSeenSeq, extractTrailingSeq(cmd.commandId));
      if (
        cmd.status === 'SYNCED' &&
        cmd.serverEventSeq !== undefined &&
        !this.committedEventsBySeq.has(cmd.serverEventSeq)
      ) {
        this.committedEventsBySeq.set(cmd.serverEventSeq, {
          eventSeq: cmd.serverEventSeq,
          commandId: cmd.commandId,
          tournamentId: cmd.tournamentId,
          matchId: cmd.matchId,
          matchVersion: cmd.expectedVersion + 1,
          actorId: cmd.actorId,
          actorRole: cmd.actorRole,
          payload: cmd.payload,
          clientTs: cmd.clientTs,
          serverTs: cmd.clientTs
        });
      }
    }
    this.localCommandSeq = maxSeenSeq;

    const storedCursor = await this.storage.loadCursor(this.tournamentId);
    this.lastEventSeq = Math.max(this.lastEventSeq, storedCursor);
    this.telemetry.lastEventSeq = this.lastEventSeq;
    this.initialized = true;
  }

  getCommands(): readonly OutboxCommand[] {
    return this.commands;
  }

  getPendingCommands(): OutboxCommand[] {
    return this.commands.filter((c) => c.status === 'PENDING');
  }

  getConflicts(): OutboxCommand[] {
    return this.commands.filter((c) => c.status === 'CONFLICT');
  }

  getCursor(): number {
    return this.lastEventSeq;
  }

  getCommittedEvents(matchId?: string): MatchEvent[] {
    const all = Array.from(this.committedEventsBySeq.values()).sort(
      (a, b) => a.eventSeq - b.eventSeq
    );
    return matchId ? all.filter((e) => e.matchId === matchId) : all;
  }

  getOptimisticProjection(matchId: string): MatchProjection {
    return projectMatchState(matchId, this.getCommittedEvents(matchId), this.commands);
  }

  /**
   * Appends a command to the local ledger immediately for zero-ms optimistic UI rendering,
   * then persists asynchronously to the configured storage adapter.
   */
  async enqueue(input: EnqueueCommandInput): Promise<OutboxCommand> {
    if (!this.initialized) {
      await this.init();
    }
    const t0 = highResNowMs();
    const existingIds = new Set(this.commands.map((c) => c.commandId));
    let commandId = input.commandId;
    if (!commandId) {
      do {
        this.localCommandSeq += 1;
        commandId = `${this.actorId}-${this.tournamentId}-${input.matchId}-${this.sessionNonce}-${this.localCommandSeq}`;
      } while (existingIds.has(commandId));
    } else {
      this.localCommandSeq = Math.max(
        this.localCommandSeq + 1,
        extractTrailingSeq(commandId)
      );
    }

    const projection = this.getOptimisticProjection(input.matchId);
    const expectedVersion =
      input.expectedVersion !== undefined ? input.expectedVersion : projection.version;

    const cmd: OutboxCommand = {
      commandId,
      tournamentId: this.tournamentId,
      matchId: input.matchId,
      expectedVersion,
      actorId: this.actorId,
      actorRole: this.actorRole,
      payload: input.payload,
      clientTs: input.clientTs ?? this.clockFn(),
      status: 'PENDING',
      attemptCount: 0
    };

    this.commands.push(cmd);
    const optimisticElapsedMs = Number((highResNowMs() - t0).toFixed(3));
    this.telemetry.optimisticWriteLatenciesMs.push(optimisticElapsedMs);

    await this.storage.saveCommands(this.commands);
    return cmd;
  }

  connectRealtime(onDisconnected?: (err: SyncTransportError) => void): void {
    if (this.activeStream) {
      this.activeStream.close();
      this.activeStream = null;
    }
    this.activeStream = this.transport.connectStream(
      this.tournamentId,
      (event) => {
        this.ingestServerEvent(event);
      },
      (err) => {
        this.activeStream = null;
        if (onDisconnected) onDisconnected(err);
      }
    );
  }

  disconnectRealtime(): void {
    if (this.activeStream) {
      this.activeStream.close();
      this.activeStream = null;
    }
  }

  private ingestServerEvent(event: MatchEvent): void {
    this.committedEventsBySeq.set(event.eventSeq, event);
    if (event.eventSeq > this.lastEventSeq) {
      this.lastEventSeq = event.eventSeq;
      this.telemetry.lastEventSeq = this.lastEventSeq;
      void this.storage.saveCursor(this.tournamentId, this.lastEventSeq);
    }
  }

  async catchUpFromCursor(): Promise<EventCatchupResponse> {
    if (!this.initialized) {
      await this.init();
    }
    this.telemetry.catchupCalls += 1;
    const response = await this.transport.fetchEventsAfter(
      this.tournamentId,
      this.lastEventSeq
    );
    for (const ev of response.events) {
      this.ingestServerEvent(ev);
    }
    if (response.latestSeq > this.lastEventSeq) {
      this.lastEventSeq = response.latestSeq;
      this.telemetry.lastEventSeq = this.lastEventSeq;
    }
    await this.storage.saveCursor(this.tournamentId, this.lastEventSeq);
    return response;
  }

  async flush(): Promise<FlushReport> {
    if (!this.initialized) {
      await this.init();
    }
    this.telemetry.flushAttempts += 1;

    const report: FlushReport = {
      attempted: 0,
      synced: 0,
      deduplicated: 0,
      conflicts: 0,
      rejected: 0,
      remainingPending: 0,
      interrupted: false
    };

    const haltedMatches = new Set<string>();

    for (const cmd of this.commands) {
      if (cmd.status !== 'PENDING') continue;

      if (haltedMatches.has(cmd.matchId)) {
        cmd.status = 'CONFLICT';
        cmd.rejectionReason = 'Halted due to earlier optimistic-version conflict on this match';
        report.conflicts += 1;
        this.telemetry.conflictCount += 1;
        continue;
      }

      cmd.attemptCount += 1;
      report.attempted += 1;

      try {
        const ack = await this.transport.submitCommand({
          commandId: cmd.commandId,
          tournamentId: cmd.tournamentId,
          matchId: cmd.matchId,
          expectedVersion: cmd.expectedVersion,
          actorId: cmd.actorId,
          actorRole: cmd.actorRole,
          payload: cmd.payload,
          clientTs: cmd.clientTs
        });

        this.consecutiveFailures = 0;

        if (ack.outcome === 'SYNCED' && ack.event) {
          cmd.status = 'SYNCED';
          cmd.serverEventSeq = ack.event.eventSeq;
          this.ingestServerEvent(ack.event);
          report.synced += 1;
          if (ack.deduplicated) {
            report.deduplicated += 1;
            this.telemetry.deduplicatedAcks += 1;
          }
        } else if (ack.outcome === 'CONFLICT') {
          cmd.status = 'CONFLICT';
          cmd.conflictInfo = ack.conflict;
          haltedMatches.add(cmd.matchId);
          report.conflicts += 1;
          this.telemetry.conflictCount += 1;
        } else {
          cmd.status = 'REJECTED';
          cmd.rejectionReason = ack.rejectionReason;
          haltedMatches.add(cmd.matchId);
          report.rejected += 1;
        }
      } catch (err) {
        const transportErr =
          err instanceof SyncTransportError
            ? err
            : new SyncTransportError(String(err), 'NETWORK_OFFLINE', true);

        this.consecutiveFailures += 1;
        report.interrupted = true;
        report.lastErrorCode = transportErr.code;
        report.nextBackoffMs = computeReconnectBackoffMs(
          this.consecutiveFailures - 1,
          this.baseBackoffMs,
          this.maxBackoffMs
        );
        this.telemetry.interruptedRetries += 1;
        break;
      }
    }

    report.remainingPending = this.getPendingCommands().length;
    await this.storage.saveCommands(this.commands);
    await this.storage.saveCursor(this.tournamentId, this.lastEventSeq);
    return report;
  }

  /**
   * Lifecycle hook for WeChat `wx.onAppShow` and Web/Capacitor `visibilitychange` (visible).
   * Reconnects stream, catches up missed events via `GET /events?after_seq=N`, and drains
   * the pending outbox with bounded exponential backoff on transient retry errors.
   */
  async handleAppShow(maxFlushRetries = 3): Promise<{
    catchup: EventCatchupResponse;
    flush: FlushReport;
  }> {
    if (!this.activeStream && this.transport.isAvailable()) {
      this.connectRealtime();
    }

    const catchup = await this.catchUpFromCursor();

    let flushReport = await this.flush();
    let retries = 0;
    while (
      flushReport.interrupted &&
      flushReport.remainingPending > 0 &&
      retries < maxFlushRetries &&
      this.transport.isAvailable()
    ) {
      retries += 1;
      const waitMs = flushReport.nextBackoffMs ?? this.baseBackoffMs;
      if (waitMs > 0) {
        await delayMs(Math.min(waitMs, 50));
      }
      flushReport = await this.flush();
    }

    return { catchup, flush: flushReport };
  }

  async handleVisibilityChange(
    visible: boolean,
    maxFlushRetries = 3
  ): Promise<{ catchup: EventCatchupResponse; flush: FlushReport } | null> {
    if (!visible) {
      return null;
    }
    return this.handleAppShow(maxFlushRetries);
  }
}
