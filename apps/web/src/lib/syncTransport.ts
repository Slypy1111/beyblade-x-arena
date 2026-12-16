import {
  BrowserIndexedDBAdapter,
  FINISH_POINTS,
  LocalFirstCommandOutbox,
  MemoryStorageAdapter,
  SyncTransportError,
  projectMatchState,
  type CommandSubmitAck,
  type EventCatchupResponse,
  type MatchEvent,
  type MatchProjection,
  type MatchSide,
  type OutboxCommand,
  type OutboxStorageAdapter,
  type StreamHandle,
  type SubmitCommandRequest,
  type SurfaceKind,
  type SyncTransport,
} from '@beyblade-x-arena/sync-protocol';
import { api } from './api.ts';
import { resolveApiUrl, resolveWsUrl } from './runtimeConfig.ts';
import type {
  CommandSubmitExtendedAck,
  EnrichedMatchState,
  WsServerMessage,
} from './types.ts';

export type ConnectionMode = 'WS_LIVE' | 'SSE_FALLBACK' | 'OFFLINE_SIMULATED' | 'RECONNECTING';

export interface TransportCallbacks {
  onConnectionChange?: (mode: ConnectionMode) => void;
  onServerAck?: (ack: CommandSubmitExtendedAck, req: SubmitCommandRequest) => void;
  onWsMessage?: (msg: WsServerMessage) => void;
}

/**
 * Browser & Capacitor SyncTransport wired to `apps/api` REST + WebSocket (with SSE fallback).
 * Supports toggling simulated airplane mode for live offline judge scoring drills.
 */
export class BrowserArenaSyncTransport implements SyncTransport {
  private readonly surface: SurfaceKind;
  private readonly callbacks: TransportCallbacks;
  private offlineSimulated = false;
  private socketSeq = 0;
  private activeClose: (() => void) | null = null;
  private activeOnDisconnect: ((err: SyncTransportError) => void) | null = null;

  constructor(surface: SurfaceKind, callbacks: TransportCallbacks = {}) {
    this.surface = surface;
    this.callbacks = callbacks;
  }

  isOfflineSimulated(): boolean {
    return this.offlineSimulated;
  }

  setOfflineSimulated(offline: boolean): void {
    this.offlineSimulated = offline;
    if (offline) {
      this.callbacks.onConnectionChange?.('OFFLINE_SIMULATED');
      if (this.activeClose) {
        const closeFn = this.activeClose;
        this.activeClose = null;
        closeFn();
      }
      if (this.activeOnDisconnect) {
        const cb = this.activeOnDisconnect;
        this.activeOnDisconnect = null;
        cb(
          new SyncTransportError(
            'Simulated Airplane Mode enabled',
            'NETWORK_OFFLINE',
            true,
          ),
        );
      }
    }
  }

  isAvailable(): boolean {
    if (this.offlineSimulated) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return true;
  }

  async submitCommand(req: SubmitCommandRequest): Promise<CommandSubmitAck> {
    if (!this.isAvailable()) {
      throw new SyncTransportError(
        'Device is offline (command buffered in LocalFirstCommandOutbox)',
        'NETWORK_OFFLINE',
        true,
      );
    }

    const body: OutboxCommand = {
      ...req,
      status: 'PENDING',
      attemptCount: 1,
    };

    try {
      const ack = await api.submitCommand(req.tournamentId, body);
      this.callbacks.onServerAck?.(ack, req);
      return ack;
    } catch (err) {
      // Network/5xx failures are retryable offline conditions
      throw new SyncTransportError(
        err instanceof Error ? err.message : 'Network submit failed',
        'NETWORK_OFFLINE',
        true,
      );
    }
  }

  async fetchEventsAfter(
    tournamentId: string,
    afterSeq: number,
  ): Promise<EventCatchupResponse> {
    if (!this.isAvailable()) {
      throw new SyncTransportError('Device is offline', 'NETWORK_OFFLINE', true);
    }
    try {
      return await api.getEventsAfter(tournamentId, afterSeq);
    } catch (err) {
      throw new SyncTransportError(
        err instanceof Error ? err.message : 'Failed to catch up events',
        'NETWORK_OFFLINE',
        true,
      );
    }
  }

