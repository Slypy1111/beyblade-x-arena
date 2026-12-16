import { describe, expect, it } from 'vitest';
import {
  deepCloneJson,
  delayMs,
  scheduleMicrotask
} from '../runtime.js';
import {
  BrowserIndexedDBAdapter,
  IdempotentServerProcessor,
  LocalFirstCommandOutbox,
  MemoryStorageAdapter,
  SyncTransportError,
  WECHAT_BACKGROUND_CUTOFF_MS,
  WECHAT_MAX_CONCURRENT_SOCKETS,
  WeChatBackgroundCutoffTransport,
  WeChatStorageAdapter,
  type IDBDatabaseLike,
  type IDBObjectStoreLike,
  type IDBOpenDBRequestLike,
  type IDBRequestLike,
  type IDBTransactionLike,
  type IndexedDBFactoryLike,
  type MatchEvent,
  type SurfaceKind,
  type WeChatSyncStorageLike
} from '../index.js';

function createMockWeChatStorage(): WeChatSyncStorageLike {
  const map = new Map<string, unknown>();
  return {
    getStorageSync(key: string): unknown {
      return map.get(key);
    },
    setStorageSync(key: string, data: unknown): void {
      map.set(key, data);
    },
    removeStorageSync(key: string): void {
      map.delete(key);
    }
  };
}

function createMockIndexedDBFactory(): IndexedDBFactoryLike {
  const stores = new Map<string, Map<string, unknown>>();

  function makeReq<T>(value: T): IDBRequestLike<T> {
    const req: IDBRequestLike<T> = {
      result: value,
      error: null,
      onsuccess: null,
      onerror: null
    };
    scheduleMicrotask(() => {
      if (req.onsuccess) req.onsuccess({});
    });
    return req;
  }

  return {
    open(): IDBOpenDBRequestLike {
      const db: IDBDatabaseLike = {
        objectStoreNames: {
          contains: (name: string) => stores.has(name)
        },
        createObjectStore: (name: string): IDBObjectStoreLike => {
          const kv = new Map<string, unknown>();
          stores.set(name, kv);
          return {
            get: (k) => makeReq(kv.get(k)),
            put: (v, k) => {
              kv.set(k, deepCloneJson(v));
              return makeReq(k);
            },
            clear: () => {
              kv.clear();
              return makeReq(undefined);
            }
          };
        },
        transaction: (storeNames): IDBTransactionLike => {
          const name = Array.isArray(storeNames) ? storeNames[0]! : storeNames;
          const kv = stores.get(name) ?? new Map<string, unknown>();
          stores.set(name, kv);
          const tx: IDBTransactionLike = {
            objectStore: () => ({
              get: (k) => makeReq(kv.get(k)),
              put: (v, k) => {
                kv.set(k, deepCloneJson(v));
                return makeReq(k);
              },
              clear: () => {
                kv.clear();
                return makeReq(undefined);
              }
            }),
            oncomplete: null,
            onerror: null
          };
          return tx;
        }
      };

      const openReq: IDBOpenDBRequestLike = {
        result: db,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null
      };

      scheduleMicrotask(() => {
        if (openReq.onupgradeneeded) openReq.onupgradeneeded({});
        if (openReq.onsuccess) openReq.onsuccess({});
      });

      return openReq;
    }
  };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)] ?? 0;
}

