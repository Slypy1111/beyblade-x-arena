import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OFFICIAL_PARTS_CATALOG } from '@beyblade-x/domain';
import WebSocket from 'ws';
import { buildApp, type BuiltArenaApp } from '../app.js';

interface WsEventFrame {
  type: string;
  event?: {
    eventSeq: number;
    commandId: string;
    matchId: string;
    matchVersion: number;
  };
  tournamentPatch?: {
    tournamentId: string;
    latestEventSeq: number;
    bracketUpdated?: boolean;
  };
  latestEventSeq?: number;
}

describe('Beyblade X Arena Backend API Integration', () => {
  let built: BuiltArenaApp;
  let baseUrl: string;
  let wsBaseUrl: string;
  let tempDir: string;
  let tempStorePath: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-test-'));
    tempStorePath = path.join(tempDir, 'store.json');
    built = await buildApp({ storePath: tempStorePath, logger: false });
    const address = await built.app.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = address;
    wsBaseUrl = address.replace(/^http/, 'ws');
  });

  afterAll(async () => {
    await built.app.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function apiJson<T>(
    method: string,
    urlPath: string,
    body?: unknown,
    cookie?: string,
  ): Promise<{ status: number; data: T; headers: Headers }> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers['Cookie'] = cookie;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as T;
    return { status: res.status, data, headers: res.headers };
  }

  async function loginViaDemo(handle = 'nam_mk'): Promise<{
    cookie: string;
    user: { bladerId: string; handle: string };
  }> {
    const res = await apiJson<{
      ok: boolean;
      user: { bladerId: string; handle: string };
    }>('POST', '/api/auth/demo-login', { handle });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('set-cookie') ?? '';
    return {
      cookie: setCookie.split(';')[0] ?? '',
      user: res.data.user,
    };
  }

  it('1. serves /api/health with ok, version, uptimeMs, and monotonic eventSeq', async () => {
    const { status, data } = await apiJson<{
      ok: boolean;
      version: string;
      uptimeMs: number;
      eventSeq: number;
    }>('GET', '/api/health');

    expect(status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.version).toBe('0.1.0');
    expect(data.uptimeMs).toBeGreaterThanOrEqual(0);
    expect(data.eventSeq).toBeGreaterThanOrEqual(1);
    expect(fs.existsSync(tempStorePath)).toBe(true);
  });

  it('2. returns all catalog parts with procedural SVG markup and enforces 2-6 slot + 3on3 rules', async () => {
    const allRes = await apiJson<{
      parts: Array<{ id: string; svgMarkup: string; aliases: { zhHK: string } }>;
      total: number;
    }>('GET', '/api/parts');

    expect(allRes.status).toBe(200);
    expect(allRes.data.total).toBeGreaterThanOrEqual(240);
    expect(allRes.data.total).toBe(OFFICIAL_PARTS_CATALOG.length);
    expect(allRes.data.parts).toHaveLength(OFFICIAL_PARTS_CATALOG.length);
    expect(allRes.data.parts.every((p) => p.svgMarkup.startsWith('<svg '))).toBe(true);

    // Search in HK Traditional Chinese
    const searchRes = await apiJson<{
      parts: Array<{ id: string }>;
      total: number;
    }>('GET', `/api/parts?q=${encodeURIComponent('榮耀戰神')}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.data.parts.some((p) => p.id === 'ux20-glory-valkyrie')).toBe(true);

    // Partial UX-20 dynamically requests only BIT (no RATCHET!)
    const partialUx20 = await apiJson<{
      valid: boolean;
      requiredRemainingSlots: string[];
      topology: string;
    }>('POST', '/api/combos/validate', { partIds: ['ux20-glory-valkyrie'] });
    expect(partialUx20.status).toBe(200);
    expect(partialUx20.data.valid).toBe(false);
    expect(partialUx20.data.requiredRemainingSlots).toEqual(['BIT']);

    // Complete 2-slot UX-20 is valid
    const validUx20 = await apiJson<{
      valid: boolean;
      requiredRemainingSlots: string[];
      topology: string;
    }>('POST', '/api/combos/validate', { partIds: ['ux20-glory-valkyrie', 'bit-e'] });
    expect(validUx20.status).toBe(200);
    expect(validUx20.data.valid).toBe(true);
    expect(validUx20.data.topology).toBe('UX_EXPAND_2_SLOT');
    expect(validUx20.data.requiredRemainingSlots).toEqual([]);

    // Illegal UX-20 + external ratchet rejected
    const illegalUx20 = await apiJson<{
      valid: boolean;
      issues: Array<{ code: string }>;
    }>('POST', '/api/combos/validate', {
      partIds: ['ux20-glory-valkyrie', 'ratchet-9-60', 'bit-e'],
    });
    expect(illegalUx20.status).toBe(200);
    expect(illegalUx20.data.valid).toBe(false);
    expect(illegalUx20.data.issues.some((i) => i.code === 'UX_EXPAND_RATCHET_CONFLICT')).toBe(true);

    // 6-slot CX-13 Bahamut Blitz valid
    const validCx6 = await apiJson<{
      valid: boolean;
      topology: string;
      slotCount: number;
    }>('POST', '/api/combos/validate', {
      partIds: [
        'cx-chip-bahamut',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-knuckle',
        'ratchet-1-60',
        'bit-lr',
      ],
    });
    expect(validCx6.status).toBe(200);
    expect(validCx6.data.valid).toBe(true);
    expect(validCx6.data.topology).toBe('CX_EXPAND_6_SLOT');
    expect(validCx6.data.slotCount).toBe(6);

    // 3on3 duplicate canonical mold (UX-20 standard + Blue Coat recolor) rejected
    const dupDeck = await apiJson<{
      valid: boolean;
      issues: Array<{ code: string }>;
    }>('POST', '/api/decks/validate', {
      slots: [
        { partIds: ['ux20-glory-valkyrie', 'bit-e'] },
        { partIds: ['ux00-glory-valkyrie-blue', 'bit-w'] },
        { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'] },
      ],
    });
    expect(dupDeck.status).toBe(200);
    expect(dupDeck.data.valid).toBe(false);
    expect(dupDeck.data.issues.some((i) => i.code === 'DUPLICATE_MOLD_IN_3ON3')).toBe(true);
  });

  it('3. returns 20 global globe pins with hex clusters and enforces 3-tier Trust Ladder', async () => {
    const globe = await apiJson<{
      geojson: {
        type: string;
        metadata: { crs: string; rfc7946Compliant: boolean; excludedLinkOnlyCount: number };
        features: Array<{ id: string }>;
      };
      clusters: Array<{ clusterId: string; count: number }>;
      events: Array<{ id: string; trustTier: string; status: string }>;
      organizers: Array<{ organizerId: string; tier: string }>;
    }>('GET', '/api/globe/tournaments?zoom=2');

    expect(globe.status).toBe(200);
    expect(globe.data.geojson.type).toBe('FeatureCollection');
    expect(globe.data.geojson.metadata.crs).toBe('WGS84');
    expect(globe.data.geojson.features).toHaveLength(20);
    expect(globe.data.events).toHaveLength(20);
    expect(globe.data.clusters.length).toBeGreaterThan(0);
    expect(globe.data.clusters.reduce((s, c) => s + c.count, 0)).toBe(20);

    // Apply for Tier 2 Official Shop with both business doc & walkthrough video -> promoted & public
    const tier2Apply = await apiJson<{
      organizer: { tier: string };
      pin: { id: string; trustTier: string };
      publicOnGlobe: boolean;
    }>('POST', '/api/organizers/apply', {
      name: '九龍灣新陀螺館',
      handle: 'klb_arena',
      city: 'Hong Kong',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      requestedTier: 'TIER_2_OFFICIAL_SHOP',
      lat: 22.3235,
      lng: 114.214,
      stadiumCount: 6,
      hasBusinessDoc: true,
      hasWalkthroughVideo: true,
    });
    expect(tier2Apply.status).toBe(201);
    expect(tier2Apply.data.organizer.tier).toBe('TIER_2_OFFICIAL_SHOP');
    expect(tier2Apply.data.publicOnGlobe).toBe(true);

    // Apply for Tier 2 WITHOUT walkthrough video -> denied -> stays TIER_0_LINK_ONLY (hidden from globe!)
    const tier0Apply = await apiJson<{
      organizer: { tier: string };
      publicOnGlobe: boolean;
      denialReason?: string;
    }>('POST', '/api/organizers/apply', {
      name: 'Unverified Sandbox Club',
      handle: 'sandbox_club',
      city: 'Hong Kong',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      requestedTier: 'TIER_2_OFFICIAL_SHOP',
      lat: 22.31,
      lng: 114.17,
      hasBusinessDoc: true,
      hasWalkthroughVideo: false,
    });
    expect(tier0Apply.status).toBe(201);
    expect(tier0Apply.data.organizer.tier).toBe('TIER_0_LINK_ONLY');
    expect(tier0Apply.data.publicOnGlobe).toBe(false);
    expect(tier0Apply.data.denialReason).toBeTruthy();

    const globeAfter = await apiJson<{
      geojson: {
        metadata: { excludedLinkOnlyCount: number };
        features: Array<{ id: string }>;
      };
    }>('GET', '/api/globe/tournaments?zoom=2');
    expect(globeAfter.data.geojson.features).toHaveLength(21);
    expect(globeAfter.data.geojson.metadata.excludedLinkOnlyCount).toBe(1);

    // Refresh live heartbeat TTL
    const hb = await apiJson<{ ok: boolean; pin: { id: string; status: string } }>(
      'POST',
      '/api/globe/pins/pin-hk-mk-gp-35/heartbeat',
    );
    expect(hb.status).toBe(200);
    expect(hb.data.ok).toBe(true);
    expect(hb.data.pin.status).toBe('LIVE_PULSING');
  });

  it('4. pre-seeds hk-mk-gp-35 (85 Swiss matches, active Split-Start DE Top 8, 3 Phase 2 swaps) & hk-ssp-afl-32', async () => {
    const specView = await apiJson<{
      tournament: {
        id: string;
        playerCount: number;
        completedSwissMatches: number;
        status: string;
      };
      players: Array<{ playerId: string }>;
      swissRounds: Array<{ round: number; status: string; results: Array<{ isBye: boolean }> }>;
      swissStandings: Array<{ rank: number; playerId: string }>;
      topCutBracket: {
        format: string;
        matches: Record<
          string,
          {
            status: string;
            p1ShieldState: string;
            p2ShieldState: string;
            p1Id: string | null;
            p2Id: string | null;
          }
        >;
      };
      stadiums: Array<{ stadiumId: string; status: string; currentMatchId: string | null }>;
      deckRegistrations: Array<{
        playerId: string;
        phase1Snapshot: unknown;
        phase2Snapshot: unknown;
        phase1Redacted: boolean;
        phase2Changed: boolean;
        phase2ClonedFromPhase1: boolean;
      }>;
      matchStates: Record<string, { phase: string; activeBouts: unknown[] }>;
    }>('GET', '/api/tournaments/hk-mk-gp-35?viewerRole=SPECTATOR');

    expect(specView.status).toBe(200);
    expect(specView.data.players).toHaveLength(35);
    expect(specView.data.swissRounds).toHaveLength(5);

    const nonByeSwissCount = specView.data.swissRounds.reduce(
      (sum, r) => sum + r.results.filter((m) => !m.isBye).length,
      0,
    );
    expect(nonByeSwissCount).toBe(85);
    expect(specView.data.tournament.completedSwissMatches).toBe(85);

    // Every Swiss match has event-sourced bouts
    const swissLedgers = Object.values(specView.data.matchStates).filter(
      (m) => m.phase === 'SWISS',
    );
    expect(swissLedgers).toHaveLength(85);
    expect(swissLedgers.every((m) => m.activeBouts.length > 0)).toBe(true);

    // Split-Start DE Top 8 state: US1/US2/LR1-1/LR1-2 finished, UF/LR2-1/LR2-2 live/ready!
    const br = specView.data.topCutBracket;
    expect(br.format).toBe('SPLIT_START_DE');
    expect(br.matches['US1']!.status).toBe('COMPLETED');
    expect(br.matches['US2']!.status).toBe('COMPLETED');
    expect(br.matches['LR1-1']!.status).toBe('COMPLETED');
    expect(br.matches['LR1-2']!.status).toBe('COMPLETED');
    expect(br.matches['UF']!.p1ShieldState).toBe('ACTIVE');
    expect(br.matches['UF']!.p2ShieldState).toBe('ACTIVE');
    expect(br.matches['LR2-1']!.status).toBe('READY');
    expect(br.matches['LR2-1']!.p1ShieldState).toBe('CONSUMED');
    expect(br.matches['LR2-1']!.p2ShieldState).toBe('NONE');
    expect(br.matches['LR2-2']!.status).toBe('READY');
    expect(br.matches['LR2-2']!.p1ShieldState).toBe('CONSUMED');

    // Stadiums 1-3 assigned to UF, LR2-1, LR2-2
    const occupiedMatches = specView.data.stadiums
      .map((s) => s.currentMatchId)
      .filter(Boolean);
    expect(occupiedMatches).toEqual(expect.arrayContaining(['UF', 'LR2-1', 'LR2-2']));

    // Visibility policy (CLOSED_SWISS_OPEN_TOPCUT) & 3 Phase 2 swaps
    const swapped = specView.data.deckRegistrations.filter((r) => r.phase2Changed);
    const cloned = specView.data.deckRegistrations.filter((r) => r.phase2ClonedFromPhase1);
    expect(swapped).toHaveLength(3);
    expect(cloned).toHaveLength(5);
    // Spectators cannot read Phase 1 Swiss decks, but CAN read Phase 2 Top Cut decks
    expect(specView.data.deckRegistrations.every((r) => r.phase1Snapshot === null)).toBe(true);
    expect(specView.data.deckRegistrations.every((r) => r.phase1Redacted === true)).toBe(true);
    expect(
      specView.data.deckRegistrations.filter((r) => r.phase2Snapshot !== null),
    ).toHaveLength(8);

    // Unauthenticated spectator spoofing ?viewerRole=ORGANIZER CANNOT read redacted Phase 1 Swiss decks!
    const spoofedOrgView = await apiJson<{
      deckRegistrations: Array<{ phase1Snapshot: unknown; phase1Redacted: boolean }>;
    }>('GET', '/api/tournaments/hk-mk-gp-35?viewerRole=ORGANIZER');
    expect(spoofedOrgView.data.deckRegistrations.every((r) => r.phase1Snapshot === null)).toBe(true);
    expect(spoofedOrgView.data.deckRegistrations.every((r) => r.phase1Redacted === true)).toBe(true);

    // Authenticated Organizer (@nam_mk) CAN read both Phase 1 and Phase 2 snapshots
    const namOrg = await loginViaDemo('nam_mk');
    const orgView = await apiJson<{
      deckRegistrations: Array<{ phase1Snapshot: unknown }>;
    }>('GET', '/api/tournaments/hk-mk-gp-35?viewerRole=ORGANIZER', undefined, namOrg.cookie);
    expect(orgView.data.deckRegistrations.every((r) => r.phase1Snapshot !== null)).toBe(true);

    // Check AFL Final Eight pre-seeded tournament
    const afl = await apiJson<{
      tournament: { playerCount: number };
      topCutBracket: { format: string; expectedMaxMatches: number };
    }>('GET', '/api/tournaments/hk-ssp-afl-32');
    expect(afl.status).toBe(200);
    expect(afl.data.tournament.playerCount).toBe(32);
    expect(afl.data.topCutBracket.format).toBe('AFL_FINAL_EIGHT');
    expect(afl.data.topCutBracket.expectedMaxMatches).toBe(9);
  });

  it('5. delivers live WebSocket events < 500ms, deduplicates retries, detects conflicts, and advances bracket', async () => {
    const namOrg = await loginViaDemo('nam_mk');
    const ws = new WebSocket(`${wsBaseUrl}/ws?tournamentId=hk-mk-gp-35&surface=WEB`);
    const received: Array<{ frame: WsEventFrame; atMs: number }> = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('message', (raw) => {
        const frame = JSON.parse(raw.toString()) as WsEventFrame;
        received.push({ frame, atMs: performance.now() });
        if (frame.type === 'CONNECTED') resolve();
      });
      ws.on('error', reject);
    });

    const waitForEventSeq = (targetCommandId: string): Promise<{ frame: WsEventFrame; atMs: number }> =>
      new Promise((resolve, reject) => {
        const existing = received.find((r) => r.frame.event?.commandId === targetCommandId);
        if (existing) {
          resolve(existing);
          return;
        }
        const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${targetCommandId}`)), 1000);
        const listener = (raw: WebSocket.RawData) => {
          const frame = JSON.parse(raw.toString()) as WsEventFrame;
          const entry = { frame, atMs: performance.now() };
          received.push(entry);
          if (frame.event?.commandId === targetCommandId) {
            clearTimeout(timer);
            ws.off('message', listener);
            resolve(entry);
          }
        };
        ws.on('message', listener);
      });

    // 5a. Live scoring on LR2-1 (starts at version 0, 3ON3_4_7 Top Cut Target 7): Xtreme (+3) -> Over (+2) -> Over (+2) -> Confirm
    const tSend1 = performance.now();
    const wait1 = waitForEventSeq('cmd-lr21-b1');
    const cmd1 = await apiJson<{
      outcome: string;
      deduplicated: boolean;
      actualVersion: number;
      matchState: { p1Score: number; p2Score: number; status: string };
    }>(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        commandId: 'cmd-lr21-b1',
        matchId: 'LR2-1',
        expectedVersion: 0,
        actorId: 'judge-table-2',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 1,
          winnerSide: 'P1',
          finishType: 'XTREME',
          p1Slot: 0,
          p2Slot: 0,
        },
        clientTs: Date.now(),
      },
      namOrg.cookie,
    );
    const wsDelivery1 = await wait1;
    const latencyMs = wsDelivery1.atMs - tSend1;

    expect(cmd1.status).toBe(200);
    expect(cmd1.data.outcome).toBe('SYNCED');
    expect(cmd1.data.deduplicated).toBe(false);
    expect(cmd1.data.actualVersion).toBe(1);
    expect(cmd1.data.matchState.p1Score).toBe(3);
    expect(latencyMs).toBeLessThan(500);

    // 5b. Idempotent duplicate retry of exact same commandId -> deduplicated: true, score still 3!
    const dupRetry = await apiJson<{
      outcome: string;
      deduplicated: boolean;
      actualVersion: number;
      matchState: { p1Score: number };
    }>(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        commandId: 'cmd-lr21-b1',
        matchId: 'LR2-1',
        expectedVersion: 0,
        actorId: 'judge-table-2',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 1,
          winnerSide: 'P1',
          finishType: 'XTREME',
          p1Slot: 0,
          p2Slot: 0,
        },
        clientTs: Date.now(),
      },
      namOrg.cookie,
    );
    expect(dupRetry.status).toBe(200);
    expect(dupRetry.data.outcome).toBe('SYNCED');
    expect(dupRetry.data.deduplicated).toBe(true);
    expect(dupRetry.data.matchState.p1Score).toBe(3);

    // 5c. Offline version conflict detection: stale expectedVersion: 0 on LR2-1 (now at version 1)
    const staleConflict = await apiJson<{
      outcome: string;
      actualVersion: number;
      conflict?: { conflictId: string; expectedVersion: number; actualVersion: number; status: string };
    }>(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        commandId: 'cmd-lr21-stale-judge-b',
        matchId: 'LR2-1',
        expectedVersion: 0,
        actorId: 'judge-table-b',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 1,
          winnerSide: 'P2',
          finishType: 'SPIN',
          p1Slot: 0,
          p2Slot: 0,
        },
        clientTs: Date.now(),
      },
      namOrg.cookie,
    );
    expect(staleConflict.status).toBe(200);
    expect(staleConflict.data.outcome).toBe('CONFLICT');
    expect(staleConflict.data.actualVersion).toBe(1);
    expect(staleConflict.data.conflict?.status).toBe('OPEN');

    const conflictsList = await apiJson<{
      openConflicts: Array<{ conflictId: string }>;
    }>('GET', '/api/tournaments/hk-mk-gp-35/conflicts');
    expect(conflictsList.data.openConflicts).toHaveLength(1);

    // Resolve conflict via discard
    const resolveRes = await apiJson<{ ok: boolean; conflict: { status: string } }>(
      'POST',
      `/api/tournaments/hk-mk-gp-35/conflicts/${staleConflict.data.conflict!.conflictId}/resolve`,
      { action: 'DISCARD', headJudgeId: 'head-judge-mk' },
      namOrg.cookie,
    );
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.data.conflict.status).toBe('RESOLVED_DISCARDED');

    // 5d. Complete LR2-1 (bouts 2 & 3 to reach 3ON3_4_7 Top Cut Target 7 + confirm) -> auto-advances Top Cut bracket into LSF!
    await apiJson(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        commandId: 'cmd-lr21-b2',
        matchId: 'LR2-1',
        expectedVersion: 1,
        actorId: 'judge-table-2',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 2,
          winnerSide: 'P1',
          finishType: 'OVER',
          p1Slot: 1,
          p2Slot: 1,
        },
        clientTs: Date.now(),
      },
      namOrg.cookie,
    );

    await apiJson(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        commandId: 'cmd-lr21-b3',
        matchId: 'LR2-1',
        expectedVersion: 2,
        actorId: 'judge-table-2',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 3,
          winnerSide: 'P1',
          finishType: 'OVER',
          p1Slot: 2,
          p2Slot: 2,
        },
        clientTs: Date.now(),
      },
      namOrg.cookie,
    );

    const waitConfirm = waitForEventSeq('cmd-lr21-confirm');
    const confirmRes = await apiJson<{
      outcome: string;
      bracketUpdated: boolean;
      matchState: { status: string; winnerId: string };
    }>(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        commandId: 'cmd-lr21-confirm',
        matchId: 'LR2-1',
        expectedVersion: 3,
        actorId: 'judge-table-2',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'CONFIRM_MATCH',
          winnerSide: 'P1',
          finalScoreP1: 7,
          finalScoreP2: 0,
        },
        clientTs: Date.now(),
      },
      namOrg.cookie,
    );
    const wsConfirm = await waitConfirm;

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.data.outcome).toBe('SYNCED');
    expect(confirmRes.data.bracketUpdated).toBe(true);
    expect(confirmRes.data.matchState.status).toBe('COMPLETED');
    expect(wsConfirm.frame.tournamentPatch?.bracketUpdated).toBe(true);

    // Event cursor catchup works monotonically
    const catchup = await apiJson<{
      events: Array<{ eventSeq: number; commandId: string }>;
      latestSeq: number;
    }>('GET', '/api/tournaments/hk-mk-gp-35/events?after_seq=1');
    expect(catchup.status).toBe(200);
    expect(catchup.data.events.map((e) => e.commandId)).toEqual([
      'cmd-lr21-b1',
      'cmd-lr21-b2',
      'cmd-lr21-b3',
      'cmd-lr21-confirm',
    ]);

    ws.close();
  });

  it('6. runs tournament advisor, creates tournament, auto-pairs Swiss, updates Phase 2 deck, and auto-clones on lock', async () => {
    // Advisor check on N=35 (4R severe vs 5R safe)
    const adv4 = await apiJson<{
      cutAnalysis: { bubbleRiskLevel: string; oneLossOrBetterCutMax: number };
    }>('POST', '/api/tournaments/advise', {
      playerCount: 35,
      swissRounds: 4,
      topCutConfig: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'BRACKET_RESET',
      },
    });
    expect(adv4.status).toBe(200);
    expect(adv4.data.cutAnalysis.bubbleRiskLevel).toBe('SEVERE');
    expect(adv4.data.cutAnalysis.oneLossOrBetterCutMax).toBeGreaterThanOrEqual(2);

    const adv5 = await apiJson<{
      cutAnalysis: { oneLossOrBetterCutMax: number };
    }>('POST', '/api/tournaments/advise', {
      playerCount: 35,
      swissRounds: 5,
      topCutConfig: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'BRACKET_RESET',
      },
    });
    expect(adv5.status).toBe(200);
    expect(adv5.data.cutAnalysis.oneLossOrBetterCutMax).toBe(0);

    // Create 8-player, 2-round Swiss -> 2U+2L Split-Start DE tournament (authenticated Organizer)
    const benjOrg = await loginViaDemo('benj_hk');
    const created = await apiJson<{
      id: string;
      players: Array<{ playerId: string }>;
      swissRounds: Array<{
        round: number;
        pairings: Array<{ matchId: string; p1Id: string; p2Id: string | null }>;
      }>;
    }>(
      'POST',
      '/api/tournaments',
      {
        name: 'QA Integration 8P Cup',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 4,
        playerCount: 8,
        swissRounds: 2,
        topCutFormat: 'SPLIT_START_DE',
        topCutUpperCount: 2,
        topCutLowerCount: 2,
        grandFinalsPolicy: 'BRACKET_RESET',
        deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
      },
      benjOrg.cookie,
    );
    expect(created.status).toBe(201);
    const tid = created.data.id;
    expect(created.data.players).toHaveLength(8);
    expect(created.data.swissRounds[0]!.pairings).toHaveLength(4);

    // Complete all 4 Swiss R1 matches -> auto-pairs Round 2!
    let r1AutoPaired = false;
    for (const p of created.data.swissRounds[0]!.pairings) {
      const rec = await apiJson<{
        ok: boolean;
        nextRoundPaired: boolean;
        currentSwissRound: number;
      }>(
        'POST',
        `/api/tournaments/${tid}/swiss/record`,
        {
          matchId: p.matchId,
          winnerId: p.p1Id,
          p1Score: 4,
          p2Score: 1,
        },
        benjOrg.cookie,
      );
      expect(rec.status).toBe(200);
      if (rec.data.nextRoundPaired) r1AutoPaired = true;
    }
    expect(r1AutoPaired).toBe(true);

    // Advance to Top Cut -> opens PHASE_2_UNLOCK_WINDOW for Top 4
    const adv = await apiJson<{
      ok: boolean;
      qualifiers: string[];
      topCutBracket: { format: string; totalEntrants: number };
    }>('POST', `/api/tournaments/${tid}/phase/advance-to-topcut`, undefined, benjOrg.cookie);
    expect(adv.status).toBe(200);
    expect(adv.data.qualifiers).toHaveLength(4);
    expect(adv.data.topCutBracket.totalEntrants).toBe(4);

    const q1 = adv.data.qualifiers[0]!;

    // Submit a brand-new valid Phase 2 deck for Qualifier #1 (2-slot UX-20 + 6-slot CX-13 + 3-slot UX)
    const p2Update = await apiJson<{
      ok: boolean;
      registration: { status: string; phase2DraftSlots: unknown[] };
      validation: { valid: boolean };
    }>(
      'POST',
      `/api/tournaments/${tid}/players/${q1}/deck`,
      {
        phase: 'PHASE_2',
        deck: {
          slots: [
            { partIds: ['ux20-glory-valkyrie', 'bit-w'], label: 'UX-20 W' },
            {
              partIds: [
                'cx-chip-bahamut',
                'cx13-metal-blitz',
                'cx13-over-break',
                'cx-assist-knuckle',
                'ratchet-1-60',
                'bit-lr',
              ],
              label: 'CX-13 Blitz',
            },
            { partIds: ['ux16-clock-mirage', 'ratchet-4-55', 'bit-b'], label: 'Clock Mirage' },
          ],
        },
      },
      benjOrg.cookie,
    );
    expect(p2Update.status).toBe(200);
    expect(p2Update.data.ok).toBe(true);
    expect(p2Update.data.validation.valid).toBe(true);
    expect(p2Update.data.registration.status).toBe('PHASE_2_UNLOCK_WINDOW');

    // Lock Phase 2 decks -> q1 resubmitted, other 3 auto-cloned, Top Cut R1 dispatched!
    const lockRes = await apiJson<{
      ok: boolean;
      resubmittedPlayerIds: string[];
      autoClonedPlayerIds: string[];
      stadiums: Array<{ currentMatchId: string | null }>;
    }>('POST', `/api/tournaments/${tid}/phase/lock-topcut-decks`, undefined, benjOrg.cookie);
    expect(lockRes.status).toBe(200);
    expect(lockRes.data.resubmittedPlayerIds).toEqual([q1]);
    expect(lockRes.data.autoClonedPlayerIds).toHaveLength(3);
    expect(lockRes.data.stadiums.filter((s) => s.currentMatchId !== null).length).toBeGreaterThanOrEqual(2);
  });

  it('7. serves metagame telemetry, entity-anchored discussions with compliance hooks, and /api/dev/reset', async () => {
    const meta = await apiJson<{
      all: { totalBouts: number; combos: Array<{ canonicalSignature: string }> };
      swiss: { totalBouts: number };
      topCut: { totalBouts: number };
      glickoLeaderboard: Array<{ playerId: string; rating: number }>;
    }>('GET', '/api/meta?tournamentId=hk-mk-gp-35&segment=ALL');
    expect(meta.status).toBe(200);
    expect(meta.data.all.totalBouts).toBeGreaterThan(200);
    expect(meta.data.swiss.totalBouts).toBeGreaterThan(150);
    expect(meta.data.topCut.totalBouts).toBeGreaterThan(5);
    expect(meta.data.glickoLeaderboard).toHaveLength(35);

    const discList = await apiJson<{ discussions: Array<{ postId: string }>; total: number }>(
      'GET',
      '/api/discussions',
    );
    expect(discList.status).toBe(200);
    expect(discList.data.total).toBe(8);

    // Clean discussion passes server-side WeChat msgSecCheck gate (authenticated user)
    const authorUser = await loginViaDemo('benj_hk');
    const reporterUser = await loginViaDemo('qa_player');
    const createdPost = await apiJson<{
      ok: boolean;
      post: { postId: string; authorId: string };
      moderation: { decision: string };
    }>(
      'POST',
      '/api/discussions',
      {
        targetType: 'PART',
        targetId: 'ux20-glory-valkyrie',
        authorName: '旺角測試員',
        body: '實測榮耀戰神配 E 軸抗爆裂好穩！',
      },
      authorUser.cookie,
    );
    expect(createdPost.status).toBe(201);
    expect(createdPost.data.moderation.decision).toBe('ALLOW');

    // Risky text blocked by server-side moderation gate
    const blockedPost = await apiJson<{ error: string }>(
      'POST',
      '/api/discussions',
      {
        targetType: 'PART',
        targetId: 'ux20-glory-valkyrie',
        authorName: 'Spammer',
        body: '[BLOCK_TEST] spam link',
      },
      authorUser.cookie,
    );
    expect(blockedPost.status).toBe(422);
    expect(blockedPost.data.error).toBe('UGC_MODERATION_BLOCKED');

    // Apple 1.2 report + block author hides author's posts for that viewer
    const rep = await apiJson<{ ok: boolean; blocked: boolean }>(
      'POST',
      `/api/discussions/${createdPost.data.post.postId}/report`,
      {
        reason: 'SPAM_OR_FAKE_EVENT',
        details: 'Test Apple 1.2 block',
        blockAuthor: true,
      },
      reporterUser.cookie,
    );
    expect(rep.status).toBe(200);
    expect(rep.data.blocked).toBe(true);

    const filteredDisc = await apiJson<{ discussions: Array<{ postId: string }> }>(
      'GET',
      `/api/discussions?viewerUserId=${reporterUser.user.bladerId}`,
      undefined,
      reporterUser.cookie,
    );
    expect(
      filteredDisc.data.discussions.some((d) => d.postId === createdPost.data.post.postId),
    ).toBe(false);

    // Reset restores clean deterministic seed state
    const reset = await apiJson<{
      ok: boolean;
      tournaments: number;
      globePins: number;
      discussions: number;
    }>('POST', '/api/dev/reset');
    expect(reset.status).toBe(200);
    expect(reset.data.ok).toBe(true);
    expect(reset.data.tournaments).toBe(12);
    expect(reset.data.globePins).toBe(20);
    expect(reset.data.discussions).toBe(8);
  });

  it('8. streams real-time events over SSE fallback and persists/rehydrates cleanly across restarts', async () => {
    const controller = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/tournaments/hk-mk-gp-35/stream`, {
      signal: controller.signal,
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');

    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const readUntil = async (needle: string): Promise<string> => {
      const deadline = Date.now() + 2000;
      while (Date.now() < deadline) {
        if (buffer.includes(needle)) return buffer;
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
      }
      throw new Error(`Timed out waiting for "${needle}" in SSE stream (got: ${buffer})`);
    };

    // Wait for initial connected handshake
    await readUntil('event: connected');

    // Submit a live bout on LR2-2 (reset restored version to 0) and confirm SSE pushes it
    const namAfterReset = await loginViaDemo('nam_mk');
    const cmdRes = await apiJson<{ outcome: string; actualVersion: number }>(
      'POST',
      '/api/tournaments/hk-mk-gp-35/commands',
      {
        commandId: 'cmd-sse-lr22-b1',
        matchId: 'LR2-2',
        expectedVersion: 0,
        actorId: 'judge-table-3',
        actorRole: 'TABLE_JUDGE',
        payload: {
          type: 'RECORD_BOUT',
          boutIndex: 1,
          winnerSide: 'P2',
          finishType: 'BURST',
          p1Slot: 0,
          p2Slot: 1,
        },
        clientTs: Date.now(),
      },
      namAfterReset.cookie,
    );
    expect(cmdRes.status).toBe(200);
    expect(cmdRes.data.outcome).toBe('SYNCED');

    const streamText = await readUntil('cmd-sse-lr22-b1');
    expect(streamText).toContain('"type":"EVENT"');
    expect(streamText).toContain('"matchId":"LR2-2"');

    controller.abort();
    await reader.cancel().catch(() => {});

    // Verify cold restart from persisted JSON store recovers exact committed command & match version
    const restarted = await buildApp({ storePath: tempStorePath, logger: false });
    try {
      const detail = restarted.service.getTournamentDetail('hk-mk-gp-35');
      expect(detail.matchStates['LR2-2']!.p2Score).toBe(2);
      expect(detail.matchStates['LR2-2']!.syncVersion).toBe(1);
    } finally {
      await restarted.app.close();
    }
  });
});