  connectStream(
    tournamentId: string,
    onEvent: (event: MatchEvent) => void,
    onDisconnect: (err: SyncTransportError) => void,
  ): StreamHandle {
    this.socketSeq += 1;
    const socketId = `web-ws-${this.socketSeq}`;

    if (!this.isAvailable()) {
      this.callbacks.onConnectionChange?.('OFFLINE_SIMULATED');
      return {
        socketId,
        close: () => {},
      };
    }

    let closed = false;
    let ws: WebSocket | null = null;
    let sse: EventSource | null = null;

    const cleanup = () => {
      closed = true;
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
      if (sse) {
        try {
          sse.close();
        } catch {
          // ignore
        }
        sse = null;
      }
    };

    const startSseFallback = () => {
      if (closed || !this.isAvailable() || typeof EventSource === 'undefined') return;
      try {
        const sseUrl = resolveApiUrl(
          `/api/tournaments/${encodeURIComponent(tournamentId)}/stream`,
        );
        sse = new EventSource(sseUrl, { withCredentials: true });
        sse.onopen = () => {
          if (!closed) this.callbacks.onConnectionChange?.('SSE_FALLBACK');
        };
        sse.onmessage = (evt) => {
          if (closed || !this.isAvailable()) return;
          try {
            const msg = JSON.parse(evt.data) as WsServerMessage;
            this.callbacks.onWsMessage?.(msg);
            if (msg.type === 'EVENT' && msg.event) onEvent(msg.event);
          } catch {
            // ignore malformed frame
          }
        };
        sse.onerror = () => {
          if (!closed) {
            this.callbacks.onConnectionChange?.('RECONNECTING');
          }
        };
      } catch {
        this.callbacks.onConnectionChange?.('RECONNECTING');
      }
    };

    try {
      const wsUrl = resolveWsUrl(
        `/ws?tournamentId=${encodeURIComponent(tournamentId)}&surface=${encodeURIComponent(this.surface)}`,
      );
      ws = new WebSocket(wsUrl);
      this.callbacks.onConnectionChange?.('RECONNECTING');

      ws.onopen = () => {
        if (!closed) this.callbacks.onConnectionChange?.('WS_LIVE');
      };

      ws.onmessage = (evt) => {
        if (closed || !this.isAvailable()) return;
        try {
          const msg = JSON.parse(String(evt.data)) as WsServerMessage;
          this.callbacks.onWsMessage?.(msg);
          if (msg.type === 'EVENT' && msg.event) {
            onEvent(msg.event);
          }
        } catch {
          // ignore non-JSON heartbeat
        }
      };

      ws.onerror = () => {
        if (!closed && !sse) {
          startSseFallback();
        }
      };

      ws.onclose = () => {
        if (!closed && this.isAvailable()) {
          this.callbacks.onConnectionChange?.('RECONNECTING');
          onDisconnect(
            new SyncTransportError('WebSocket disconnected', 'NETWORK_OFFLINE', true),
          );
        }
      };
    } catch {
      startSseFallback();
    }

    this.activeClose = cleanup;
    this.activeOnDisconnect = onDisconnect;

    return {
      socketId,
      close: () => {
        cleanup();
        if (this.activeClose === cleanup) {
          this.activeClose = null;
          this.activeOnDisconnect = null;
        }
      },
    };
  }
}

export function createBrowserStorageAdapter(tournamentId: string): OutboxStorageAdapter {
  try {
    if (typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB) {
      return new BrowserIndexedDBAdapter(
        window.indexedDB as unknown as ConstructorParameters<typeof BrowserIndexedDBAdapter>[0],
        `bxa_outbox_${tournamentId}_v1`,
      );
    }
  } catch {
    // Fallback cleanly in private browsing or headless environments
  }
  return new MemoryStorageAdapter();
}

export function createTournamentOutbox(params: {
  tournamentId: string;
  actorId: string;
  surface: SurfaceKind;
  callbacks?: TransportCallbacks;
}): {
  outbox: LocalFirstCommandOutbox;
  transport: BrowserArenaSyncTransport;
} {
  const transport = new BrowserArenaSyncTransport(params.surface, params.callbacks);
  const storage = createBrowserStorageAdapter(params.tournamentId);
  const outbox = new LocalFirstCommandOutbox({
    tournamentId: params.tournamentId,
    actorId: params.actorId,
    actorRole: 'HEAD_JUDGE',
    transport,
    storage,
    baseBackoffMs: 60,
    maxBackoffMs: 1500,
  });
  return { outbox, transport };
}