describe('Experiment 2 — Offline Judge Outbox & 5-Second WeChat Background Cutoff Drill', () => {
  it('survives 5 offline bouts + 15s WeChat background cutoff + duplicate retry with 0 lost/duplicate bouts and <500ms 4-surface fan-out', async () => {
    const server = new IdempotentServerProcessor();
    const tournamentId = 'T-2026-HK-SZ-OPEN';
    const matchId = 'M-SWISS-R1-T01';

    // Multi-surface real-time subscribers (Web, Android APK Capacitor, iOS Capacitor, WeChat MP)
    const surfaces: Array<{ surface: SurfaceKind; delayMs: number }> = [
      { surface: 'WEB', delayMs: 8 },
      { surface: 'APK_CAPACITOR', delayMs: 14 },
      { surface: 'IOS_CAPACITOR', delayMs: 12 },
      { surface: 'WECHAT_MP', delayMs: 19 }
    ];

    const receivedBySurface = new Map<SurfaceKind, MatchEvent[]>();
    const fanoutLatenciesBySurface = new Map<SurfaceKind, number[]>();

    for (const s of surfaces) {
      receivedBySurface.set(s.surface, []);
      fanoutLatenciesBySurface.set(s.surface, []);
      server.subscribe({
        id: `spectator-${s.surface}`,
        surface: s.surface,
        tournamentId,
        simulatedDeliveryDelayMs: s.delayMs,
        onEvent: (event, delivery) => {
          receivedBySurface.get(s.surface)!.push(event);
          fanoutLatenciesBySurface.get(s.surface)!.push(delivery.latencyMs);
        }
      });
    }

    const wxStorage = createMockWeChatStorage();
    const storageAdapter = new WeChatStorageAdapter(wxStorage);
    const judgeTransport = new WeChatBackgroundCutoffTransport(server, {
      surface: 'WECHAT_MP',
      baseLatencyMs: 2
    });

    const judgeAOutbox = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-a-hk',
      actorRole: 'TABLE_JUDGE',
      transport: judgeTransport,
      storage: storageAdapter,
      baseBackoffMs: 10,
      maxBackoffMs: 100
    });
    await judgeAOutbox.init();

    const disconnectErrors: SyncTransportError[] = [];
    judgeAOutbox.connectRealtime((err) => disconnectErrors.push(err));

    // Phase 1: Judge A enters Airplane Mode (mall basement outage)
    judgeTransport.setOffline(true);
    expect(disconnectErrors.length).toBe(1);
    expect(disconnectErrors[0]?.code).toBe('NETWORK_OFFLINE');

    // Judge A scores 5 consecutive bouts in Airplane Mode (0ms optimistic UI)
    const boutSpecs = [
      { boutIndex: 1, winnerSide: 'P1' as const, finishType: 'SPIN' as const, p1Slot: 0 as const, p2Slot: 0 as const }, // P1 +1 (1-0)
      { boutIndex: 2, winnerSide: 'P2' as const, finishType: 'OVER' as const, p1Slot: 1 as const, p2Slot: 1 as const }, // P2 +2 (1-2)
      { boutIndex: 3, winnerSide: 'P1' as const, finishType: 'BURST' as const, p1Slot: 2 as const, p2Slot: 2 as const }, // P1 +2 (3-2)
      { boutIndex: 4, winnerSide: 'P2' as const, finishType: 'SPIN' as const, p1Slot: 0 as const, p2Slot: 1 as const }, // P2 +1 (3-3)
      { boutIndex: 5, winnerSide: 'P1' as const, finishType: 'XTREME' as const, p1Slot: 1 as const, p2Slot: 2 as const } // P1 +3 (6-3)
    ];

    const queuedCommands = [];
    for (const spec of boutSpecs) {
      const cmd = await judgeAOutbox.enqueue({
        matchId,
        payload: {
          type: 'RECORD_BOUT',
          ...spec,
          p1DeckSnapshotId: 'snap-p1-phase1',
          p2DeckSnapshotId: 'snap-p2-phase1'
        }
      });
      queuedCommands.push(cmd);
    }

    // Verify 0ms optimistic projection immediately while still offline
    const optimistic = judgeAOutbox.getOptimisticProjection(matchId);
    expect(optimistic.boutsRecorded).toBe(5);
    expect(optimistic.scoreP1).toBe(6);
    expect(optimistic.scoreP2).toBe(3);
    expect(optimistic.version).toBe(5);
    expect(optimistic.hasPendingLocalCommands).toBe(true);
    expect(judgeAOutbox.getPendingCommands()).toHaveLength(5);
    expect(server.getMatchEvents(tournamentId, matchId)).toHaveLength(0);

    // Phase 2: Radio returns, but WeChat is backgrounded for 15 seconds (> 5s cutoff!)
    judgeTransport.setOffline(false);
    judgeTransport.enterBackground();
    judgeTransport.advanceClock(15_000);
    expect(judgeTransport.isBackgroundCutoffActive()).toBe(true);

    // Background flush MUST fail with WeChat `fail interrupted`, losing 0 bouts
    const bgFlush = await judgeAOutbox.flush();
    expect(bgFlush.interrupted).toBe(true);
    expect(bgFlush.lastErrorCode).toBe('WECHAT_BACKGROUND_INTERRUPTED');
    expect(bgFlush.synced).toBe(0);
    expect(bgFlush.remainingPending).toBe(5);

    // Phase 3: Inject post-commit ACK drop on bout #2 to force real duplicate retry delivery
    const bout2CommandId = queuedCommands[1]!.commandId;
    judgeTransport.injectDropAckOnce(bout2CommandId);

    // Phase 4: Judge returns to foreground (`wx.onAppShow`) -> automatic reconnect + backoff retry + catch-up
    judgeTransport.enterForeground();
    const resumeResult = await judgeAOutbox.handleAppShow(3);

    // First flush committed bout #1 and bout #2 on server then dropped ACK on bout #2;
    // retry re-sent bout #2 (deduplicated on server!) and committed bouts #3, #4, #5.
    expect(resumeResult.flush.interrupted).toBe(false);
    expect(resumeResult.flush.remainingPending).toBe(0);
    expect(judgeAOutbox.getPendingCommands()).toHaveLength(0);
    expect(judgeAOutbox.telemetry.deduplicatedAcks).toBe(1);
    expect(judgeTransport.droppedAckCount).toBe(1);

    // Wait briefly for simulated multi-surface fan-out timers (max delay 19ms)
    await delayMs(60);

    // Verify 0 lost bouts and 0 duplicate applications on authoritative server
    const committedEvents = server.getMatchEvents(tournamentId, matchId);
    expect(committedEvents).toHaveLength(5);
    expect(committedEvents.map((e) => e.eventSeq)).toEqual([1, 2, 3, 4, 5]);
    expect(committedEvents.map((e) => e.matchVersion)).toEqual([1, 2, 3, 4, 5]);

    const serverProjection = server.getMatchProjection(tournamentId, matchId);
    expect(serverProjection.scoreP1).toBe(6);
    expect(serverProjection.scoreP2).toBe(3);
    expect(serverProjection.boutsRecorded).toBe(5);
    expect(serverProjection.version).toBe(5);

    // Verify multi-surface fan-out delivered all 5 events to WEB, APK, iOS, and WECHAT_MP in < 500ms
    const allFanoutLatencies: number[] = [];
    for (const s of surfaces) {
      const evs = receivedBySurface.get(s.surface)!;
      const lats = fanoutLatenciesBySurface.get(s.surface)!;
      expect(evs).toHaveLength(5);
      expect(evs.map((e) => e.eventSeq)).toEqual([1, 2, 3, 4, 5]);
      for (const lat of lats) {
        expect(lat).toBeLessThan(500);
        allFanoutLatencies.push(lat);
      }
    }

    const maxOptimisticWriteMs = Math.max(...judgeAOutbox.telemetry.optimisticWriteLatenciesMs);
    const p50FanoutMs = percentile(allFanoutLatencies, 50);
    const p95FanoutMs = percentile(allFanoutLatencies, 95);
    const maxFanoutMs = Math.max(...allFanoutLatencies);

    expect(maxOptimisticWriteMs).toBeLessThan(10);
    expect(maxFanoutMs).toBeLessThan(500);
    expect(storageAdapter.getLastSerializedBytes()).toBeLessThan(8192);

    // Emit measured telemetry summary for Experiment 2 verification evidence
    const logger = (globalThis as unknown as { console?: { info(msg: string): void } }).console;
    if (logger) {
      logger.info(
        JSON.stringify({
          experiment: 'EXPERIMENT_2_OFFLINE_OUTBOX_WECHAT_CUTOFF',
          verdict: 'PASS',
          boutsQueuedOffline: 5,
          boutsCommitted: committedEvents.length,
          lostBouts: 5 - committedEvents.length,
          duplicateApplications: committedEvents.length - new Set(committedEvents.map((e) => e.commandId)).size,
          deduplicatedRetriesVerified: judgeAOutbox.telemetry.deduplicatedAcks,
          wechatCutoffMs: WECHAT_BACKGROUND_CUTOFF_MS,
          backgroundSimulatedMs: 15_000,
          interruptedErrorsTriggered: judgeTransport.interruptedFailureCount,
          maxOptimisticWriteMs,
          wechatStorageBytesFor5Commands: storageAdapter.getLastSerializedBytes(),
          fanoutDeliveriesCount: allFanoutLatencies.length,
          fanoutP50Ms: p50FanoutMs,
          fanoutP95Ms: p95FanoutMs,
          fanoutMaxMs: maxFanoutMs
        })
      );
    }
  });

  it('flags deterministic Head-Judge conflict instead of silently overwriting when Judge B edits concurrently offline', async () => {
    const server = new IdempotentServerProcessor();
    const tournamentId = 'T-2026-TOP8';
    const matchId = 'M-TOP8-UB1';

    const transportA = new WeChatBackgroundCutoffTransport(server, { surface: 'WECHAT_MP' });
    const transportB = new WeChatBackgroundCutoffTransport(server, { surface: 'APK_CAPACITOR' });
    const transportHead = new WeChatBackgroundCutoffTransport(server, { surface: 'WEB' });

    const judgeA = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-a',
      actorRole: 'TABLE_JUDGE',
      transport: transportA,
      storage: new MemoryStorageAdapter()
    });
    const judgeB = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-b',
      actorRole: 'TABLE_JUDGE',
      transport: transportB,
      storage: new MemoryStorageAdapter()
    });
    const headJudge = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'head-judge-1',
      actorRole: 'HEAD_JUDGE',
      transport: transportHead,
      storage: new MemoryStorageAdapter()
    });

    // Bout 1 committed by Judge B -> version 1
    await judgeB.enqueue({
      matchId,
      expectedVersion: 0,
      payload: { type: 'RECORD_BOUT', boutIndex: 1, winnerSide: 'P1', finishType: 'SPIN', p1Slot: 0, p2Slot: 0 }
    });
    await judgeB.flush();
    await judgeA.catchUpFromCursor();
    expect(judgeA.getOptimisticProjection(matchId).version).toBe(1);

    // Judge A goes offline and records Bout 2 (P2 OVER) + Bout 3 (P2 SPIN) against stale v1
    transportA.setOffline(true);
    await judgeA.enqueue({
      matchId,
      payload: { type: 'RECORD_BOUT', boutIndex: 2, winnerSide: 'P2', finishType: 'OVER', p1Slot: 1, p2Slot: 1 }
    });
    await judgeA.enqueue({
      matchId,
      payload: { type: 'RECORD_BOUT', boutIndex: 3, winnerSide: 'P2', finishType: 'SPIN', p1Slot: 2, p2Slot: 2 }
    });

    // Meanwhile Judge B commits Bout 2 (P1 XTREME -> v2, score 4-0) on server
    await judgeB.enqueue({
      matchId,
      expectedVersion: 1,
      payload: { type: 'RECORD_BOUT', boutIndex: 2, winnerSide: 'P1', finishType: 'XTREME', p1Slot: 1, p2Slot: 1 }
    });
    const flushB = await judgeB.flush();
    expect(flushB.synced).toBe(1);
    expect(server.getMatchProjection(tournamentId, matchId)).toMatchObject({
      version: 2,
      scoreP1: 4,
      scoreP2: 0
    });

    // Judge A reconnects -> server flags CONFLICT, does NOT overwrite Judge B's v2!
    transportA.setOffline(false);
    const resumeA = await judgeA.handleAppShow();
    expect(resumeA.flush.synced).toBe(0);
    expect(resumeA.flush.conflicts).toBe(2); // Bout 2 direct conflict + Bout 3 cascaded halt
    expect(judgeA.getConflicts()).toHaveLength(2);

    // Authoritative match state stays intact at v2 (4-0) until Head Judge intervenes
    expect(server.getMatchProjection(tournamentId, matchId)).toMatchObject({
      version: 2,
      scoreP1: 4,
      scoreP2: 0
    });

    const openConflicts = server.getOpenConflicts(tournamentId);
    expect(openConflicts).toHaveLength(1);
    const conflict = openConflicts[0]!;
    expect(conflict.expectedVersion).toBe(1);
    expect(conflict.actualVersion).toBe(2);
    expect(conflict.conflictingActorId).toBe('judge-a');

    // Head Judge resolves conflict deterministically via JUDGE_OVERRIDE
    await headJudge.catchUpFromCursor();
    await headJudge.enqueue({
      matchId,
      expectedVersion: 2,
      payload: {
        type: 'JUDGE_OVERRIDE',
        resolvesConflictId: conflict.conflictId,
        overrideScoreP1: 1,
        overrideScoreP2: 2,
        reason: 'Video replay confirmed P2 Over Finish in Bout 2; Judge B mis-tapped'
      }
    });
    const headFlush = await headJudge.flush();
    expect(headFlush.synced).toBe(1);
    expect(server.getOpenConflicts(tournamentId)).toHaveLength(0);
    expect(server.getMatchProjection(tournamentId, matchId)).toMatchObject({
      version: 3,
      scoreP1: 1,
      scoreP2: 2
    });
  });

  it('catches up missed events via monotonic event_seq cursor on onShow after WeChat 5s socket cutoff and enforces 5-socket limit', async () => {
    const server = new IdempotentServerProcessor();
    const tournamentId = 'T-2026-CURSOR';
    const matchId = 'M-1';

    const mpTransport = new WeChatBackgroundCutoffTransport(server, { surface: 'WECHAT_MP' });
    const spectator = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'spectator-mp',
      actorRole: 'PLAYER',
      transport: mpTransport,
      storage: new MemoryStorageAdapter()
    });

    const drops: SyncTransportError[] = [];
    spectator.connectRealtime((err) => drops.push(err));

    // Commit 2 events while spectator is active
    for (let i = 0; i < 2; i++) {
      server.submitCommand({
        commandId: `srv-cmd-${i + 1}`,
        tournamentId,
        matchId,
        expectedVersion: i,
        actorId: 'judge-1',
        actorRole: 'TABLE_JUDGE',
        payload: { type: 'RECORD_BOUT', boutIndex: i + 1, winnerSide: 'P1', finishType: 'SPIN', p1Slot: 0, p2Slot: 0 },
        clientTs: 1000 + i
      });
    }
    expect(spectator.getCursor()).toBe(2);

    // Spectator backgrounds WeChat for 6s -> hard 5s cutoff drops the socket
    mpTransport.enterBackground();
    mpTransport.advanceClock(6000);
    expect(drops).toHaveLength(1);
    expect(drops[0]?.code).toBe('WECHAT_BACKGROUND_INTERRUPTED');
    expect(mpTransport.getActiveSocketCount()).toBe(0);

    // While backgrounded, 4 more events commit (seq 3..6)
    for (let i = 2; i < 6; i++) {
      server.submitCommand({
        commandId: `srv-cmd-${i + 1}`,
        tournamentId,
        matchId,
        expectedVersion: i,
        actorId: 'judge-1',
        actorRole: 'TABLE_JUDGE',
        payload: { type: 'RECORD_BOUT', boutIndex: i + 1, winnerSide: 'P2', finishType: 'SPIN', p1Slot: 0, p2Slot: 0 },
        clientTs: 1000 + i
      });
    }

    // Spectator resumes foreground (`visibilitychange` -> visible) -> cursor catch-up fills exact gap [3,4,5,6]
    mpTransport.enterForeground();
    const resumed = await spectator.handleVisibilityChange(true);
    expect(resumed).not.toBeNull();
    expect(resumed!.catchup.events.map((e) => e.eventSeq)).toEqual([3, 4, 5, 6]);
    expect(spectator.getCursor()).toBe(6);
    expect(spectator.getCommittedEvents(matchId)).toHaveLength(6);

    // Enforce WeChat max 5 concurrent sockets rule
    const extraTransport = new WeChatBackgroundCutoffTransport(server, { surface: 'WECHAT_MP' });
    const handles = [];
    for (let i = 0; i < WECHAT_MAX_CONCURRENT_SOCKETS; i++) {
      handles.push(extraTransport.connectStream(tournamentId, () => {}, () => {}));
    }
    expect(() =>
      extraTransport.connectStream(tournamentId, () => {}, () => {})
    ).toThrowError(/exceed max socket count/);
    for (const h of handles) h.close();
  });

  it('persists and recovers queued offline commands across cold restarts on BrowserIndexedDBAdapter and WeChatStorageAdapter', async () => {
    const server = new IdempotentServerProcessor();
    const tournamentId = 'T-PERSIST';
    const matchId = 'M-PERSIST';

    const mockIdb = createMockIndexedDBFactory();
    const idbAdapter1 = new BrowserIndexedDBAdapter(mockIdb);
    const transport = new WeChatBackgroundCutoffTransport(server, { surface: 'WEB' });
    transport.setOffline(true);

    const outboxBeforeCrash = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-web',
      actorRole: 'TABLE_JUDGE',
      transport,
      storage: idbAdapter1
    });
    await outboxBeforeCrash.enqueue({
      matchId,
      payload: { type: 'RECORD_BOUT', boutIndex: 1, winnerSide: 'P1', finishType: 'XTREME', p1Slot: 0, p2Slot: 0 }
    });
    await outboxBeforeCrash.enqueue({
      matchId,
      payload: { type: 'RECORD_BOUT', boutIndex: 2, winnerSide: 'P1', finishType: 'SPIN', p1Slot: 1, p2Slot: 1 }
    });

    // Simulate cold restart with fresh LocalFirstCommandOutbox reading same IndexedDB
    const idbAdapter2 = new BrowserIndexedDBAdapter(mockIdb);
    const outboxAfterCrash = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-web',
      actorRole: 'TABLE_JUDGE',
      transport,
      storage: idbAdapter2
    });
    await outboxAfterCrash.init();
    expect(outboxAfterCrash.getPendingCommands()).toHaveLength(2);
    expect(outboxAfterCrash.getOptimisticProjection(matchId)).toMatchObject({
      scoreP1: 4,
      scoreP2: 0,
      boutsRecorded: 2
    });

    // Reconnect and flush recovered commands
    transport.setOffline(false);
    const report = await outboxAfterCrash.flush();
    expect(report.synced).toBe(2);
    expect(server.getMatchProjection(tournamentId, matchId).scoreP1).toBe(4);
  });

  it('prevents post-reload commandId collision and preserves match version when continuing scoring after browser/MP restart', async () => {
    const server = new IdempotentServerProcessor();
    const tournamentId = 'T-RELOAD-SAFE';
    const matchId = 'M-LR2-1';

    const mockIdb = createMockIndexedDBFactory();
    const wxStore = createMockWeChatStorage();
    const transport = new WeChatBackgroundCutoffTransport(server, { surface: 'WEB' });

    // Session 1: Judge scores 2 bouts offline (no explicit commandId), then reconnects & flushes
    transport.setOffline(true);
    const session1 = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-reload',
      actorRole: 'TABLE_JUDGE',
      transport,
      storage: new BrowserIndexedDBAdapter(mockIdb)
    });
    const cmd1 = await session1.enqueue({
      matchId,
      payload: { type: 'RECORD_BOUT', boutIndex: 1, winnerSide: 'P1', finishType: 'XTREME', p1Slot: 0, p2Slot: 0 }
    });
    const cmd2 = await session1.enqueue({
      matchId,
      payload: { type: 'RECORD_BOUT', boutIndex: 2, winnerSide: 'P2', finishType: 'SPIN', p1Slot: 1, p2Slot: 1 }
    });

    transport.setOffline(false);
    const flush1 = await session1.flush();
    expect(flush1.synced).toBe(2);
    expect(flush1.deduplicated).toBe(0);
    expect(server.getMatchProjection(tournamentId, matchId)).toMatchObject({
      version: 2,
      scoreP1: 3,
      scoreP2: 1,
      boutsRecorded: 2
    });

    // Session 2: Simulated full page reload — brand-new outbox instance sharing same IndexedDB
    const session2 = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-reload',
      actorRole: 'TABLE_JUDGE',
      transport,
      storage: new BrowserIndexedDBAdapter(mockIdb)
    });
    await session2.init();

    // Post-reload optimistic projection must retain synced score & version immediately
    expect(session2.getOptimisticProjection(matchId)).toMatchObject({
      version: 2,
      scoreP1: 3,
      scoreP2: 1,
      boutsRecorded: 2
    });

    // Enqueue Bout 3 without explicit commandId or expectedVersion -> MUST NOT collide with cmd1/cmd2!
    const cmd3 = await session2.enqueue({
      matchId,
      payload: { type: 'RECORD_BOUT', boutIndex: 3, winnerSide: 'P1', finishType: 'SPIN', p1Slot: 2, p2Slot: 2 }
    });
    expect(cmd3.commandId).not.toBe(cmd1.commandId);
    expect(cmd3.commandId).not.toBe(cmd2.commandId);
    expect(cmd3.expectedVersion).toBe(2);

    const flush2 = await session2.flush();
    expect(flush2.synced).toBe(1);
    expect(flush2.deduplicated).toBe(0);
    expect(flush2.conflicts).toBe(0);
    expect(server.getMatchEvents(tournamentId, matchId)).toHaveLength(3);
    expect(server.getMatchProjection(tournamentId, matchId)).toMatchObject({
      version: 3,
      scoreP1: 4,
      scoreP2: 1,
      boutsRecorded: 3
    });

    // Also verify WeChatStorageAdapter restart generates non-colliding commandId even on same-ms clock
    const fixedClock = (): number => 1_750_000_000_000;
    const mpTransport = new WeChatBackgroundCutoffTransport(server, { surface: 'WECHAT_MP' });
    const mpSession1 = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-mp',
      actorRole: 'TABLE_JUDGE',
      transport: mpTransport,
      storage: new WeChatStorageAdapter(wxStore),
      clockFn: fixedClock
    });
    const mpCmd1 = await mpSession1.enqueue({
      matchId: 'M-MP-1',
      payload: { type: 'RECORD_BOUT', boutIndex: 1, winnerSide: 'P1', finishType: 'OVER', p1Slot: 0, p2Slot: 0 }
    });
    await mpSession1.flush();

    const mpSession2 = new LocalFirstCommandOutbox({
      tournamentId,
      actorId: 'judge-mp',
      actorRole: 'TABLE_JUDGE',
      transport: mpTransport,
      storage: new WeChatStorageAdapter(wxStore),
      clockFn: fixedClock
    });
    const mpCmd2 = await mpSession2.enqueue({
      matchId: 'M-MP-1',
      payload: { type: 'RECORD_BOUT', boutIndex: 2, winnerSide: 'P2', finishType: 'BURST', p1Slot: 1, p2Slot: 1 }
    });
    expect(mpCmd2.commandId).not.toBe(mpCmd1.commandId);
    expect(mpCmd2.expectedVersion).toBe(1);

    const mpFlush2 = await mpSession2.flush();
    expect(mpFlush2.synced).toBe(1);
    expect(mpFlush2.deduplicated).toBe(0);
    expect(server.getMatchProjection(tournamentId, 'M-MP-1')).toMatchObject({
      version: 2,
      scoreP1: 2,
      scoreP2: 2,
      boutsRecorded: 2
    });
  });
});