/**
 * Merges server `EnrichedMatchState` (authoritative across reloads even when local IndexedDB
 * cursor skips older committed events) with live committed events and pending local outbox
 * commands so version, score, and bout count remain exact across reloads and offline scoring.
 */
export function buildEffectiveMatchProjection(
  matchId: string,
  serverState: EnrichedMatchState | undefined,
  committedEvents: readonly MatchEvent[],
  allCommands: readonly OutboxCommand[],
): MatchProjection {
  const matchCommitted = committedEvents.filter((e) => e.matchId === matchId);
  const matchCommands = allCommands.filter((c) => c.matchId === matchId);
  const pending = matchCommands.filter((c) => c.status === 'PENDING');
  const hasUnresolvedConflict = matchCommands.some((c) => c.status === 'CONFLICT');

  const maxCommittedVersion = matchCommitted.reduce(
    (max, ev) => Math.max(max, ev.matchVersion),
    0,
  );
  const serverSyncVersion = serverState?.syncVersion ?? 0;

  // If completed before sync (e.g. seeded historical Top Cut match with syncVersion=0 & no pending),
  // preserve authoritative server score & confirmed state directly.
  if (
    serverState &&
    serverSyncVersion === 0 &&
    maxCommittedVersion === 0 &&
    pending.length === 0 &&
    (serverState.confirmed || serverState.p1Score > 0 || serverState.p2Score > 0)
  ) {
    return {
      matchId,
      version: serverSyncVersion,
      scoreP1: serverState.p1Score,
      scoreP2: serverState.p2Score,
      boutsRecorded: serverState.activeBouts.length,
      confirmed: serverState.confirmed,
      winnerSide: serverState.winnerSide,
      appliedCommandIds: [],
      hasPendingLocalCommands: false,
      hasUnresolvedConflict,
    };
  }

  // If committedEvents covers serverSyncVersion, delegate directly to canonical protocol reducer.
  if (!serverState || maxCommittedVersion >= serverSyncVersion) {
    return projectMatchState(matchId, matchCommitted, matchCommands);
  }

  // Post-reload fallback: start from serverState and layer newer events + pending local commands.
  const appliedIds = new Set<string>();
  const deltaEntries: Array<{ commandId: string; payload: OutboxCommand['payload'] }> = [];

  for (const ev of matchCommitted) {
    if (ev.matchVersion <= serverSyncVersion) continue;
    if (appliedIds.has(ev.commandId)) continue;
    appliedIds.add(ev.commandId);
    deltaEntries.push({ commandId: ev.commandId, payload: ev.payload });
  }

  for (const cmd of pending) {
    if (appliedIds.has(cmd.commandId)) continue;
    appliedIds.add(cmd.commandId);
    deltaEntries.push({ commandId: cmd.commandId, payload: cmd.payload });
  }

  const undoneIds = new Set<string>();
  for (const entry of deltaEntries) {
    if (entry.payload.type === 'UNDO_LAST') {
      undoneIds.add(entry.payload.targetCommandId);
    }
  }

  let scoreP1 = serverState.p1Score;
  let scoreP2 = serverState.p2Score;
  let boutsRecorded = serverState.activeBouts.length;
  let confirmed = serverState.confirmed;
  let winnerSide: MatchSide | null = serverState.winnerSide;
  const version = serverSyncVersion + deltaEntries.length;

  for (const entry of deltaEntries) {
    if (undoneIds.has(entry.commandId)) continue;
    const p = entry.payload;
    switch (p.type) {
      case 'RECORD_BOUT': {
        const pts = FINISH_POINTS[p.finishType];
        if (p.winnerSide === 'P1') scoreP1 += pts;
        else scoreP2 += pts;
        boutsRecorded += 1;
        break;
      }
      case 'PENALTY': {
        if (p.targetSide === 'P1') scoreP2 += p.pointsAwardedToOpponent;
        else scoreP1 += p.pointsAwardedToOpponent;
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
        if (p.winnerSide !== undefined) winnerSide = p.winnerSide;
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
    hasPendingLocalCommands: pending.length > 0,
    hasUnresolvedConflict,
  };
}

export function generateUniqueCommandId(tournamentId: string, matchId: string): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `web-${tournamentId}-${matchId}-${uuid}`;
}
